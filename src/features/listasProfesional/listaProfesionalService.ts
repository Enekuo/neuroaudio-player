import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
} from 'firebase/firestore'
import { db } from '../../lib/firebase'
import { gruposDesdeCampo } from '../grupos/modelo'
import type { Operacion } from '../programasProfesional/planEscritura'
import type { Encuadre } from '../perfilProfesional/fotos/encuadre'
import {
  adquirirImagenPrivada,
  borrarImagenPrivada,
  soltarImagenPrivada,
  subirImagenCuadrada,
} from '../perfilProfesional/fotos/imagenPrivada'
import {
  PLANTILLAS_LISTA,
  huecoListaPropia,
  idListaPlantilla,
  type DatosLista,
  type ListaProfesional,
} from './modelo'

const COLECCION = 'listasProfesional'

export class ErrorLista extends Error {}

// ---------- Lectura ----------

const texto = (v: unknown) => (typeof v === 'string' ? v : '')
const fecha = (v: unknown) =>
  v && typeof (v as { toDate?: unknown }).toDate === 'function'
    ? (v as { toDate: () => Date }).toDate()
    : null

export function listaDesdeDocumento(
  id: string,
  d: DocumentData,
): ListaProfesional {
  return {
    id,
    profesionalUid: texto(d.profesionalUid),
    tipo: d.tipo === 'programa' ? 'programa' : 'lista',
    titulo: texto(d.titulo),
    descripcion: texto(d.descripcion),
    estado: d.estado === 'publicado' ? 'publicado' : 'borrador',
    plantillaId: typeof d.plantillaId === 'string' ? d.plantillaId : null,
    imagen: typeof d.imagen === 'string' ? d.imagen : null,
    audios: Array.isArray(d.audios)
      ? d.audios.filter((a: unknown): a is string => typeof a === 'string')
      : [],
    para: d.para === 'todos' || d.para === 'algunos' ? d.para : null,
    grupos: gruposDesdeCampo(d.grupos),
    creadoEn: fecha(d.creadoEn),
    actualizadoEn: fecha(d.actualizadoEn),
  }
}

const porCreacion = (a: ListaProfesional, b: ListaProfesional) =>
  (a.creadoEn?.getTime() ?? Number.POSITIVE_INFINITY) -
    (b.creadoEn?.getTime() ?? Number.POSITIVE_INFINITY) ||
  a.id.localeCompare(b.id)

/** Todas las listas del profesional con sesión (también borradores), en vivo. */
export function escucharMisListas(
  profesionalUid: string,
  onListas: (listas: ListaProfesional[]) => void,
  onError?: (error: Error) => void,
) {
  return onSnapshot(
    query(
      collection(db, COLECCION),
      where('profesionalUid', '==', profesionalUid),
    ),
    (snap) =>
      onListas(
        snap.docs
          .map((d) => listaDesdeDocumento(d.id, d.data()))
          .sort(porCreacion),
      ),
    (error) => onError?.(error),
  )
}

/**
 * Listas publicadas para todos de un profesional, para un oyente con vínculo
 * activo (las reglas no dejan a nadie más), en vivo y por fecha de creación.
 * El filtro por «para» es obligatorio: las reglas no dejan pedir listas sin
 * él (podría haber listas de grupos que no son suyos).
 */
export function escucharListasPublicadas(
  profesionalUid: string,
  onListas: (listas: ListaProfesional[]) => void,
  onError?: (error: Error) => void,
) {
  return onSnapshot(
    query(
      collection(db, COLECCION),
      where('profesionalUid', '==', profesionalUid),
      where('estado', '==', 'publicado'),
      where('para', '==', 'todos'),
    ),
    (snap) =>
      onListas(
        snap.docs
          .map((d) => listaDesdeDocumento(d.id, d.data()))
          .sort(porCreacion),
      ),
    (error) => onError?.(error),
  )
}

/**
 * Las personas sueltas de sus listas «para algunos» (accesosLista), para el
 * panel: ids {listaId}__{oyenteUid}.
 */
export function escucharAccesosDeMisListas(
  profesionalUid: string,
  onAccesos: (accesos: { listaId: string; oyenteUid: string }[]) => void,
  onError?: (error: Error) => void,
) {
  return onSnapshot(
    query(
      collection(db, 'accesosLista'),
      where('profesionalUid', '==', profesionalUid),
    ),
    (snap) =>
      onAccesos(
        snap.docs.flatMap((d) => {
          const { listaId, oyenteUid } = d.data()
          return typeof listaId === 'string' && typeof oyenteUid === 'string'
            ? [{ listaId, oyenteUid }]
            : []
        }),
      ),
    (error) => onError?.(error),
  )
}

/** Una lista, en vivo (null si no existe). */
export function escucharLista(
  listaId: string,
  onLista: (lista: ListaProfesional | null) => void,
  onError?: (error: Error) => void,
) {
  return onSnapshot(
    doc(db, COLECCION, listaId),
    (snap) =>
      onLista(snap.exists() ? listaDesdeDocumento(snap.id, snap.data()) : null),
    (error) => onError?.(error),
  )
}

// ---------- Escritura (solo el profesional dueño) ----------

function camposEditables(datos: DatosLista, deplantilla: boolean) {
  return {
    // Las de plantilla no guardan nombre ni imagen: son los de la plantilla.
    titulo: deplantilla ? '' : datos.titulo.trim(),
    descripcion: datos.descripcion.trim(),
    estado: datos.estado,
    imagen: deplantilla ? null : datos.imagen,
    audios: datos.audios,
    actualizadoEn: serverTimestamp(),
  }
}

/**
 * Crea la lista de una plantilla. Su id es fijo por plantilla y profesional:
 * si ya existe, no se crea otra (las reglas tampoco dejarían pisarla).
 */
export async function crearListaDePlantilla(
  profesionalUid: string,
  plantillaId: string,
  datos: DatosLista,
) {
  if (!PLANTILLAS_LISTA.includes(plantillaId)) {
    throw new ErrorLista('Esa plantilla no existe.')
  }
  const id = idListaPlantilla(profesionalUid, plantillaId)
  const referencia = doc(db, COLECCION, id)
  if ((await getDoc(referencia)).exists()) {
    throw new ErrorLista('Ya tienes una lista con esta plantilla.')
  }
  await setDoc(referencia, {
    profesionalUid,
    tipo: 'lista',
    plantillaId,
    para: 'todos',
    ...camposEditables(datos, true),
    creadoEn: serverTimestamp(),
  })
  return id
}

/**
 * Id para una lista propia nueva (el primer hueco libre), o error si ya
 * tiene el máximo. Se pide antes de subir su imagen, que va en una ruta con
 * ese id.
 */
export function nuevoIdListaPropia(
  profesionalUid: string,
  misListas: Pick<ListaProfesional, 'id'>[],
) {
  const id = huecoListaPropia(profesionalUid, misListas)
  if (!id) {
    throw new ErrorLista(
      'Has llegado al máximo de listas propias. Borra alguna para crear otra.',
    )
  }
  return id
}

/** Crea una lista propia con el id de `nuevoIdListaPropia`. */
export async function crearListaPropia(
  profesionalUid: string,
  id: string,
  datos: DatosLista,
) {
  const referencia = doc(db, COLECCION, id)
  if ((await getDoc(referencia)).exists()) {
    throw new ErrorLista('Esa lista ya existe. Vuelve a intentarlo.')
  }
  await setDoc(referencia, {
    profesionalUid,
    tipo: 'lista',
    plantillaId: null,
    para: 'todos',
    ...camposEditables(datos, false),
    creadoEn: serverTimestamp(),
  })
}

/**
 * Migración (una vez): las listas de antes no tienen «para» y, con las
 * reglas de los grupos, ningún oyente las vería. Se pasan a «para todos»,
 * que es lo que eran. Solo con las reglas nuevas publicadas (las de antes no
 * admiten el campo): si falla, se vuelve a intentar la próxima vez que se
 * abre el panel. Devuelve cuántas ha pasado.
 */
export async function migrarListasSinPara(profesionalUid: string) {
  const snap = await getDocs(
    query(
      collection(db, COLECCION),
      where('profesionalUid', '==', profesionalUid),
    ),
  )
  const sinPara = snap.docs.filter((d) => !('para' in d.data()))
  // Una escritura por lista (como mucho 38): si una fallara, las demás se
  // pasan igual, y la que falló se reintenta la próxima vez.
  const resultados = await Promise.allSettled(
    sinPara.map((d) =>
      updateDoc(d.ref, { para: 'todos', actualizadoEn: serverTimestamp() }),
    ),
  )
  const fallos = resultados.filter((r) => r.status === 'rejected')
  if (fallos.length > 0) {
    console.warn((fallos[0] as PromiseRejectedResult).reason)
    throw new Error(
      `No se pudieron pasar ${fallos.length} de ${sinPara.length} listas a «para todos»`,
    )
  }
  return sinPara.length
}

export async function actualizarLista(
  lista: ListaProfesional,
  datos: DatosLista,
) {
  await updateDoc(
    doc(db, COLECCION, lista.id),
    camposEditables(datos, Boolean(lista.plantillaId)),
  )
}

export async function cambiarEstadoLista(
  lista: ListaProfesional,
  estado: ListaProfesional['estado'],
) {
  await updateDoc(doc(db, COLECCION, lista.id), {
    estado,
    actualizadoEn: serverTimestamp(),
  })
}

/** Borra la lista y su imagen propia, si tiene. */
export async function borrarLista(lista: ListaProfesional) {
  await deleteDoc(doc(db, COLECCION, lista.id))
  if (lista.imagen) {
    await borrarImagenLista(lista.profesionalUid, lista.id, lista.imagen)
  }
}

// ---------- Imagen propia (privada) ----------
// Mismo procesado, contador y lectura privada que la portada de los audios
// (perfilProfesional/fotos/imagenPrivada.ts).

export function rutaImagenLista(
  profesionalUid: string,
  listaId: string,
  imagenId: string,
) {
  return `listasPro/${profesionalUid}/${listaId}/${imagenId}`
}

/**
 * Comprueba, recorta (cuadrada, 512 px), limpia de metadatos y sube la
 * imagen propia de una lista. Usa el mismo contador de subidas por minuto
 * que las fotos del perfil. Devuelve el id de la imagen para guardarlo en la
 * lista (la anterior se borra al guardar) y la imagen ya recortada, para
 * enseñarla sin volver a descargarla.
 */
export function subirImagenLista(
  profesionalUid: string,
  listaId: string,
  file: File,
  encuadre?: Encuadre,
) {
  return subirImagenCuadrada(
    profesionalUid,
    (imagenId) => rutaImagenLista(profesionalUid, listaId, imagenId),
    file,
    encuadre,
  )
}

/** Borra una imagen de lista. Si ya no existe, no es un error. */
export function borrarImagenLista(
  profesionalUid: string,
  listaId: string,
  imagenId: string,
) {
  return borrarImagenPrivada(rutaImagenLista(profesionalUid, listaId, imagenId))
}

export function adquirirImagenLista(
  profesionalUid: string,
  listaId: string,
  imagenId: string,
) {
  return adquirirImagenPrivada(
    rutaImagenLista(profesionalUid, listaId, imagenId),
  )
}

export function soltarImagenLista(
  profesionalUid: string,
  listaId: string,
  imagenId: string,
) {
  soltarImagenPrivada(rutaImagenLista(profesionalUid, listaId, imagenId))
}

// ---------- Guardar con «para quién» (junto con sus accesos) ----------

/** Error si ya existe una lista con ese id (al crear). */
export async function comprobarListaNueva(listaId: string, plantillaId: string | null) {
  if ((await getDoc(doc(db, COLECCION, listaId))).exists()) {
    throw new ErrorLista(
      plantillaId
        ? 'Ya tienes una lista con esta plantilla.'
        : 'Esa lista ya existe. Vuelve a intentarlo.',
    )
  }
}

/**
 * La escritura de una lista nueva o editada, con su «para quién»
 * (`para`, `grupos`), para guardarla junto con sus accesos
 * (guardarConAccesos). No escribe nada.
 */
export function operacionGuardarLista(
  profesionalUid: string,
  listaId: string,
  plantillaId: string | null,
  existe: boolean,
  datos: DatosLista,
  para: { para: 'todos' | 'algunos'; grupos: string[] },
): Operacion {
  const campos = { ...camposEditables(datos, Boolean(plantillaId)), ...para }
  return existe
    ? { tipo: 'update', ruta: `${COLECCION}/${listaId}`, datos: campos }
    : {
        tipo: 'set',
        ruta: `${COLECCION}/${listaId}`,
        datos: {
          profesionalUid,
          tipo: 'lista',
          plantillaId,
          ...campos,
          creadoEn: serverTimestamp(),
        },
      }
}

// ---------- App del oyente: listas de sus grupos y solo para él ----------

/**
 * Las listas publicadas de un profesional para los grupos de este oyente
 * (las reglas solo dejan pedir las de sus grupos). Sin grupos, nada.
 */
export function escucharListasDeMisGrupos(
  profesionalUid: string,
  grupos: readonly string[],
  onListas: (listas: ListaProfesional[]) => void,
  onError?: (error: Error) => void,
) {
  if (grupos.length === 0) {
    onListas([])
    return () => {}
  }
  return onSnapshot(
    query(
      collection(db, COLECCION),
      where('profesionalUid', '==', profesionalUid),
      where('estado', '==', 'publicado'),
      where('para', '==', 'algunos'),
      where('grupos', 'array-contains-any', grupos.slice(0, 30)),
    ),
    (snap) =>
      onListas(
        snap.docs.map((d) => listaDesdeDocumento(d.id, d.data())).sort(porCreacion),
      ),
    (error) => onError?.(error),
  )
}

/** Los ids de las listas de un profesional que tiene este oyente él solo. */
export function escucharMisAccesosLista(
  profesionalUid: string,
  oyenteUid: string,
  onIds: (listaIds: string[]) => void,
  onError?: (error: Error) => void,
) {
  return onSnapshot(
    query(
      collection(db, 'accesosLista'),
      where('profesionalUid', '==', profesionalUid),
      where('oyenteUid', '==', oyenteUid),
    ),
    (snap) =>
      onIds(
        snap.docs.flatMap((d) => {
          const id = d.data().listaId
          return typeof id === 'string' ? [id] : []
        }),
      ),
    (error) => onError?.(error),
  )
}
