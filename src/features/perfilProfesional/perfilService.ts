import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore'
import { db } from '../../lib/firebase'
import {
  MAX_OYENTES,
  REDES,
  idVinculo,
  oyenteDesdeVinculo,
  ordenarOyentes,
  perfilVacio,
  type OyenteDelProfesional,
  type Enlaces,
  type FotoPerfil,
  type PerfilProfesional,
  type SeccionPerfil,
} from './modelo'
import { esTiempoRespuesta } from './validacion'
import { esEncuadre } from './fotos/encuadre'

const texto = (valor: unknown) => (typeof valor === 'string' ? valor : '')

/**
 * Convierte el documento de Firestore en un perfil, tolerando campos que
 * falten o vengan mal: un perfil a medias se muestra con lo que haya.
 */
export function perfilDesdeDocumento(
  data: DocumentData | undefined,
): PerfilProfesional {
  const vacio = perfilVacio()
  if (!data) return vacio

  const enlaces: Enlaces = {}
  if (data.enlaces && typeof data.enlaces === 'object') {
    for (const red of REDES) {
      const url = texto(data.enlaces[red])
      if (url) enlaces[red] = url
    }
  }

  const fotos: FotoPerfil[] = Array.isArray(data.fotos)
    ? data.fotos
        .filter(
          (f: unknown): f is Record<string, unknown> =>
            !!f && typeof f === 'object',
        )
        .map((f) => ({
          id: texto(f.id),
          alt: texto(f.alt),
          ...(esEncuadre(f.encuadre) ? { encuadre: f.encuadre } : {}),
        }))
        .filter((f) => f.id)
    : []

  const secciones: SeccionPerfil[] = Array.isArray(data.secciones)
    ? data.secciones
        .filter(
          (s: unknown): s is Record<string, unknown> =>
            !!s && typeof s === 'object',
        )
        .map((s) => ({
          id: texto(s.id),
          titulo: texto(s.titulo),
          texto: texto(s.texto),
          fotoIds: Array.isArray(s.fotoIds)
            ? s.fotoIds.filter((id): id is string => typeof id === 'string')
            : [],
          visible: s.visible !== false,
        }))
        .filter((s) => s.id)
    : []

  const principal = texto(data.fotoPrincipalId)

  return {
    nombre: texto(data.nombre),
    frase: texto(data.frase),
    dedicacion: texto(data.dedicacion),
    enlaces,
    bienvenida: texto(data.bienvenida),
    respuesta: esTiempoRespuesta(data.respuesta ?? null)
      ? (data.respuesta ?? null)
      : null,
    fotos,
    fotoPrincipalId: fotos.some((f) => f.id === principal) ? principal : null,
    secciones,
  }
}

/**
 * Escucha en vivo el perfil de un profesional. Solo funciona para el propio
 * profesional o un oyente vinculado: las reglas rechazan al resto, y entonces
 * se llama a `onError`.
 */
export function escucharPerfil(
  profesionalUid: string,
  onPerfil: (perfil: PerfilProfesional | null) => void,
  onError?: (error: Error) => void,
) {
  return onSnapshot(
    doc(db, 'perfilesProfesionales', profesionalUid),
    (snap) =>
      onPerfil(snap.exists() ? perfilDesdeDocumento(snap.data()) : null),
    (error) => onError?.(error),
  )
}

/**
 * Guarda el perfil completo del profesional con sesión. Los enlaces deben
 * llegar ya normalizados (validarPerfil). Al guardar, los oyentes vinculados
 * ven los cambios en vivo.
 */
export async function guardarPerfil(
  profesionalUid: string,
  perfil: PerfilProfesional,
) {
  await setDoc(doc(db, 'perfilesProfesionales', profesionalUid), {
    nombre: perfil.nombre.trim(),
    frase: perfil.frase.trim(),
    dedicacion: perfil.dedicacion.trim(),
    enlaces: perfil.enlaces,
    bienvenida: perfil.bienvenida.trim(),
    respuesta: perfil.respuesta,
    // El encuadre va dentro de cada foto (Firestore no admite campos
    // undefined, así que solo se escribe si lo hay).
    fotos: perfil.fotos.map((f) => ({
      id: f.id,
      alt: f.alt.trim(),
      ...(f.encuadre ? { encuadre: f.encuadre } : {}),
    })),
    fotoPrincipalId: perfil.fotoPrincipalId,
    secciones: perfil.secciones.map((s) => ({
      id: s.id,
      titulo: s.titulo.trim(),
      texto: s.texto,
      fotoIds: s.fotoIds,
      visible: s.visible,
    })),
    actualizadoEn: serverTimestamp(),
  })
}

/**
 * Si una instantánea de vínculos ya está confirmada por el servidor. El
 * vínculo que crea la propia app (al darle acceso, ActivadorDeAccesos) llega
 * primero como escritura local, antes de existir en el servidor: si con eso
 * se empezaran a leer los audios del profesional, las reglas aún no los
 * dejarían, Firestore cerraría esas escuchas para siempre y no cargarían
 * hasta recargar la página. Con la confirmación, ya los dejan.
 */
export const soloConfirmado = (snap: {
  metadata: { hasPendingWrites: boolean }
}) => !snap.metadata.hasPendingWrites

export type VinculoDelOyente = {
  profesionalUid: string
  /** Cuándo se creó el vínculo (campo opcional `creadoEn`), si lo tiene. */
  creadoEn: Date | null
}

/**
 * Escucha los vínculos activos del oyente. La consulta pide solo los suyos
 * (oyenteUid == su uid) y activos: es lo que permiten las reglas. Solo avisa
 * con lo que ya ha confirmado el servidor (ver soloConfirmado).
 */
export function escucharProfesionalesDelOyente(
  oyenteUid: string,
  onVinculos: (vinculos: VinculoDelOyente[]) => void,
  onError?: (error: Error) => void,
) {
  const vinculos = query(
    collection(db, 'vinculos'),
    where('oyenteUid', '==', oyenteUid),
    where('estado', '==', 'activo'),
  )
  return onSnapshot(
    vinculos,
    { includeMetadataChanges: true },
    (snap) =>
      soloConfirmado(snap) &&
      onVinculos(
        snap.docs
          .map((d) => {
            const data = d.data()
            return {
              profesionalUid: data.profesionalUid,
              creadoEn:
                typeof data.creadoEn?.toDate === 'function'
                  ? (data.creadoEn.toDate() as Date)
                  : null,
            }
          })
          .filter(
            (v): v is VinculoDelOyente => typeof v.profesionalUid === 'string',
          ),
      ),
    (error) => onError?.(error),
  )
}

/** Profesionales por consulta en «todos los profesionales». */
export const PROFESIONALES_POR_PAGINA = 50

export type PaginaProfesionales = {
  profesionales: { uid: string; perfil: PerfilProfesional }[]
  /** Para pedir la siguiente página; null si no hay más. */
  siguiente: QueryDocumentSnapshot | null
}

/**
 * PRUEBA TEMPORAL (modo «todos», ver modoProfesionales.ts): una página de
 * todos los perfiles con nombre, por orden de nombre en Firestore (por bytes:
 * quien la usa reordena con el orden alfabético español). Una sola lectura,
 * no en vivo, para no releer 50 perfiles con cada cambio de cualquiera.
 * Necesita las reglas «modo todos».
 */
export async function obtenerProfesionales(
  desde: QueryDocumentSnapshot | null = null,
): Promise<PaginaProfesionales> {
  const filtros = [
    where('nombre', '>', ''),
    orderBy('nombre'),
    ...(desde ? [startAfter(desde)] : []),
    limit(PROFESIONALES_POR_PAGINA),
  ]
  const snap = await getDocs(
    query(collection(db, 'perfilesProfesionales'), ...filtros),
  )
  return {
    profesionales: snap.docs.map((d) => ({
      uid: d.id,
      perfil: perfilDesdeDocumento(d.data()),
    })),
    siguiente:
      snap.docs.length === PROFESIONALES_POR_PAGINA
        ? snap.docs[snap.docs.length - 1]
        : null,
  }
}

/**
 * ¿Tiene el oyente con sesión un vínculo activo con este profesional? En
 * vivo (si se pausa o se activa, la página cambia sola). Es una consulta y no
 * una lectura del documento para que «no hay vínculo» llegue como `false` y
 * no como un error de permiso.
 */
export function escucharVinculoActivo(
  profesionalUid: string,
  oyenteUid: string,
  onVinculado: (vinculado: boolean) => void,
  onError?: (error: Error) => void,
) {
  return onSnapshot(
    query(
      collection(db, 'vinculos'),
      where('profesionalUid', '==', profesionalUid),
      where('oyenteUid', '==', oyenteUid),
      where('estado', '==', 'activo'),
    ),
    { includeMetadataChanges: true },
    (snap) => soloConfirmado(snap) && onVinculado(!snap.empty),
    (error) => onError?.(error),
  )
}

/**
 * Cuándo empezó el vínculo de este oyente con un profesional (el día 1 de
 * los programas para todos que ya estaban publicados). null si no hay
 * vínculo, no se puede leer o no tiene fecha.
 */
export function escucharInicioVinculo(
  profesionalUid: string,
  oyenteUid: string,
  onInicio: (inicio: Date | null) => void,
) {
  return onSnapshot(
    doc(db, 'vinculos', idVinculo(profesionalUid, oyenteUid)),
    (snap) => {
      const creadoEn = snap.data()?.creadoEn
      onInicio(
        typeof creadoEn?.toDate === 'function' ? creadoEn.toDate() : null,
      )
    },
    () => onInicio(null),
  )
}

/**
 * Los oyentes del profesional con sesión: sus vínculos (activos y en pausa),
 * en vivo, con nombre, correo y fechas si los tienen; hasta MAX_OYENTES, del
 * más reciente al más antiguo (se ordenan aquí: sin índice nuevo). En «Para
 * una persona» los activos se pueden elegir como destinatario; los pausados
 * sirven para nombrar los audios que ya tenían.
 */
export function escucharMisOyentes(
  profesionalUid: string,
  onOyentes: (oyentes: OyenteDelProfesional[]) => void,
  onError?: (error: Error) => void,
) {
  return onSnapshot(
    query(
      collection(db, 'vinculos'),
      where('profesionalUid', '==', profesionalUid),
      limit(MAX_OYENTES),
    ),
    (snap) =>
      onOyentes(
        ordenarOyentes(
          snap.docs.flatMap((d) => {
            const oyente = oyenteDesdeVinculo(
              d.data({ serverTimestamps: 'estimate' }),
            )
            // Un vínculo de prueba consigo mismo no cuenta como oyente.
            return oyente && oyente.oyenteUid !== profesionalUid ? [oyente] : []
          }),
        ),
      ),
    (error) => onError?.(error),
  )
}

/**
 * Pausa o reanuda a un oyente (página «Oyentes»). En pausa deja de ver tus
 * audios al momento; al reanudar vuelve a verlo todo (no se borra nada).
 */
export async function cambiarEstadoVinculo(
  profesionalUid: string,
  oyenteUid: string,
  estado: 'activo' | 'pausado',
) {
  await updateDoc(doc(db, 'vinculos', idVinculo(profesionalUid, oyenteUid)), {
    estado,
    estadoCambiadoEn: serverTimestamp(),
  })
}

/**
 * Como escucharMisOyentes, pero solo los activos y en pausa (sin los
 * inactivos, que ya no están en su lista): la página «Oyentes». Así el
 * máximo de MAX_OYENTES cuenta solo a quienes están en su lista.
 */
export function escucharMisOyentesVigentes(
  profesionalUid: string,
  onOyentes: (oyentes: OyenteDelProfesional[]) => void,
  onError?: (error: Error) => void,
) {
  return onSnapshot(
    query(
      collection(db, 'vinculos'),
      where('profesionalUid', '==', profesionalUid),
      where('estado', 'in', ['activo', 'pausado']),
      limit(MAX_OYENTES),
    ),
    (snap) =>
      onOyentes(
        ordenarOyentes(
          snap.docs.flatMap((d) => {
            const oyente = oyenteDesdeVinculo(
              d.data({ serverTimestamps: 'estimate' }),
            )
            return oyente && oyente.oyenteUid !== profesionalUid ? [oyente] : []
          }),
        ),
      ),
    (error) => onError?.(error),
  )
}

/** Lo de su vínculo que necesita el oyente: desde cuándo y sus grupos. */
export type MiVinculo = {
  creadoEn: Date | null
  /** Sus grupos con ese profesional (ids sin nombre: no ve los grupos). */
  grupos: string[]
  /** Desde cuándo está en cada grupo. */
  gruposDesde: Record<string, Date | null>
}

/**
 * Su vínculo con un profesional, en vivo (el día 1 de los programas y sus
 * grupos, para pedir lo de sus grupos). null si no hay o no se puede leer.
 */
export function escucharMiVinculo(
  profesionalUid: string,
  oyenteUid: string,
  onVinculo: (vinculo: MiVinculo | null) => void,
) {
  const fecha = (v: unknown) =>
    v && typeof (v as { toDate?: unknown }).toDate === 'function'
      ? (v as { toDate: () => Date }).toDate()
      : null
  return onSnapshot(
    doc(db, 'vinculos', idVinculo(profesionalUid, oyenteUid)),
    (snap) => {
      if (!snap.exists()) return onVinculo(null)
      const d = snap.data()
      const desde =
        d.gruposDesde && typeof d.gruposDesde === 'object' ? d.gruposDesde : {}
      onVinculo({
        creadoEn: fecha(d.creadoEn),
        grupos: Array.isArray(d.grupos)
          ? d.grupos.filter((g: unknown): g is string => typeof g === 'string')
          : [],
        gruposDesde: Object.fromEntries(
          Object.entries(desde as Record<string, unknown>).map(([g, v]) => [g, fecha(v)]),
        ),
      })
    },
    () => onVinculo(null),
  )
}
