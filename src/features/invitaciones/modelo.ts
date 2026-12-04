import { enlaceWeb } from '../../config/web'
import {
  gruposDesdeCampo,
  gruposDesdeDesdeCampo,
  type GruposDesde,
} from '../grupos/modelo'

/**
 * Enlace de invitación y lista de correos del profesional.
 * - Cada profesional tiene un enlace: www.getneuroaudio.com/i/{token}.
 * - Y una lista de correos (los Gmails de sus clientes). Quien entra en
 *   NeuroAudio con un correo de la lista tiene acceso a su contenido al
 *   momento (por el enlace o directamente); quien no, entra como oyente
 *   normal.
 * Lo que aquí se decide (formato del token y de los correos, textos para
 * compartir, qué ve quien abre el enlace) va sin Firebase, para probar cada
 * caso. Las reglas (firestore.rules: invitaciones, enlacesInvitacion,
 * invitados, vinculos) imponen lo mismo: si cambias algo aquí, cámbialo allí.
 */

/**
 * Ruta de la página de invitación. NO debe cambiar nunca: los enlaces ya
 * compartidos (y, con la app en las tiendas, los que abran la app) la usan.
 */
export const RUTA_INVITACION = '/i'

/** Caracteres al azar del token (base 62: unos 119 bits, imposible de adivinar). */
export const LARGO_ALEATORIO = 20
/** Largo máximo de la parte del nombre. */
export const LARGO_NOMBRE_TOKEN = 20

/**
 * Correos que un profesional puede tener en su lista, como mucho (límite
 * técnico, el mismo que maxInvitados() en las reglas; los planes se
 * decidirán después). Coincide con los oyentes que carga el panel.
 */
export const MAX_INVITADOS = 500

const ALFABETO =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'

/** El formato que admiten las reglas. */
export const FORMATO_TOKEN = /^([a-z0-9]{1,20}-)?[A-Za-z0-9]{20}$/

export const esTokenValido = (token: string | undefined | null) =>
  typeof token === 'string' && FORMATO_TOKEN.test(token)

/**
 * La parte del nombre del token: la primera palabra, sin tildes ni
 * símbolos, en minúsculas («Lucía Pérez» → «lucia»). Vacía si no queda nada.
 */
export function parteDelNombre(nombre: string) {
  const primera = nombre.trim().split(/\s+/)[0] ?? ''
  return primera
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, LARGO_NOMBRE_TOKEN)
}

/** 20 caracteres al azar (crypto, sin sesgo: se descartan los bytes ≥ 248). */
export function parteAleatoria(
  aleatorio: (n: number) => Uint8Array = (n) =>
    crypto.getRandomValues(new Uint8Array(n)),
) {
  let resultado = ''
  while (resultado.length < LARGO_ALEATORIO) {
    for (const byte of aleatorio(LARGO_ALEATORIO * 2)) {
      if (byte >= 248) continue // 248 = 62 × 4: así todas salen igual de a menudo
      resultado += ALFABETO[byte % 62]
      if (resultado.length === LARGO_ALEATORIO) break
    }
  }
  return resultado
}

/** Token nuevo: «lucia-Ab3dE…» o, sin nombre, solo la parte al azar. */
export function generarToken(
  nombre: string,
  aleatorio?: (n: number) => Uint8Array,
) {
  const parte = parteDelNombre(nombre)
  const azar = parteAleatoria(aleatorio)
  return parte ? `${parte}-${azar}` : azar
}

/** Ruta de la página de invitación de un token: «/i/{token}». */
export const rutaInvitacion = (token: string) =>
  `${RUTA_INVITACION}/${encodeURIComponent(token)}`

/** El enlace completo, siempre sobre la web pública (URL_WEB). */
export const enlaceInvitacion = (token: string) =>
  enlaceWeb(rutaInvitacion(token))

// ---------- Compartir ----------

export const textoInvitacion = (enlace: string) =>
  `Hola, te invito a escuchar mis audios en NeuroAudio: ${enlace}`

export const ASUNTO_CORREO = 'Te invito a NeuroAudio'

/** WhatsApp con el texto ya escrito (la persona elige a quién enviarlo). */
export const urlWhatsApp = (enlace: string) =>
  `https://wa.me/?text=${encodeURIComponent(textoInvitacion(enlace))}`

/** El programa de correo con el asunto y el texto ya escritos. */
export const urlCorreo = (enlace: string) =>
  `mailto:?subject=${encodeURIComponent(ASUNTO_CORREO)}&body=${encodeURIComponent(textoInvitacion(enlace))}`

// ---------- La lista de correos ----------

/** Un correo tal como se guarda y se compara: sin espacios y en minúsculas. */
export const normalizarCorreo = (correo: string) => correo.trim().toLowerCase()

/** El mismo formato que admiten las reglas (correoValido). */
const FORMATO_CORREO = /^[^@/\s]+@[^@/\s]+\.[^@/\s]+$/

/**
 * Por qué no se puede añadir un correo a la lista (null si se puede). Se
 * comprueba ya normalizado.
 */
export function errorAlAnadir(correo: string, lista: readonly string[]) {
  const c = normalizarCorreo(correo)
  if (!c) return 'Escribe el Gmail de tu cliente.'
  if (c.length < 6 || c.length > 254 || !FORMATO_CORREO.test(c))
    return 'Revisa el correo: no parece válido.'
  if (lista.includes(c)) return 'Ese correo ya está en tu lista.'
  if (lista.length >= MAX_INVITADOS)
    return `Tu lista ya tiene ${MAX_INVITADOS} correos, el máximo por ahora.`
  return null
}

/** invitados/{profesionalUid}__{correo}: un correo de la lista del profesional. */
export type Invitado = {
  profesionalUid: string
  correo: string
  /** El uid de la persona cuando ya ha entrado con ese correo. */
  oyenteUid: string | null
  creadoEn: Date | null
  /** Sus grupos (ids) y desde cuándo está en cada uno (tal cual, sin convertir). */
  grupos: string[]
  gruposDesde: GruposDesde
}

export const idInvitado = (profesionalUid: string, correo: string) =>
  `${profesionalUid}__${correo}`

// ---------- Datos ----------

/** enlacesInvitacion/{token}: lo que enseña la página, también sin sesión. */
export type EnlacePublico = {
  profesionalUid: string
  nombre: string
  frase: string
  /** Id de la foto principal copiada (invitaciones/{token}/foto), o null. */
  foto: string | null
}

const texto = (v: unknown) => (typeof v === 'string' ? v : '')
const fecha = (v: unknown) =>
  v && typeof (v as { toDate?: unknown }).toDate === 'function'
    ? (v as { toDate: () => Date }).toDate()
    : null

/** El documento público tal cual, tolerando campos raros; null si no vale. */
export function enlaceDesdeDocumento(
  datos: Record<string, unknown> | undefined,
): EnlacePublico | null {
  if (!datos || typeof datos.profesionalUid !== 'string' || !datos.profesionalUid)
    return null
  return {
    profesionalUid: datos.profesionalUid,
    nombre: texto(datos.nombre),
    frase: texto(datos.frase),
    foto: typeof datos.foto === 'string' && datos.foto ? datos.foto : null,
  }
}

export function invitadoDesdeDocumento(
  datos: Record<string, unknown> | undefined,
): Invitado | null {
  if (
    !datos ||
    typeof datos.profesionalUid !== 'string' ||
    typeof datos.correo !== 'string'
  )
    return null
  return {
    profesionalUid: datos.profesionalUid,
    correo: datos.correo,
    oyenteUid: typeof datos.oyenteUid === 'string' ? datos.oyenteUid : null,
    creadoEn: fecha(datos.creadoEn),
    grupos: gruposDesdeCampo(datos.grupos),
    gruposDesde: gruposDesdeDesdeCampo(datos.gruposDesde),
  }
}

/** La lista, en orden alfabético. */
export const ordenarInvitados = (lista: Invitado[]) =>
  [...lista].sort((a, b) => a.correo.localeCompare(b.correo, 'es'))

// ---------- Quien abre el enlace ----------

/**
 * Lo que ve quien abre /i/{token}:
 * - 'inactivo': el enlace no existe o se cambió.
 * - 'entrar': sin sesión (botón de Google).
 * - 'propio': es el enlace del propio profesional.
 * - 'vinculado' / 'pausado': tiene acceso (activo o en pausa).
 * - 'fueraDeLista': su correo no está en la lista de ese profesional.
 */
export type EstadoInvitacion =
  | 'inactivo'
  | 'entrar'
  | 'propio'
  | 'vinculado'
  | 'pausado'
  | 'fueraDeLista'

export function estadoInvitacion({
  enlace,
  uid,
  vinculo,
}: {
  enlace: EnlacePublico | null
  uid: string | null
  vinculo: 'activo' | 'pausado' | null
}): EstadoInvitacion {
  if (!enlace) return 'inactivo'
  if (!uid) return 'entrar'
  if (uid === enlace.profesionalUid) return 'propio'
  if (vinculo === 'activo') return 'vinculado'
  if (vinculo === 'pausado') return 'pausado'
  return 'fueraDeLista'
}

/**
 * Nombre que se enseña en la página: el del perfil o, si aún no tiene,
 * «tu profesional».
 */
export const nombreVisible = (enlace: EnlacePublico) =>
  enlace.nombre.trim() || 'tu profesional'

/** Iniciales del profesional para la página (sin foto). */
export function inicialesDe(nombre: string) {
  const letras = nombre
    .trim()
    .split(/\s+/)
    .map((p) => p.match(/[\p{L}\p{N}]/u)?.[0])
    .filter(Boolean) as string[]
  return (letras.slice(0, 2).join('') || 'N').toUpperCase()
}

// ---------- Recorrido de la página (sin Firebase) ----------

export type AccionesInvitacion = {
  /** Entra con Google y devuelve el uid. */
  entrar: () => Promise<string>
  /** Tipo de cuenta, o null si no existe users/{uid}. */
  leerCuenta: (uid: string) => Promise<'oyente' | 'profesional' | null>
  crearOyente: (uid: string) => Promise<void>
  /**
   * Si su correo está en la lista de algún profesional y aún no tiene
   * acceso, se lo da (crea su vínculo).
   */
  activarAccesos: (uid: string) => Promise<void>
  /** Su vínculo con el profesional del enlace (después de activarlos). */
  leerVinculo: (uid: string) => Promise<'activo' | 'pausado' | null>
}

/**
 * «Continuar con Google» (sin sesión) o al abrir la página con sesión:
 * entra si hace falta; sin cuenta, la crea como oyente (aceptando términos,
 * como en el registro de oyente); con cuenta, entra con ella. Después le da
 * acceso a quien le tenga en su lista y mira en qué situación queda con el
 * profesional del enlace.
 */
export async function recorridoInvitacion(
  a: AccionesInvitacion,
  enlace: EnlacePublico,
  uidConSesion: string | null,
): Promise<EstadoInvitacion> {
  const uid = uidConSesion ?? (await a.entrar())
  if ((await a.leerCuenta(uid)) === null) await a.crearOyente(uid)
  if (uid === enlace.profesionalUid) return 'propio'
  await a.activarAccesos(uid)
  return estadoInvitacion({ enlace, uid, vinculo: await a.leerVinculo(uid) })
}
