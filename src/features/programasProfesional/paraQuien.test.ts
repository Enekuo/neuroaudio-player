import { describe, expect, it } from 'vitest'
import type { Grupo } from '../grupos/modelo'
import type { ListaProfesional } from '../listasProfesional/modelo'
import type { OyenteDelProfesional } from '../perfilProfesional/modelo'
import {
  cambioParaLista,
  cambioParaPrograma,
  cuantasLoVeran,
  paraQuienDeLista,
  paraQuienDePrograma,
  textoParaQuien,
  tipoPara,
} from './paraQuien'
import { AHORA } from './planEscritura'

const grupo = (id: string, nombre: string) => ({ id, nombre, color: 'azul' }) as Grupo
const GRUPOS = [grupo('g1', 'Insomnio'), grupo('g2', 'Ansiedad')]

describe('«para quién» de listas y programas', () => {
  it('de una lista: todos, sus grupos y sus personas sueltas', () => {
    const l = { id: 'l1', para: 'algunos', grupos: ['g1'] } as ListaProfesional
    expect(paraQuienDeLista(l, [{ listaId: 'l1', oyenteUid: 'ana' }, { listaId: 'l2', oyenteUid: 'luis' }])).toEqual({
      todos: false,
      grupos: ['g1'],
      personas: ['ana'],
    })
    expect(paraQuienDeLista({ id: 'l1', para: 'todos', grupos: ['g1'] }, [])).toEqual({ todos: true, grupos: [], personas: [] })
  })

  it('de un programa de antes «para personas» (se lee como algunos)', () => {
    expect(
      paraQuienDePrograma({ id: 'p1', para: 'algunos', grupos: [] }, [
        { id: 'p1__ana', profesionalUid: 'pro', programaId: 'p1', oyenteUid: 'ana', creadoEn: null },
      ]),
    ).toEqual({ todos: false, grupos: [], personas: ['ana'] })
  })

  it('la etiqueta: «Para todos», sus grupos y personas, o «Sin asignar» (un grupo eliminado no cuenta)', () => {
    expect(textoParaQuien({ todos: true, grupos: [], personas: [] }, GRUPOS)).toBe('Para todos')
    expect(textoParaQuien({ todos: false, grupos: ['g1', 'g2'], personas: ['a', 'b'] }, GRUPOS)).toBe(
      'Insomnio, Ansiedad · 2 personas',
    )
    expect(textoParaQuien({ todos: false, grupos: [], personas: ['a'] }, GRUPOS)).toBe('1 persona')
    expect(textoParaQuien({ todos: false, grupos: ['eliminado'], personas: [] }, GRUPOS)).toBe('Sin asignar')
    expect(tipoPara({ todos: false, grupos: [], personas: [] }, new Set())).toBe('sinAsignar')
  })

  it('cuántas lo verán: solo con vínculo activo, sin contar dos veces', () => {
    const o = (oyenteUid: string, estado: OyenteDelProfesional['estado'], grupos: string[]) => ({ oyenteUid, estado, grupos })
    const oyentes = [o('ana', 'activo', ['g1']), o('luis', 'activo', []), o('vera', 'pausado', ['g1']), o('rosa', 'inactivo', ['g1'])]
    expect(cuantasLoVeran({ todos: true, grupos: [], personas: [] }, oyentes)).toBe(2)
    expect(cuantasLoVeran({ todos: false, grupos: ['g1'], personas: ['ana', 'luis'] }, oyentes)).toBe(2)
    expect(cuantasLoVeran({ todos: false, grupos: [], personas: [] }, oyentes)).toBe(0)
  })
})

describe('escrituras de «para quién»', () => {
  it('lista: entran y salen personas (sus accesos se crean y se borran) y queda «algunos»', () => {
    const c = cambioParaLista(
      'pro',
      'l1',
      { todos: false, grupos: ['g1'], personas: ['ana', 'luis'] },
      { todos: false, grupos: ['g2', 'g2'], personas: ['luis', 'vera'] },
      [{ listaId: 'l1', oyenteUid: 'ana' }, { listaId: 'l1', oyenteUid: 'luis' }, { listaId: 'l9', oyenteUid: 'ana' }],
    )
    expect(c.campos).toEqual({ para: 'algunos', grupos: ['g2'] })
    expect(c.quitan).toEqual([{ tipo: 'delete', ruta: 'accesosLista/l1__ana' }])
    expect(c.dan).toEqual([
      { tipo: 'set', ruta: 'accesosLista/l1__vera', datos: { profesionalUid: 'pro', listaId: 'l1', oyenteUid: 'vera', creadoEn: AHORA } },
    ])
    expect(c.accesos).toEqual([
      { listaId: 'l9', oyenteUid: 'ana' },
      { listaId: 'l1', oyenteUid: 'luis' },
      { listaId: 'l1', oyenteUid: 'vera' },
    ])
  })

  it('pasar a «para todos» quita sus grupos y sus personas', () => {
    const c = cambioParaLista('pro', 'l1', { todos: false, grupos: ['g1'], personas: ['ana'] }, { todos: true, grupos: ['g1'], personas: ['ana'] }, [
      { listaId: 'l1', oyenteUid: 'ana' },
    ])
    expect(c.campos).toEqual({ para: 'todos', grupos: [] })
    expect(c.quitan).toHaveLength(1)
    expect(c.accesos).toEqual([])
  })

  it('programa: los grupos que ya tenía conservan su fecha; los nuevos, la de ahora', () => {
    const c = cambioParaPrograma(
      'pro',
      { id: 'p1', gruposDesde: { g1: 'ANTES', g9: 'ANTES' } },
      { todos: false, grupos: ['g1'], personas: [] },
      { todos: false, grupos: ['g1', 'g2'], personas: ['ana'] },
      [],
    )
    expect(c.campos).toEqual({ para: 'algunos', grupos: ['g1', 'g2'], gruposDesde: { g1: 'ANTES', g2: AHORA } })
    expect(c.dan[0]).toEqual({
      tipo: 'set',
      ruta: 'accesosPrograma/p1__ana',
      datos: { profesionalUid: 'pro', programaId: 'p1', oyenteUid: 'ana', creadoEn: AHORA },
    })
  })
})
