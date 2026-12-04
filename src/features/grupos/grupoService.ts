import {
  arrayRemove,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentReference,
} from 'firebase/firestore'
import { db } from '../../lib/firebase'
import { quitarGrupoATodos } from '../invitaciones/invitacionService'
import { invitadoDesdeDocumento, type Invitado } from '../invitaciones/modelo'
import {
  MAX_GRUPOS,
  errorGrupo,
  gruposDesdeCampo,
  grupoDesdeDocumento,
  nuevoIdGrupo,
  ordenarGrupos,
  type DatosGrupo,
  type Grupo,
} from './modelo'

const COLECCION = 'grupos'

/** Error que se puede enseñar tal cual. */
export class ErrorGrupo extends Error {}

/** Los grupos del profesional con sesión, en vivo y por nombre. */
export function escucharMisGrupos(
  profesionalUid: string,
  onGrupos: (grupos: Grupo[]) => void,
  onError?: (error: Error) => void,
) {
  return onSnapshot(
    query(
      collection(db, COLECCION),
      where('profesionalUid', '==', profesionalUid),
    ),
    (snap) =>
      onGrupos(
        ordenarGrupos(
          snap.docs.flatMap((d) => {
            const g = grupoDesdeDocumento(
              d.id,
              d.data({ serverTimestamps: 'estimate' }),
            )
            return g ? [g] : []
          }),
        ),
      ),
    (error) => onError?.(error),
  )
}

const limpiar = (datos: DatosGrupo) => ({
  nombre: datos.nombre.trim(),
  descripcion: datos.descripcion.trim(),
  color: datos.color,
})

/**
 * Crea un grupo (con un id nuevo que nunca se repite). `cuantos`: los grupos
 * que ya tiene, para el límite. Devuelve su id.
 */
export async function crearGrupo(
  profesionalUid: string,
  datos: DatosGrupo,
  cuantos: number,
) {
  const problema = errorGrupo(datos)
  if (problema) throw new ErrorGrupo(problema)
  if (cuantos >= MAX_GRUPOS)
    throw new ErrorGrupo(
      `Ya tienes ${MAX_GRUPOS} grupos, el máximo. Elimina alguno para crear otro.`,
    )
  const id = nuevoIdGrupo(profesionalUid)
  await setDoc(doc(db, COLECCION, id), {
    profesionalUid,
    ...limpiar(datos),
    creadoEn: serverTimestamp(),
    actualizadoEn: serverTimestamp(),
  })
  return id
}

export async function editarGrupo(grupo: Grupo, datos: DatosGrupo) {
  const problema = errorGrupo(datos)
  if (problema) throw new ErrorGrupo(problema)
  await updateDoc(doc(db, COLECCION, grupo.id), {
    ...limpiar(datos),
    actualizadoEn: serverTimestamp(),
  })
}

/** Escribe los cambios en tandas (Firestore admite 500 por escritura). */
async function enTandas(
  cambios: { ref: DocumentReference; datos: Record<string, unknown> }[],
) {
  for (let i = 0; i < cambios.length; i += 400) {
    const lote = writeBatch(db)
    for (const c of cambios.slice(i, i + 400)) lote.update(c.ref, c.datos)
    await lote.commit()
  }
}

/** Documentos suyos de una colección que tienen este grupo. */
async function conElGrupo(
  coleccion: string,
  profesionalUid: string,
  grupoId: string,
) {
  const snap = await getDocs(
    query(
      collection(db, coleccion),
      where('profesionalUid', '==', profesionalUid),
    ),
  )
  return snap.docs.filter((d) =>
    gruposDesdeCampo(d.data().grupos).includes(grupoId),
  )
}

/**
 * Elimina un grupo. No borra a las personas ni las listas: solo les quita
 * ese grupo. Primero se quita el acceso (el grupo sale de sus listas,
 * programas y audios), después sale de las personas y al final se borra el
 * grupo. Si algo falla a medias, nadie queda con un acceso que no le toca
 * (y el id de un grupo nunca se repite, así que un resto no da nada).
 */
export async function eliminarGrupo(profesionalUid: string, grupoId: string) {
  const quitar = (conFecha: boolean) => ({
    grupos: arrayRemove(grupoId),
    ...(conFecha ? { [`gruposDesde.${grupoId}`]: deleteField() } : {}),
    actualizadoEn: serverTimestamp(),
  })
  const [listas, programas, audios] = await Promise.all([
    conElGrupo('listasProfesional', profesionalUid, grupoId),
    conElGrupo('programasProfesional', profesionalUid, grupoId),
    conElGrupo('audiosProfesional', profesionalUid, grupoId),
  ])
  await enTandas([
    ...listas.map((d) => ({ ref: d.ref, datos: quitar(false) })),
    ...programas.map((d) => ({ ref: d.ref, datos: quitar(true) })),
    ...audios.map((d) => ({ ref: d.ref, datos: quitar(false) })),
  ])

  const snap = await getDocs(
    query(
      collection(db, 'invitados'),
      where('profesionalUid', '==', profesionalUid),
    ),
  )
  const lista: Invitado[] = snap.docs.flatMap((d) => {
    const i = invitadoDesdeDocumento(d.data())
    return i ? [i] : []
  })
  await quitarGrupoATodos(profesionalUid, grupoId, lista)

  await deleteDoc(doc(db, COLECCION, grupoId))
}
