import { describe, expect, it } from 'vitest'
import type { AudioProfesional } from '../../audiosProfesional/modelo'
import type { Grupo } from '../../grupos/modelo'
import type { Invitado } from '../../invitaciones/modelo'
import type { ListaProfesional } from '../../listasProfesional/modelo'
import type { OyenteDelProfesional } from '../../perfilProfesional/modelo'
import type { ProgramaProfesional } from '../../programasProfesional/modelo'
import {
  contenidoDelGrupo,
  filtrarPersonas,
  personaDeLaFicha,
  personasDeLaLista,
  personasPorGrupo,
  quePuedeVer,
  rutaFicha,
} from './personas'

const invitado = (correo: string, oyenteUid: string | null, grupos: string[] = []): Invitado => ({
  profesionalUid: 'lucia',
  correo,
  oyenteUid,
  creadoEn: new Date('2026-01-01'),
  grupos,
  gruposDesde: {},
})

const oyente = (
  oyenteUid: string,
  nombre: string,
  estado: OyenteDelProfesional['estado'] = 'activo',
  grupos: string[] = [],
): OyenteDelProfesional => ({
  oyenteUid,
  nombre,
  estado,
  email: `${oyenteUid}@gmail.com`,
  creadoEn: new Date('2026-02-01'),
  estadoCambiadoEn: null,
  audiosBiblioteca: [],
  listas: [],
  grupos,
})

describe('las personas de la lista', () => {
  const personas = personasDeLaLista(
    [
      invitado('ana@gmail.com', 'ana', ['g1']),
      invitado('luis@gmail.com', null, ['g1', 'g2']),
      invitado('vera@gmail.com', 'vera'),
    ],
    [
      oyente('ana', 'Ana Gil', 'activo', ['g1']),
      oyente('vera', 'Vera', 'pausado'),
      // Quitada de la lista: no sale.
      oyente('rosa', 'Rosa', 'inactivo'),
      // Un vínculo antiguo, sin entrada en la lista: sí sale.
      oyente('mario', 'Mario'),
    ],
  )

  it('cada Gmail con su estado, sus grupos y su fecha; por nombre', () => {
    expect(personas.map((p) => [p.nombre, p.estado, p.grupos])).toEqual([
      ['Ana Gil', 'activo', ['g1']],
      ['luis@gmail.com', 'pendiente', ['g1', 'g2']],
      ['Mario', 'activo', []],
      ['Vera', 'pausado', []],
    ])
    expect(personas[0].fecha).toEqual(new Date('2026-02-01'))
    expect(personas[1].fecha).toEqual(new Date('2026-01-01'))
    expect(personas.find((p) => p.nombre === 'Mario')?.invitado).toBeNull()
  })

  it('ficha: por uid si ya ha entrado; por correo si no', () => {
    expect(rutaFicha(personas[0])).toBe('ana')
    expect(rutaFicha(personas[1])).toBe('luis%40gmail.com')
    expect(personaDeLaFicha(personas, 'luis@gmail.com')?.nombre).toBe('luis@gmail.com')
    expect(personaDeLaFicha(personas, 'ana')?.nombre).toBe('Ana Gil')
    expect(personaDeLaFicha(personas, 'rosa')).toBeNull()
  })

  it('buscador, estado y grupo', () => {
    const nombres = (f: Parameters<typeof filtrarPersonas>[1]) =>
      filtrarPersonas(personas, f).map((p) => p.nombre)
    expect(nombres({ busqueda: 'gil', estado: 'todos' })).toEqual(['Ana Gil'])
    expect(nombres({ busqueda: '', estado: 'pendiente' })).toEqual(['luis@gmail.com'])
    expect(nombres({ busqueda: '', estado: 'pausado' })).toEqual(['Vera'])
    expect(nombres({ busqueda: '', estado: 'todos', grupo: 'g2' })).toEqual(['luis@gmail.com'])
  })

  it('cuántas personas hay en cada grupo', () => {
    expect(Object.fromEntries(personasPorGrupo(personas))).toEqual({ g1: 2, g2: 1 })
  })
})

describe('qué puede ver', () => {
  const grupo = (id: string): Grupo => ({
    id, profesionalUid: 'lucia', nombre: id, descripcion: '', color: 'azul', creadoEn: null, actualizadoEn: null,
  })
  const lista = (id: string, para: ListaProfesional['para'], grupos: string[] = [], estado: ListaProfesional['estado'] = 'publicado'): ListaProfesional => ({
    id, profesionalUid: 'lucia', tipo: 'lista', titulo: id, descripcion: '', estado,
    plantillaId: null, imagen: null, audios: [], para, grupos, creadoEn: null, actualizadoEn: null,
  })
  const programa = (id: string, para: ProgramaProfesional['para'], grupos: string[] = []): ProgramaProfesional => ({
    id, profesionalUid: 'lucia', titulo: id, descripcion: '', estado: 'publicado', apertura: 'libre',
    ritmo: 'diario', ritmoDias: null, para, pasos: ['a'], grupos, publicadoEn: null, creadoEn: null, actualizadoEn: null,
  })
  const audio = (id: string, tipo: 'general' | 'personal', estado: 'publicado' | 'borrador', destinatarioUid: string | null = null) =>
    ({ id, tipo, estado, destinatarioUid }) as AudioProfesional

  const datos = {
    grupos: ['g1'],
    todosLosGrupos: [grupo('g1'), grupo('g2')],
    generales: [audio('a1', 'general', 'publicado'), audio('a2', 'general', 'borrador')],
    personales: [audio('p1', 'personal', 'publicado', 'ana'), audio('p2', 'personal', 'publicado', 'luis')],
    envios: [{ id: 'e', profesionalUid: 'lucia', audioId: 'b1', oyenteUid: 'ana', creadoEn: null }],
    listas: [
      lista('todas', 'todos'),
      lista('del-g1', 'algunos', ['g1']),
      lista('del-g2', 'algunos', ['g2']),
      lista('borrador-g1', 'algunos', ['g1'], 'borrador'),
      lista('solo-ana', 'algunos'),
      lista('sin-asignar', null),
    ],
    programas: [programa('prog-todos', 'todos'), programa('prog-g1', 'algunos' as never, ['g1']), programa('prog-ana', 'algunos')],
    accesosPrograma: [{ id: 'x', profesionalUid: 'lucia', programaId: 'prog-ana', oyenteUid: 'ana', creadoEn: null }],
    accesosLista: [{ listaId: 'solo-ana', oyenteUid: 'ana' }],
  }

  it('en tres partes: para todos, por sus grupos y solo suyo (solo lo publicado)', () => {
    const ver = quePuedeVer({ ...datos, oyenteUid: 'ana' })
    expect(ver.paraTodos.audios).toBe(1)
    expect(ver.paraTodos.contenido.map((c) => c.id)).toEqual(['todas', 'prog-todos'])
    expect(ver.porGrupos.map((g) => [g.grupo.id, g.contenido.map((c) => c.id)])).toEqual([
      ['g1', ['del-g1', 'prog-g1']],
    ])
    expect(ver.soloSuyo).toEqual({
      envios: 1,
      personales: 1,
      contenido: [
        { id: 'solo-ana', tipo: 'lista', titulo: 'solo-ana', publicado: true },
        { id: 'prog-ana', tipo: 'programa', titulo: 'prog-ana', publicado: true },
      ],
    })
  })

  it('quien aún no ha entrado: lo de todos y lo de sus grupos; nada suyo todavía', () => {
    const ver = quePuedeVer({ ...datos, oyenteUid: null })
    expect(ver.porGrupos[0].contenido.map((c) => c.id)).toEqual(['del-g1', 'prog-g1'])
    expect(ver.soloSuyo).toEqual({ envios: 0, personales: 0, contenido: [] })
  })

  it('el contenido de un grupo (también los borradores, para el panel)', () => {
    expect(contenidoDelGrupo('g1', datos.listas, datos.programas).map((c) => [c.id, c.publicado])).toEqual([
      ['del-g1', true],
      ['borrador-g1', false],
      ['prog-g1', true],
    ])
  })
})
