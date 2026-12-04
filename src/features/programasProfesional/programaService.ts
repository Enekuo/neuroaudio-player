import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore'
import { db } from '../../lib/firebase'
import { gruposDesdeCampo, gruposDesdeDesdeCampo } from '../grupos/modelo'
import type { Operacion } from './planEscritura'
import {
  completadosAlMarcar,
  idProgresoPrograma,
  type AccesoPrograma,
  type AperturaPrograma,
  type ProgramaProfesional,
  type RitmoPrograma,
} from './modelo'

const PROGRAMAS = 'programasProfesional'
const ACCESOS = 'accesosPrograma'
const PROGRESO = 'progresoPrograma'

const texto = (v: unknown) => (typeof v === 'string' ? v : '')
const fecha = (v: unknown) =>
  v && typeof (v as { toDate?: unknown }).toDate === 'function'
    ? (v as { toDate: () => Date }).toDate()
    : null

function programaDesdeDocumento(
  id: string,
  d: DocumentData,
): ProgramaProfesional {
  return {
    id,
    profesionalUid: texto(d.profesionalUid),
    titulo: texto(d.titulo),
    descripcion: texto(d.descripcion),
    estado: d.estado === 'publicado' ? 'publicado' : 'borrador',
    apertura:
      d.apertura === 'libre' || d.apertura === 'calendario'
        ? d.apertura
        : 'orden',
    ritmo:
      d.ritmo === 'semanal' || d.ritmo === 'mensual' || d.ritmo === 'dias'
        ? d.ritmo
        : 'diario',
    ritmoDias: typeof d.ritmoDias === 'number' ? d.ritmoDias : null,
    para: d.para === 'todos' ? 'todos' : 'algunos',
    pasos: Array.isArray(d.pasos)
      ? d.pasos.filter((p: unknown): p is string => typeof p === 'string')
      : [],
    grupos: gruposDesdeCampo(d.grupos),
    gruposDesde: gruposDesdeDesdeCampo(d.gruposDesde),
    publicadoEn: fecha(d.publicadoEn),
    creadoEn: fecha(d.creadoEn),
    actualizadoEn: fecha(d.actualizadoEn),
  }
}

function accesoDesdeDocumento(id: string, d: DocumentData): AccesoPrograma {
  return {
    id,
    profesionalUid: texto(d.profesionalUid),
    programaId: texto(d.programaId),
    oyenteUid: texto(d.oyenteUid),
    creadoEn: fecha(d.creadoEn),
  }
}

const porCreacion = (a: ProgramaProfesional, b: ProgramaProfesional) =>
  (b.creadoEn?.getTime() ?? 0) - (a.creadoEn?.getTime() ?? 0)

// ---------- Panel del profesional ----------

/** Sus programas (borradores y publicados), del más reciente al más antiguo. */
export function escucharMisProgramas(
  profesionalUid: string,
  onProgramas: (programas: ProgramaProfesional[]) => void,
  onError?: (error: Error) => void,
) {
  return onSnapshot(
    query(
      collection(db, PROGRAMAS),
      where('profesionalUid', '==', profesionalUid),
    ),
    (snap) =>
      onProgramas(
        snap.docs
          .map((d) =>
            programaDesdeDocumento(
              d.id,
              d.data({ serverTimestamps: 'estimate' }),
            ),
          )
          .sort(porCreacion),
      ),
    (error) => onError?.(error),
  )
}

/** Las personas de todos sus programas privados. */
export function escucharAccesosDeMisProgramas(
  profesionalUid: string,
  onAccesos: (accesos: AccesoPrograma[]) => void,
  onError?: (error: Error) => void,
) {
  return onSnapshot(
    query(
      collection(db, ACCESOS),
      where('profesionalUid', '==', profesionalUid),
    ),
    (snap) =>
      onAccesos(
        snap.docs.map((d) =>
          accesoDesdeDocumento(d.id, d.data({ serverTimestamps: 'estimate' })),
        ),
      ),
    (error) => onError?.(error),
  )
}

export type DatosPrograma = {
  titulo: string
  descripcion: string
  apertura: AperturaPrograma
  ritmo: RitmoPrograma
  ritmoDias: number | null
  pasos: string[]
}

const limpiar = (datos: DatosPrograma) => ({
  titulo: datos.titulo.trim(),
  descripcion: datos.descripcion.trim(),
  apertura: datos.apertura,
  ritmo: datos.ritmo,
  ritmoDias: datos.ritmo === 'dias' ? datos.ritmoDias : null,
  pasos: datos.pasos,
})

/**
 * Quita un audio (que se va a borrar de Biblioteca) de los programas que lo
 * tienen, en una sola escritura. Uno publicado que se queda sin pasos pasa
 * a borrador (publicado tiene que tener alguno).
 */
export async function quitarAudioDeProgramas(
  programas: ProgramaProfesional[],
  audioId: string,
) {
  const afectados = programas.filter((p) => p.pasos.includes(audioId))
  if (afectados.length === 0) return
  const lote = writeBatch(db)
  afectados.forEach((p) => {
    const pasos = p.pasos.filter((id) => id !== audioId)
    lote.update(doc(db, PROGRAMAS, p.id), {
      pasos,
      ...(pasos.length === 0 && p.estado === 'publicado'
        ? { estado: 'borrador' }
        : {}),
      actualizadoEn: serverTimestamp(),
    })
  })
  await lote.commit()
}

// ---------- App del oyente ----------

/** Los programas para todos publicados de un profesional. */
export function escucharProgramasParaTodos(
  profesionalUid: string,
  onProgramas: (programas: ProgramaProfesional[]) => void,
  onError?: (error: Error) => void,
) {
  return onSnapshot(
    query(
      collection(db, PROGRAMAS),
      where('profesionalUid', '==', profesionalUid),
      where('estado', '==', 'publicado'),
      where('para', '==', 'todos'),
    ),
    (snap) =>
      onProgramas(
        snap.docs
          .map((d) => programaDesdeDocumento(d.id, d.data()))
          .sort(porCreacion),
      ),
    (error) => onError?.(error),
  )
}

/** Los programas privados de un profesional que tiene este oyente. */
export function escucharMisAccesosPrograma(
  profesionalUid: string,
  oyenteUid: string,
  onAccesos: (accesos: AccesoPrograma[]) => void,
  onError?: (error: Error) => void,
) {
  return onSnapshot(
    query(
      collection(db, ACCESOS),
      where('profesionalUid', '==', profesionalUid),
      where('oyenteUid', '==', oyenteUid),
    ),
    (snap) =>
      onAccesos(snap.docs.map((d) => accesoDesdeDocumento(d.id, d.data()))),
    (error) => onError?.(error),
  )
}

/** Un programa, en vivo (null si no existe o no se puede leer). */
export function escucharPrograma(
  programaId: string,
  onPrograma: (programa: ProgramaProfesional | null) => void,
) {
  return onSnapshot(
    doc(db, PROGRAMAS, programaId),
    (snap) =>
      onPrograma(
        snap.exists() ? programaDesdeDocumento(snap.id, snap.data()) : null,
      ),
    () => onPrograma(null),
  )
}

/** Los pasos completados por este oyente (vacío si aún no ha empezado). */
export function escucharProgreso(
  programaId: string,
  oyenteUid: string,
  onCompletados: (completados: string[]) => void,
  onError?: (error: Error) => void,
) {
  return onSnapshot(
    doc(db, PROGRESO, idProgresoPrograma(programaId, oyenteUid)),
    (snap) => {
      const completados = snap.data()?.completados
      onCompletados(
        Array.isArray(completados)
          ? completados.filter(
              (c: unknown): c is string => typeof c === 'string',
            )
          : [],
      )
    },
    (error) => onError?.(error),
  )
}

/**
 * Marca o desmarca un paso como completado (ver completadosAlMarcar: al
 * desmarcar, lo que abrió sigue abierto). Marcar dos veces no repite nada.
 * Crea el progreso la primera vez.
 */
export async function marcarPaso(
  programa: Pick<ProgramaProfesional, 'id' | 'profesionalUid'>,
  oyenteUid: string,
  audioId: string,
  completado: boolean,
  /** Lo que tiene ahora (el progreso que se está escuchando). */
  actuales: readonly string[],
) {
  await setDoc(
    doc(db, PROGRESO, idProgresoPrograma(programa.id, oyenteUid)),
    {
      oyenteUid,
      programaId: programa.id,
      profesionalUid: programa.profesionalUid,
      completados: completadosAlMarcar(actuales, audioId, completado),
      actualizadoEn: serverTimestamp(),
    },
    { merge: true },
  )
}

// ---------- Guardar con «para quién» (junto con sus accesos) ----------

/** Id para un programa nuevo (antes de crearlo). */
export const nuevoIdPrograma = () => doc(collection(db, PROGRAMAS)).id

/**
 * La escritura de un programa nuevo (en borrador) con su «para quién»,
 * para guardarla junto con sus accesos (guardarConAccesos). No escribe.
 */
export function operacionCrearPrograma(
  profesionalUid: string,
  programaId: string,
  datos: DatosPrograma,
  para: { para: 'todos' | 'algunos'; grupos: string[]; gruposDesde: Record<string, unknown> },
): Operacion {
  return {
    tipo: 'set',
    ruta: `${PROGRAMAS}/${programaId}`,
    datos: {
      profesionalUid,
      ...limpiar(datos),
      estado: 'borrador',
      ...para,
      publicadoEn: null,
      creadoEn: serverTimestamp(),
      actualizadoEn: serverTimestamp(),
    },
  }
}

/**
 * La escritura de un cambio en un programa: sus datos, su estado (la
 * primera vez que se publica guarda la fecha) o su «para quién». No escribe.
 */
export function operacionCambiarPrograma(
  programa: Pick<ProgramaProfesional, 'id' | 'publicadoEn'>,
  cambios: {
    datos?: DatosPrograma
    estado?: 'borrador' | 'publicado'
    para?: { para: 'todos' | 'algunos'; grupos: string[]; gruposDesde: Record<string, unknown> }
  },
): Operacion {
  return {
    tipo: 'update',
    ruta: `${PROGRAMAS}/${programa.id}`,
    datos: {
      ...(cambios.datos ? limpiar(cambios.datos) : {}),
      ...(cambios.estado ? { estado: cambios.estado } : {}),
      ...(cambios.estado === 'publicado' && !programa.publicadoEn
        ? { publicadoEn: serverTimestamp() }
        : {}),
      ...(cambios.para ?? {}),
      actualizadoEn: serverTimestamp(),
    },
  }
}

/**
 * Los programas publicados de un profesional para los grupos de este
 * oyente (las reglas solo dejan pedir los de sus grupos). Sin grupos, nada.
 */
export function escucharProgramasDeMisGrupos(
  profesionalUid: string,
  grupos: readonly string[],
  onProgramas: (programas: ProgramaProfesional[]) => void,
  onError?: (error: Error) => void,
) {
  if (grupos.length === 0) {
    onProgramas([])
    return () => {}
  }
  return onSnapshot(
    query(
      collection(db, PROGRAMAS),
      where('profesionalUid', '==', profesionalUid),
      where('estado', '==', 'publicado'),
      where('grupos', 'array-contains-any', grupos.slice(0, 30)),
    ),
    (snap) =>
      onProgramas(
        snap.docs
          .map((d) => programaDesdeDocumento(d.id, d.data()))
          .filter((p) => p.para !== 'todos')
          .sort(porCreacion),
      ),
    (error) => onError?.(error),
  )
}
