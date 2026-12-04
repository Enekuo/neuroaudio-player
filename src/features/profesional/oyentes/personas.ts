import type { AudioProfesional, EnvioAudio } from '../../audiosProfesional/modelo'
import type { Grupo } from '../../grupos/modelo'
import type { Invitado } from '../../invitaciones/modelo'
import {
  nombreLista,
  type ListaProfesional,
} from '../../listasProfesional/modelo'
import {
  etiquetaOyente,
  type OyenteDelProfesional,
} from '../../perfilProfesional/modelo'
import type {
  AccesoPrograma,
  ProgramaProfesional,
} from '../../programasProfesional/modelo'

/**
 * Página «Oyentes» sin Firebase: quién está en la lista del profesional y
 * qué puede ver cada persona. Se prueba sola (personas.test.ts).
 */

/**
 * - 'activo': ha entrado con su Gmail y su vínculo está activo.
 * - 'pendiente': su Gmail está en la lista, pero aún no ha entrado.
 * - 'pausado': ha entrado y su profesional la ha pausado.
 */
export type EstadoPersona = 'activo' | 'pendiente' | 'pausado'

export const TEXTO_ESTADO: Record<EstadoPersona, string> = {
  activo: 'Ha entrado',
  pendiente: 'Aún no ha entrado',
  pausado: 'En pausa',
}

/** Una fila de la pestaña «Oyentes». */
export type Persona = {
  /** Su correo (si está en la lista) o su uid (vínculo sin entrada). */
  clave: string
  /** Su entrada de la lista (null en un vínculo antiguo sin entrada). */
  invitado: Invitado | null
  /** Su vínculo, si ya ha entrado (activo o en pausa). */
  oyente: OyenteDelProfesional | null
  estado: EstadoPersona
  /** Nombre de su cuenta, o su correo si aún no ha entrado. */
  nombre: string
  correo: string
  grupos: string[]
  /** Cuándo entró (vínculo) o, si no ha entrado, cuándo la añadiste. */
  fecha: Date | null
}

/**
 * Las personas de la lista: cada Gmail con su vínculo si ya ha entrado, y
 * los vínculos antiguos (activos o en pausa) que no tienen entrada. Los
 * inactivos (quitados de la lista) no salen aquí. Por nombre.
 */
export function personasDeLaLista(
  invitados: readonly Invitado[],
  oyentes: readonly OyenteDelProfesional[],
): Persona[] {
  const vigentes = oyentes.filter((o) => o.estado !== 'inactivo')
  const porUid = new Map(vigentes.map((o) => [o.oyenteUid, o]))
  const usados = new Set<string>()
  const personas: Persona[] = invitados.map((i) => {
    const oyente = i.oyenteUid ? (porUid.get(i.oyenteUid) ?? null) : null
    if (oyente) usados.add(oyente.oyenteUid)
    return {
      clave: i.correo,
      invitado: i,
      oyente,
      estado: oyente
        ? oyente.estado === 'pausado'
          ? 'pausado'
          : 'activo'
        : 'pendiente',
      nombre: oyente ? etiquetaOyente(oyente) : i.correo,
      correo: i.correo,
      grupos: i.grupos,
      fecha: oyente ? oyente.creadoEn : i.creadoEn,
    }
  })
  for (const o of vigentes) {
    if (usados.has(o.oyenteUid)) continue
    personas.push({
      clave: o.oyenteUid,
      invitado: null,
      oyente: o,
      estado: o.estado === 'pausado' ? 'pausado' : 'activo',
      nombre: etiquetaOyente(o),
      correo: o.email,
      grupos: o.grupos,
      fecha: o.creadoEn,
    })
  }
  return personas.sort((a, b) =>
    a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }),
  )
}

/**
 * Ruta de su ficha, dentro de /profesional/oyentes: su uid si ya ha
 * entrado; si no, su correo (un uid nunca lleva «@»).
 */
export const rutaFicha = (p: Pick<Persona, 'oyente' | 'correo'>) =>
  encodeURIComponent(p.oyente ? p.oyente.oyenteUid : p.correo)

/** La persona de una ficha (por uid o por correo), o null. */
export function personaDeLaFicha(personas: readonly Persona[], id: string) {
  return (
    personas.find((p) =>
      id.includes('@') ? p.correo === id : p.oyente?.oyenteUid === id,
    ) ?? null
  )
}

export type FiltroPersonas = 'todos' | EstadoPersona

const normalizar = (texto: string) =>
  texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Buscador (nombre o correo), estado y, opcional, un grupo. */
export function filtrarPersonas(
  personas: readonly Persona[],
  { busqueda, estado, grupo }: { busqueda: string; estado: FiltroPersonas; grupo?: string | null },
) {
  const q = normalizar(busqueda.trim())
  return personas.filter(
    (p) =>
      (estado === 'todos' || p.estado === estado) &&
      (!grupo || p.grupos.includes(grupo)) &&
      (!q || normalizar(p.nombre).includes(q) || normalizar(p.correo).includes(q)),
  )
}

/** Cuántas personas hay en cada grupo. */
export function personasPorGrupo(personas: readonly Persona[]) {
  const cuenta = new Map<string, number>()
  for (const p of personas)
    for (const g of p.grupos) cuenta.set(g, (cuenta.get(g) ?? 0) + 1)
  return cuenta
}

// ---------- «Qué puede ver» ----------

/** Una lista o un programa, para enseñarlo por su nombre. */
export type Contenido = {
  id: string
  tipo: 'lista' | 'programa'
  titulo: string
  publicado: boolean
}

const deLista = (l: ListaProfesional): Contenido => ({
  id: l.id,
  tipo: 'lista',
  titulo: nombreLista(l),
  publicado: l.estado === 'publicado',
})

const dePrograma = (p: ProgramaProfesional): Contenido => ({
  id: p.id,
  tipo: 'programa',
  titulo: p.titulo,
  publicado: p.estado === 'publicado',
})

/** Las listas y programas de un grupo (publicados o no). */
export function contenidoDelGrupo(
  grupoId: string,
  listas: readonly ListaProfesional[],
  programas: readonly ProgramaProfesional[],
): Contenido[] {
  return [
    ...listas
      .filter((l) => l.para === 'algunos' && l.grupos.includes(grupoId))
      .map(deLista),
    ...programas.filter((p) => p.grupos.includes(grupoId)).map(dePrograma),
  ]
}

export type QuePuedeVer = {
  /** Lo que ven todos sus oyentes. */
  paraTodos: { audios: number; contenido: Contenido[] }
  /** Lo de sus grupos, grupo a grupo. */
  porGrupos: { grupo: Grupo; contenido: Contenido[] }[]
  /** Lo que es solo suyo. */
  soloSuyo: {
    /** Audios de Biblioteca que le has enviado. */
    envios: number
    /** Audios «Para una persona» hechos para ella (publicados). */
    personales: number
    contenido: Contenido[]
  }
}

/**
 * Qué puede ver una persona (o qué verá cuando entre, si aún no ha
 * entrado): solo lo publicado. Mientras esté en pausa no ve nada, pero la
 * ficha enseña lo que tiene asignado.
 */
export function quePuedeVer(datos: {
  oyenteUid: string | null
  grupos: readonly string[]
  todosLosGrupos: readonly Grupo[]
  generales: readonly AudioProfesional[]
  personales: readonly AudioProfesional[]
  envios: readonly EnvioAudio[]
  listas: readonly ListaProfesional[]
  programas: readonly ProgramaProfesional[]
  accesosPrograma: readonly AccesoPrograma[]
  accesosLista: readonly { listaId: string; oyenteUid: string }[]
}): QuePuedeVer {
  const listas = datos.listas.filter((l) => l.estado === 'publicado')
  const programas = datos.programas.filter((p) => p.estado === 'publicado')
  const uid = datos.oyenteUid

  const porGrupos = datos.todosLosGrupos
    .filter((g) => datos.grupos.includes(g.id))
    .map((grupo) => ({
      grupo,
      contenido: contenidoDelGrupo(grupo.id, listas, programas),
    }))

  const listasSuyas = new Set(
    uid ? datos.accesosLista.filter((a) => a.oyenteUid === uid).map((a) => a.listaId) : [],
  )
  const programasSuyos = new Set(
    uid
      ? datos.accesosPrograma.filter((a) => a.oyenteUid === uid).map((a) => a.programaId)
      : [],
  )

  return {
    paraTodos: {
      audios: datos.generales.filter((a) => a.estado === 'publicado').length,
      contenido: [
        ...listas.filter((l) => l.para === 'todos').map(deLista),
        ...programas.filter((p) => p.para === 'todos').map(dePrograma),
      ],
    },
    porGrupos,
    soloSuyo: {
      envios: uid ? datos.envios.filter((e) => e.oyenteUid === uid).length : 0,
      personales: uid
        ? datos.personales.filter(
            (a) => a.destinatarioUid === uid && a.estado === 'publicado',
          ).length
        : 0,
      contenido: [
        ...listas
          .filter((l) => l.para === 'algunos' && listasSuyas.has(l.id))
          .map(deLista),
        ...programas
          .filter((p) => p.para !== 'todos' && programasSuyos.has(p.id))
          .map(dePrograma),
      ],
    },
  }
}
