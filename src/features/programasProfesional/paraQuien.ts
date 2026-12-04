import type { Grupo } from '../grupos/modelo'
import type { ListaProfesional } from '../listasProfesional/modelo'
import type { OyenteDelProfesional } from '../perfilProfesional/modelo'
import type { AccesoLista } from './accesos'
import type { AccesoPrograma, ProgramaProfesional } from './modelo'
import { AHORA, type Operacion } from './planEscritura'

/**
 * «¿Para quién es?» de una lista o un programa, igual para los dos: «Todos
 * mis oyentes» o «Solo algunos» (sus grupos y personas sueltas). Solo
 * algunos sin nadie es «Sin asignar»: solo lo ve el profesional.
 * Asignar desde un grupo y desde la lista es el mismo dato (`grupos`).
 * Sin Firebase: se prueba solo (paraQuien.test.ts).
 */
export type ParaQuien = {
  todos: boolean
  grupos: string[]
  personas: string[]
}

export type TipoPara = 'todos' | 'algunos' | 'sinAsignar'

export const FILTROS_PARA: { valor: 'todas' | TipoPara; texto: string }[] = [
  { valor: 'todas', texto: 'Para cualquiera' },
  { valor: 'todos', texto: 'Para todos' },
  { valor: 'algunos', texto: 'Para grupos o personas' },
  { valor: 'sinAsignar', texto: 'Sin asignar' },
]

export function paraQuienDeLista(
  lista: Pick<ListaProfesional, 'id' | 'para' | 'grupos'>,
  accesos: readonly AccesoLista[],
): ParaQuien {
  return {
    todos: lista.para === 'todos',
    grupos: lista.para === 'todos' ? [] : lista.grupos,
    personas:
      lista.para === 'todos'
        ? []
        : accesos.filter((a) => a.listaId === lista.id).map((a) => a.oyenteUid),
  }
}

export function paraQuienDePrograma(
  programa: Pick<ProgramaProfesional, 'id' | 'para' | 'grupos'>,
  accesos: readonly AccesoPrograma[],
): ParaQuien {
  return {
    todos: programa.para === 'todos',
    grupos: programa.para === 'todos' ? [] : programa.grupos,
    personas:
      programa.para === 'todos'
        ? []
        : accesos
            .filter((a) => a.programaId === programa.id)
            .map((a) => a.oyenteUid),
  }
}

/** Solo cuentan los grupos que existen (uno eliminado no da nada). */
export function tipoPara(
  p: ParaQuien,
  existentes: ReadonlySet<string>,
): TipoPara {
  if (p.todos) return 'todos'
  return p.grupos.some((g) => existentes.has(g)) || p.personas.length > 0
    ? 'algunos'
    : 'sinAsignar'
}

const personasTexto = (n: number) => (n === 1 ? '1 persona' : `${n} personas`)

/**
 * La etiqueta: «Para todos», «Sin asignar» o sus grupos y personas
 * («Insomnio, Ansiedad · 2 personas»).
 */
export function textoParaQuien(p: ParaQuien, grupos: readonly Grupo[]) {
  const existentes = new Set(grupos.map((g) => g.id))
  const tipo = tipoPara(p, existentes)
  if (tipo === 'todos') return 'Para todos'
  if (tipo === 'sinAsignar') return 'Sin asignar'
  const nombres = grupos.filter((g) => p.grupos.includes(g.id)).map((g) => g.nombre)
  return [nombres.join(', '), p.personas.length > 0 ? personasTexto(p.personas.length) : '']
    .filter(Boolean)
    .join(' · ')
}

/**
 * Cuántas personas lo verán ahora (con vínculo activo): todas, o las de sus
 * grupos y las sueltas, sin contar dos veces.
 */
export function cuantasLoVeran(
  p: ParaQuien,
  oyentes: readonly Pick<OyenteDelProfesional, 'oyenteUid' | 'estado' | 'grupos'>[],
) {
  const activos = oyentes.filter((o) => o.estado === 'activo')
  if (p.todos) return activos.length
  return activos.filter(
    (o) => p.personas.includes(o.oyenteUid) || o.grupos.some((g) => p.grupos.includes(g)),
  ).length
}

// ---------- Escrituras ----------

const sinRepetir = (l: readonly string[]) => [...new Set(l)]

/** Personas que entran y salen. */
function diferencia(antes: readonly string[], despues: readonly string[]) {
  return {
    entran: despues.filter((u) => !antes.includes(u)),
    salen: antes.filter((u) => !despues.includes(u)),
  }
}

/**
 * Los cambios de «para quién» de una lista: sus campos (`para`, `grupos`),
 * los accesos de personas que se borran (quitan) y los que se crean (dan),
 * y cómo quedan los accesos de listas.
 */
export function cambioParaLista(
  profesionalUid: string,
  listaId: string,
  antes: ParaQuien,
  nuevo: ParaQuien,
  accesos: readonly AccesoLista[],
) {
  const personas = nuevo.todos ? [] : sinRepetir(nuevo.personas)
  const { entran, salen } = diferencia(antes.todos ? [] : antes.personas, personas)
  const ruta = (u: string) => `accesosLista/${listaId}__${u}`
  return {
    campos: {
      para: nuevo.todos ? ('todos' as const) : ('algunos' as const),
      grupos: nuevo.todos ? [] : sinRepetir(nuevo.grupos),
    },
    quitan: salen.map((u): Operacion => ({ tipo: 'delete', ruta: ruta(u) })),
    dan: entran.map(
      (u): Operacion => ({
        tipo: 'set',
        ruta: ruta(u),
        datos: { profesionalUid, listaId, oyenteUid: u, creadoEn: AHORA },
      }),
    ),
    accesos: [
      ...accesos.filter((a) => a.listaId !== listaId),
      ...personas.map((oyenteUid) => ({ listaId, oyenteUid })),
    ],
  }
}

/**
 * Igual para un programa. Además, `gruposDesde`: desde cuándo es para cada
 * grupo (el día 1 de sus personas en uno por calendario); los que ya tenía
 * conservan su fecha.
 */
export function cambioParaPrograma(
  profesionalUid: string,
  programa: Pick<ProgramaProfesional, 'id'> & { gruposDesde?: Record<string, unknown> },
  antes: ParaQuien,
  nuevo: ParaQuien,
  accesos: readonly AccesoPrograma[],
) {
  const programaId = programa.id
  const personas = nuevo.todos ? [] : sinRepetir(nuevo.personas)
  const grupos = nuevo.todos ? [] : sinRepetir(nuevo.grupos)
  const { entran, salen } = diferencia(antes.todos ? [] : antes.personas, personas)
  const ruta = (u: string) => `accesosPrograma/${programaId}__${u}`
  const desdeAntes = programa.gruposDesde ?? {}
  const gruposDesde: Record<string, unknown> = {}
  for (const g of grupos) gruposDesde[g] = g in desdeAntes ? desdeAntes[g] : AHORA
  return {
    campos: {
      para: nuevo.todos ? ('todos' as const) : ('algunos' as const),
      grupos,
      gruposDesde,
    },
    quitan: salen.map((u): Operacion => ({ tipo: 'delete', ruta: ruta(u) })),
    dan: entran.map(
      (u): Operacion => ({
        tipo: 'set',
        ruta: ruta(u),
        datos: { profesionalUid, programaId, oyenteUid: u, creadoEn: AHORA },
      }),
    ),
    accesos: [
      ...accesos.filter((a) => a.programaId !== programaId),
      ...accesos.filter((a) => a.programaId === programaId && personas.includes(a.oyenteUid)),
      ...entran.map((oyenteUid) => ({
        id: `${programaId}__${oyenteUid}`,
        profesionalUid,
        programaId,
        oyenteUid,
        creadoEn: null,
      })),
    ],
  }
}
