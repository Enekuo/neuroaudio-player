import { parteAleatoria } from '../invitaciones/modelo'

/**
 * Grupos del profesional (colección `grupos`). Un grupo son personas y
 * listas o programas: lo de un grupo solo lo ven las personas de ese grupo
 * con vínculo activo. Son privados del profesional: ningún oyente los lee.
 *
 * Quién está en cada grupo se guarda en la persona: `grupos` (ids) y
 * `gruposDesde` (desde cuándo está en cada uno) en su entrada de la lista
 * (invitados/…) y, si ya ha entrado, igual en su vínculo. Las reglas exigen
 * que los dos coincidan.
 *
 * Los límites coinciden con firestore.rules (grupos, invitados, vinculos):
 * si cambias uno, cambia el otro.
 */

/** Grupos que puede tener un profesional (los cuenta la app). */
export const MAX_GRUPOS = 30
/** Grupos en los que puede estar una persona (maxGruposPorPersona()). */
export const MAX_GRUPOS_POR_PERSONA = 10

export const LIMITES_GRUPO = {
  nombre: 60,
  descripcion: 300,
} as const

export const COLORES_GRUPO = [
  'azul',
  'turquesa',
  'verde',
  'amarillo',
  'naranja',
  'rojo',
  'rosa',
  'morado',
  'gris',
] as const

export type ColorGrupo = (typeof COLORES_GRUPO)[number]

/** Nombre de cada color (para el selector y los lectores de pantalla). */
export const NOMBRE_COLOR: Record<ColorGrupo, string> = {
  azul: 'Azul',
  turquesa: 'Turquesa',
  verde: 'Verde',
  amarillo: 'Amarillo',
  naranja: 'Naranja',
  rojo: 'Rojo',
  rosa: 'Rosa',
  morado: 'Morado',
  gris: 'Gris',
}

/**
 * Tono de cada color en modo claro y oscuro (la familia de colores de las
 * consolas de Google): `punto` para el círculo, `fondo` y `texto` para la
 * etiqueta.
 */
export const TONOS_GRUPO: Record<
  ColorGrupo,
  Record<'light' | 'dark', { punto: string; fondo: string; texto: string }>
> = {
  azul: {
    light: { punto: '#1a73e8', fondo: '#e8f0fe', texto: '#174ea6' },
    dark: { punto: '#8ab4f8', fondo: '#0b3d6e', texto: '#d2e3fc' },
  },
  turquesa: {
    light: { punto: '#12a4af', fondo: '#e4f7fb', texto: '#007b83' },
    dark: { punto: '#78d9ec', fondo: '#004a50', texto: '#cbf0f8' },
  },
  verde: {
    light: { punto: '#1e8e3e', fondo: '#e6f4ea', texto: '#137333' },
    dark: { punto: '#81c995', fondo: '#0f5223', texto: '#ceead6' },
  },
  amarillo: {
    light: { punto: '#f9ab00', fondo: '#fef7e0', texto: '#8c5b00' },
    dark: { punto: '#fdd663', fondo: '#5c4400', texto: '#feefc3' },
  },
  naranja: {
    light: { punto: '#e8710a', fondo: '#feefe3', texto: '#b06000' },
    dark: { punto: '#fcad70', fondo: '#663000', texto: '#fedfc8' },
  },
  rojo: {
    light: { punto: '#d93025', fondo: '#fce8e6', texto: '#a50e0e' },
    dark: { punto: '#f28b82', fondo: '#6d1712', texto: '#fad2cf' },
  },
  rosa: {
    light: { punto: '#e52592', fondo: '#fde7f3', texto: '#9c166b' },
    dark: { punto: '#ff8bcb', fondo: '#66123f', texto: '#fdcfe8' },
  },
  morado: {
    light: { punto: '#9334e6', fondo: '#f3e8fd', texto: '#681da8' },
    dark: { punto: '#c58af9', fondo: '#45156e', texto: '#e9d2fd' },
  },
  gris: {
    light: { punto: '#5f6368', fondo: '#f1f3f4', texto: '#3c4043' },
    dark: { punto: '#bdc1c6', fondo: '#3c4043', texto: '#e8eaed' },
  },
}

export type Grupo = {
  id: string
  profesionalUid: string
  nombre: string
  descripcion: string
  color: ColorGrupo
  creadoEn: Date | null
  actualizadoEn: Date | null
}

/** Lo que se escribe al crear o editar (el resto lo pone el servicio). */
export type DatosGrupo = Pick<Grupo, 'nombre' | 'descripcion' | 'color'>

/** Id de un grupo nuevo: {uid}__grupo__{20 al azar}. Nunca se repite. */
export const nuevoIdGrupo = (
  profesionalUid: string,
  aleatorio?: (n: number) => Uint8Array,
) => `${profesionalUid}__grupo__${parteAleatoria(aleatorio)}`

const fecha = (v: unknown) =>
  v && typeof (v as { toDate?: unknown }).toDate === 'function'
    ? (v as { toDate: () => Date }).toDate()
    : null

const esColor = (v: unknown): v is ColorGrupo =>
  typeof v === 'string' && (COLORES_GRUPO as readonly string[]).includes(v)

export function grupoDesdeDocumento(
  id: string,
  d: Record<string, unknown> | undefined,
): Grupo | null {
  if (!d || typeof d.profesionalUid !== 'string') return null
  return {
    id,
    profesionalUid: d.profesionalUid,
    nombre: typeof d.nombre === 'string' ? d.nombre : '',
    descripcion: typeof d.descripcion === 'string' ? d.descripcion : '',
    color: esColor(d.color) ? d.color : 'gris',
    creadoEn: fecha(d.creadoEn),
    actualizadoEn: fecha(d.actualizadoEn),
  }
}

/** Por nombre, sin distinguir tildes ni mayúsculas. */
export const ordenarGrupos = (grupos: Grupo[]) =>
  [...grupos].sort(
    (a, b) =>
      a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }) ||
      a.id.localeCompare(b.id),
  )

/** Por qué no se puede guardar un grupo (null si se puede). */
export function errorGrupo(datos: DatosGrupo) {
  const nombre = datos.nombre.trim()
  if (!nombre) return 'Ponle un nombre al grupo.'
  if (nombre.length > LIMITES_GRUPO.nombre)
    return `El nombre puede tener como mucho ${LIMITES_GRUPO.nombre} caracteres.`
  if (datos.descripcion.trim().length > LIMITES_GRUPO.descripcion)
    return `La descripción puede tener como mucho ${LIMITES_GRUPO.descripcion} caracteres.`
  if (!esColor(datos.color)) return 'Elige un color.'
  return null
}

/** Los ids de grupo de un documento (sin repetir y solo textos). */
export function gruposDesdeCampo(v: unknown): string[] {
  if (!Array.isArray(v)) return []
  return [...new Set(v.filter((g): g is string => typeof g === 'string'))]
}

/**
 * `gruposDesde` tal cual viene de Firestore (cada valor, un Timestamp). Se
 * guarda sin convertir: al copiarlo a otro documento tiene que quedar
 * idéntico (las reglas comparan los dos), y una Date perdería precisión.
 */
export type GruposDesde = Record<string, unknown>

export function gruposDesdeDesdeCampo(v: unknown): GruposDesde {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
  return { ...(v as Record<string, unknown>) }
}

/** Desde cuándo está en un grupo (null si no se sabe). */
export const fechaEnGrupo = (desde: GruposDesde, grupoId: string) =>
  fecha(desde[grupoId])

/**
 * Los grupos nuevos de una persona y desde cuándo está en cada uno: los que
 * ya tenía conservan su fecha; los nuevos llevan `ahora` (la hora del
 * servidor al escribir). Sin repetir y en el orden elegido.
 */
export function cambioDeGrupos<T>(
  desdeActual: GruposDesde,
  nuevos: readonly string[],
  ahora: T,
): { grupos: string[]; gruposDesde: Record<string, unknown> } {
  const grupos = [...new Set(nuevos)]
  const gruposDesde: Record<string, unknown> = {}
  for (const g of grupos)
    gruposDesde[g] = g in desdeActual ? desdeActual[g] : ahora
  return { grupos, gruposDesde }
}

/** Por qué no se le pueden poner estos grupos a una persona (o null). */
export function errorGruposDePersona(grupos: readonly string[]) {
  if (new Set(grupos).size > MAX_GRUPOS_POR_PERSONA)
    return `Una persona puede estar como mucho en ${MAX_GRUPOS_POR_PERSONA} grupos.`
  return null
}

/** «1 persona» / «N personas». */
export const textoPersonas = (n: number) =>
  n === 1 ? '1 persona' : `${n} personas`

/** Los grupos de una persona que aún existen (sin los ya eliminados). */
export const gruposVigentes = (
  ids: readonly string[],
  existentes: ReadonlySet<string>,
) => ids.filter((g) => existentes.has(g))

/**
 * Los grupos de una persona al meterla en otro: los que tiene y aún
 * existen, más el nuevo (sin repetir).
 */
export const anadirAGrupo = (
  actuales: readonly string[],
  grupoId: string,
  existentes: ReadonlySet<string>,
) => [...new Set([...gruposVigentes(actuales, existentes), grupoId])]
