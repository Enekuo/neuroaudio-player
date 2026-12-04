import type { AudioProfesional } from '../../audiosProfesional/modelo'
import type { ListaProfesional } from '../../listasProfesional/modelo'

/**
 * Migración de los datos de antes al sistema de grupos (fase 7), sin
 * Firebase: qué se convierte y cómo. Se prueba sola (modelo.test.ts).
 * Todo es idempotente: si se corta a medias, la próxima vez sigue donde
 * se quedó y nada se duplica.
 */

/**
 * El audio de la Biblioteca de un general antiguo (subido directamente en
 * Audios, antes de que todo pasara por la Biblioteca). El id es fijo: así,
 * si la copia se corta, la próxima vez se reconoce y no se duplica.
 */
export const idBibliotecaDe = (generalId: string) => `${generalId}__biblioteca`

/** Los generales antiguos: los que aún no tienen su original en la Biblioteca. */
export const generalesAntiguos = (generales: readonly AudioProfesional[]) =>
  generales.filter((g) => g.tipo === 'general' && !g.deMisAudios)

/** El original en la Biblioteca de un general antiguo (sin las fechas). */
export function bibliotecaDesdeGeneral(
  general: AudioProfesional,
  profesionalUid: string,
) {
  const id = idBibliotecaDe(general.id)
  return {
    id,
    datos: {
      profesionalUid,
      titulo: general.titulo,
      descripcion: general.descripcion,
      estado: 'publicado',
      tipo: 'biblioteca',
      destinatarioUid: null,
      etiquetas: [],
      archivo: `bibliotecaPro/${profesionalUid}/${id}/archivo`,
      duracionSegundos: general.duracionSegundos,
      tamanoBytes: general.tamanoBytes,
      contieneSalud: general.contieneSalud,
      orden: 0,
      portada: general.portada,
      portadaImagen: general.portada === 'propia' ? general.portadaImagen : null,
      enAudios: true,
      publicoEnAudios: general.estado === 'publicado',
    },
  }
}

/**
 * El general nuevo que sustituye al antiguo ({B}__general): el mismo
 * título, estado y orden, con el archivo de su original en la Biblioteca.
 */
export function generalDesdeAntiguo(
  general: AudioProfesional,
  profesionalUid: string,
) {
  const original = bibliotecaDesdeGeneral(general, profesionalUid)
  return {
    id: `${original.id}__general`,
    datos: {
      profesionalUid,
      titulo: general.titulo,
      descripcion: general.descripcion,
      estado: general.estado,
      tipo: 'general',
      destinatarioUid: null,
      deMisAudios: original.id,
      archivo: original.datos.archivo,
      duracionSegundos: general.duracionSegundos,
      tamanoBytes: general.tamanoBytes,
      contieneSalud: general.contieneSalud,
      orden: general.orden,
      portada: general.portada,
      portadaImagen: general.portada === 'propia' ? general.portadaImagen : null,
    },
  }
}

/**
 * Las listas cuyos audios generales se cambian por su original de la
 * Biblioteca (el mismo audio): {X}__general → X, y un general antiguo ya
 * copiado → su original. Los que no tienen original se quedan. Sin repetir.
 */
export function listasConOriginales(
  listas: readonly ListaProfesional[],
  biblioteca: readonly AudioProfesional[],
) {
  const originales = new Set(biblioteca.filter((a) => !a.hechoPara).map((a) => a.id))
  const original = (id: string) => {
    const deGeneral = id.endsWith('__general') ? id.slice(0, -'__general'.length) : null
    if (deGeneral && originales.has(deGeneral)) return deGeneral
    if (originales.has(idBibliotecaDe(id))) return idBibliotecaDe(id)
    return id
  }
  return listas.flatMap((lista) => {
    const audios = [...new Set(lista.audios.map(original))]
    const igual =
      audios.length === lista.audios.length && audios.every((id, i) => id === lista.audios[i])
    return igual ? [] : [{ lista, audios }]
  })
}
