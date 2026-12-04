import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import { getBlob, getMetadata, ref, uploadBytes } from 'firebase/storage'
import { db, storage } from '../../../lib/firebase'
import {
  borrarArchivoAudio,
  borrarPortadaAudio,
  escucharMiBiblioteca,
  escucharMisAudiosGenerales,
  escucharMisEnvios,
  reservarSubidaAudio,
} from '../../audiosProfesional/audioProfesionalService'
import { LIMITES_BIBLIOTECA, rutaPortadaAudio } from '../../audiosProfesional/modelo'
import {
  escucharAccesosDeMisListas,
  escucharMisListas,
  migrarListasSinPara,
} from '../../listasProfesional/listaProfesionalService'
import { reservarSubida } from '../../perfilProfesional/fotos/fotoService'
import { escucharMisOyentes } from '../../perfilProfesional/perfilService'
import type { DatosDeAccesos } from '../../programasProfesional/accesos'
import { guardarConAccesos } from '../../programasProfesional/escribirConAccesos'
import { AHORA, type Operacion } from '../../programasProfesional/planEscritura'
import {
  escucharAccesosDeMisProgramas,
  escucharMisProgramas,
} from '../../programasProfesional/programaService'
import { avisarMigracion } from './estado'
import {
  bibliotecaDesdeGeneral,
  generalDesdeAntiguo,
  generalesAntiguos,
  listasConOriginales,
} from './modelo'

type Escuchar<T> = (
  uid: string,
  on: (valor: T) => void,
  onError: (error: Error) => void,
) => () => void

/** Lo primero que llega de una escucha (y se deja de escuchar). */
function primeraVez<T>(escuchar: Escuchar<T>, uid: string) {
  return new Promise<T>((resolver, rechazar) => {
    let parar: (() => void) | null = null
    let hecho = false
    parar = escuchar(
      uid,
      (valor) => {
        if (hecho) return
        hecho = true
        resolver(valor)
        queueMicrotask(() => parar?.())
      },
      (error) => {
        if (hecho) return
        hecho = true
        rechazar(error)
      },
    )
  })
}

/** Todo lo que decide quién oye cada audio, leído una vez. */
export async function cargarDatosDeAccesos(uid: string): Promise<DatosDeAccesos> {
  const [biblioteca, generales, envios, programas, accesos, listas, accesosLista, vinculos] =
    await Promise.all([
      primeraVez(escucharMiBiblioteca, uid),
      primeraVez(escucharMisAudiosGenerales, uid),
      primeraVez(escucharMisEnvios, uid),
      primeraVez(escucharMisProgramas, uid),
      primeraVez(escucharAccesosDeMisProgramas, uid),
      primeraVez(escucharMisListas, uid),
      primeraVez(escucharAccesosDeMisListas, uid),
      primeraVez(escucharMisOyentes, uid),
    ])
  return { biblioteca, generales, envios, programas, accesos, listas, accesosLista, vinculos }
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * Reserva una subida; si ya se han reservado muchas en este minuto, espera
 * y lo vuelve a intentar (el límite de 10 por minuto también vale aquí).
 */
async function reservarConEspera(reservar: () => Promise<void>) {
  for (let intento = 0; ; intento++) {
    try {
      await reservar()
      return
    } catch (error) {
      if (intento >= 5) throw error
      avisarMigracion({ esperando: true })
      await esperar(61_000)
      avisarMigracion({ esperando: false })
    }
  }
}

/** Los programas de antes «para personas» pasan a «Solo algunos» (lo mismo). */
export async function migrarProgramasParaPersonas(uid: string) {
  const snap = await getDocs(
    query(
      collection(db, 'programasProfesional'),
      where('profesionalUid', '==', uid),
      where('para', '==', 'personas'),
    ),
  )
  for (const d of snap.docs)
    await updateDoc(d.ref, { para: 'algunos', actualizadoEn: serverTimestamp() })
  return snap.size
}

/**
 * Copia un general antiguo a la Biblioteca (una vez, con el mismo archivo y
 * su imagen) y lo cambia por su general nuevo ({B}__general), con el mismo
 * título, estado y orden. El antiguo y sus archivos se borran al final.
 * Las listas que lo tenían pasan a tener el nuevo, en la misma escritura.
 */
async function copiarGeneral(
  uid: string,
  general: Parameters<typeof bibliotecaDesdeGeneral>[0],
  listas: DatosDeAccesos['listas'],
) {
  const original = bibliotecaDesdeGeneral(general, uid)
  const nuevo = generalDesdeAntiguo(general, uid)
  const refOriginal = doc(db, 'audiosProfesional', original.id)

  if (!(await getDoc(refOriginal)).exists()) {
    await reservarConEspera(() => reservarSubidaAudio(uid, original.id))
    const archivo = ref(storage, general.archivo)
    const [contenido, metadatos] = await Promise.all([getBlob(archivo), getMetadata(archivo)])
    await uploadBytes(ref(storage, original.datos.archivo), contenido, {
      contentType: metadatos.contentType ?? 'audio/mpeg',
    })
    if (general.portada === 'propia' && general.portadaImagen) {
      const imagenId = general.portadaImagen
      await reservarConEspera(() => reservarSubida(uid, imagenId))
      const imagen = ref(storage, rutaPortadaAudio(uid, general.id, imagenId))
      const [img, metaImg] = await Promise.all([getBlob(imagen), getMetadata(imagen)])
      await uploadBytes(ref(storage, rutaPortadaAudio(uid, original.id, imagenId, true)), img, {
        contentType: metaImg.contentType ?? 'image/webp',
      })
    }
    // Primero el original (las reglas lo miran al crear su general).
    const lote = writeBatch(db)
    lote.set(refOriginal, {
      ...original.datos,
      creadoEn: serverTimestamp(),
      actualizadoEn: serverTimestamp(),
    })
    await lote.commit()
  }

  // El general nuevo, fuera el antiguo y las listas con el nuevo, a la vez:
  // nadie que lo oía deja de oírlo.
  const lote = writeBatch(db)
  const refNuevo = doc(db, 'audiosProfesional', nuevo.id)
  if (!(await getDoc(refNuevo)).exists())
    lote.set(refNuevo, { ...nuevo.datos, creadoEn: serverTimestamp(), actualizadoEn: serverTimestamp() })
  lote.delete(doc(db, 'audiosProfesional', general.id))
  for (const l of listas ?? []) {
    if (!l.audios.includes(general.id)) continue
    lote.update(doc(db, 'listasProfesional', l.id), {
      audios: [...new Set(l.audios.map((id) => (id === general.id ? nuevo.id : id)))],
      actualizadoEn: serverTimestamp(),
    })
  }
  await lote.commit()

  // Los archivos del antiguo, al final (ya no los usa nadie).
  await borrarArchivoAudio(general.archivo).catch((e) =>
    console.warn('No se pudo borrar el archivo antiguo', e),
  )
  if (general.portada === 'propia' && general.portadaImagen)
    await borrarPortadaAudio(uid, general.id, general.portadaImagen, false).catch(() => {})
}

/**
 * Toda la migración de los datos de antes, en orden. Cada paso es seguro de
 * repetir: si algo se corta, la próxima vez sigue donde se quedó.
 * 1. Listas sin «para» → «para todos» (lo que eran).
 * 2. Programas «para personas» → «Solo algunos» (las mismas personas).
 * 3. Audios generales antiguos → copiados a la Biblioteca (como si se
 *    hubieran subido ahora: su original y su general en Audios).
 * 4. Listas con audios generales → con su original de la Biblioteca.
 * 5. Quién oye cada audio, recalculado (envíos, audios personales de antes,
 *    programas y listas), en el orden seguro.
 * Los envíos y los audios «para una persona» de antes no cambian: siguen
 * valiendo tal cual.
 */
export async function migrarTodo(uid: string) {
  avisarMigracion({ fase: 'listas' })
  await migrarListasSinPara(uid)
  await migrarProgramasParaPersonas(uid)

  let datos = await cargarDatosDeAccesos(uid)
  const antiguos = generalesAntiguos(datos.generales)
  const hueco = Math.max(0, LIMITES_BIBLIOTECA.audios - datos.biblioteca.length)
  const aCopiar = antiguos.slice(0, hueco)
  if (aCopiar.length > 0) {
    avisarMigracion({ fase: 'copiando', hechos: 0, total: aCopiar.length })
    let listas = datos.listas ?? []
    for (const [i, general] of aCopiar.entries()) {
      await copiarGeneral(uid, general, listas)
      // Las listas ya tienen el nuevo (para el siguiente).
      const nuevoId = generalDesdeAntiguo(general, uid).id
      listas = listas.map((l) => ({
        ...l,
        audios: [...new Set(l.audios.map((id) => (id === general.id ? nuevoId : id)))],
      }))
      avisarMigracion({ fase: 'copiando', hechos: i + 1, total: aCopiar.length })
    }
    datos = await cargarDatosDeAccesos(uid)
  }

  avisarMigracion({ fase: 'accesos' })
  const cambios = listasConOriginales(datos.listas ?? [], datos.biblioteca)
  const principal: Operacion[] = cambios.map(({ lista, audios }) => ({
    tipo: 'update',
    ruta: `listasProfesional/${lista.id}`,
    datos: { audios, actualizadoEn: AHORA },
  }))
  const porId = new Map(cambios.map((c) => [c.lista.id, c.audios]))
  await guardarConAccesos(uid, datos, {
    principal,
    despues: {
      listas: (datos.listas ?? []).map((l) =>
        porId.has(l.id) ? { ...l, audios: porId.get(l.id) as string[] } : l,
      ),
    },
  })
  const sinSitio = antiguos.length - aCopiar.length
  avisarMigracion({ fase: 'hecho', sinSitio })
  return { copiados: aCopiar.length, sinSitio, listas: cambios.length }
}
