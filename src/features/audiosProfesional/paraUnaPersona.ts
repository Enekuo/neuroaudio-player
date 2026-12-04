import {
  etiquetaOyente,
  type OyenteDelProfesional,
} from '../perfilProfesional/modelo'
import type { AudioProfesional, EnvioAudio } from './modelo'

/**
 * «Para una persona» (página Audios), sin Firebase: lo de cada persona
 * organizado por persona. Lo suyo son:
 * - los audios de la Biblioteca que le has enviado (enviosAudio), con su
 *   nota; los «Hecho para» ella se suben desde su tarjeta;
 * - los audios «personales» de antes (tipo 'personal'), sin nota.
 * Se prueba solo (paraUnaPersona.test.ts).
 */

export type AudioDePersona = {
  /** Clave estable: el id del envío o el del audio de antes. */
  clave: string
  audio: AudioProfesional
  /** Su envío (null en un audio personal de antes). */
  envio: EnvioAudio | null
  nota: string
  /** Cuándo lo recibió (el envío) o se creó (uno de antes). */
  fecha: Date | null
}

export type TarjetaPersona = {
  oyente: OyenteDelProfesional
  nombre: string
  audios: number
  /** Cuándo recibió el último (null si ninguno). */
  ultimo: Date | null
}

const tiempo = (d: Date | null) => d?.getTime() ?? 0

/** Sus audios, del último que recibió al primero. */
export function audiosDePersona(
  oyenteUid: string,
  {
    envios,
    biblioteca,
    personales,
  }: {
    envios: readonly EnvioAudio[]
    biblioteca: readonly AudioProfesional[]
    personales: readonly AudioProfesional[]
  },
): AudioDePersona[] {
  const porId = new Map(biblioteca.map((a) => [a.id, a]))
  const deEnvios = envios
    .filter((e) => e.oyenteUid === oyenteUid)
    .flatMap((envio) => {
      const audio = porId.get(envio.audioId)
      return audio
        ? [{ clave: envio.id, audio, envio, nota: envio.nota ?? '', fecha: envio.creadoEn }]
        : []
    })
  const deAntes = personales
    .filter((a) => a.destinatarioUid === oyenteUid)
    .map((audio) => ({ clave: audio.id, audio, envio: null, nota: '', fecha: audio.creadoEn }))
  return [...deEnvios, ...deAntes].sort((a, b) => tiempo(b.fecha) - tiempo(a.fecha))
}

/** ¿Su Gmail vuelve a estar en la lista? (Inactiva, pero ya «Aún no ha entrado».) */
export const vuelveAEstar = (
  oyente: Pick<OyenteDelProfesional, 'estado' | 'email'>,
  correosEnLista: ReadonlySet<string>,
) =>
  oyente.estado === 'inactivo' &&
  Boolean(oyente.email) &&
  correosEnLista.has(oyente.email.toLowerCase())

/**
 * Una tarjeta por persona: las de su lista (activas y en pausa), por nombre;
 * y aparte, las inactivas (quitadas de la lista), con sus audios guardados.
 * Una inactiva cuyo Gmail vuelve a estar en la lista (`correosEnLista`) ya
 * no sale entre las inactivas: está como «Aún no ha entrado» hasta que
 * entre y recupere lo suyo.
 */
export function tarjetasPersonas(
  oyentes: readonly OyenteDelProfesional[],
  datos: Parameters<typeof audiosDePersona>[1],
  correosEnLista: ReadonlySet<string> = new Set(),
) {
  const tarjeta = (oyente: OyenteDelProfesional): TarjetaPersona => {
    const suyos = audiosDePersona(oyente.oyenteUid, datos)
    return {
      oyente,
      nombre: etiquetaOyente(oyente),
      audios: suyos.length,
      ultimo: suyos[0]?.fecha ?? null,
    }
  }
  const porNombre = (a: TarjetaPersona, b: TarjetaPersona) =>
    a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' })
  return {
    vigentes: oyentes.filter((o) => o.estado !== 'inactivo').map(tarjeta).sort(porNombre),
    inactivas: oyentes
      .filter((o) => o.estado === 'inactivo' && !vuelveAEstar(o, correosEnLista))
      .map(tarjeta)
      .sort(porNombre),
  }
}

/** Buscador de tarjetas (nombre o correo). */
export function filtrarTarjetas(tarjetas: readonly TarjetaPersona[], busqueda: string) {
  const normalizar = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const q = normalizar(busqueda.trim())
  return q
    ? tarjetas.filter((t) => normalizar(t.nombre).includes(q) || normalizar(t.oyente.email).includes(q))
    : [...tarjetas]
}

/**
 * Lo que se borra al «Eliminar sus audios» de una persona inactiva: sus
 * envíos, los audios «Hecho para» ella, sus audios personales de antes, sus
 * accesos a listas y programas, tu nota privada y su vínculo (su registro).
 * Los audios de la Biblioteca que no eran solo suyos se quedan.
 */
export function loQueSeBorra(
  oyenteUid: string,
  datos: {
    envios: readonly EnvioAudio[]
    biblioteca: readonly AudioProfesional[]
    personales: readonly AudioProfesional[]
    accesosPrograma: readonly { id: string; oyenteUid: string }[]
    accesosLista: readonly { listaId: string; oyenteUid: string }[]
  },
) {
  return {
    envios: datos.envios.filter((e) => e.oyenteUid === oyenteUid),
    hechosParaElla: datos.biblioteca.filter((a) => a.hechoPara === oyenteUid),
    personales: datos.personales.filter((a) => a.destinatarioUid === oyenteUid),
    accesosPrograma: datos.accesosPrograma.filter((a) => a.oyenteUid === oyenteUid),
    accesosLista: datos.accesosLista.filter((a) => a.oyenteUid === oyenteUid),
  }
}
