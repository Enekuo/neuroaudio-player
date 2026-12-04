import { describe, expect, it } from 'vitest'
import type { AudioProfesional } from '../../audiosProfesional/modelo'
import type { ListaProfesional } from '../../listasProfesional/modelo'
import {
  bibliotecaDesdeGeneral,
  generalDesdeAntiguo,
  generalesAntiguos,
  idBibliotecaDe,
  listasConOriginales,
} from './modelo'

const audio = (id: string, extra: Partial<AudioProfesional> = {}) =>
  ({
    id,
    titulo: id,
    descripcion: '',
    tipo: 'general',
    estado: 'publicado',
    deMisAudios: null,
    duracionSegundos: 60,
    tamanoBytes: 1000,
    contieneSalud: false,
    orden: 3,
    portada: 'defecto',
    portadaImagen: null,
    ...extra,
  }) as AudioProfesional

describe('migración: audios generales antiguos', () => {
  it('son los generales sin original en la Biblioteca', () => {
    const generales = [audio('g1'), audio('b1__general', { deMisAudios: 'b1' })]
    expect(generalesAntiguos(generales).map((a) => a.id)).toEqual(['g1'])
  })

  it('su original en la Biblioteca (id fijo, «En Audios», publicado si lo estaba) y su general nuevo (mismo estado y orden)', () => {
    const g = audio('g1', { estado: 'borrador', portada: 'propia', portadaImagen: 'img' })
    const original = bibliotecaDesdeGeneral(g, 'pro')
    expect(original.id).toBe(idBibliotecaDe('g1'))
    expect(original.datos).toMatchObject({
      tipo: 'biblioteca',
      archivo: 'bibliotecaPro/pro/g1__biblioteca/archivo',
      enAudios: true,
      publicoEnAudios: false,
      tamanoBytes: 1000,
      portadaImagen: 'img',
    })
    const nuevo = generalDesdeAntiguo(g, 'pro')
    expect(nuevo.id).toBe('g1__biblioteca__general')
    expect(nuevo.datos).toMatchObject({
      tipo: 'general',
      deMisAudios: 'g1__biblioteca',
      archivo: original.datos.archivo,
      estado: 'borrador',
      orden: 3,
    })
  })
})

describe('migración: listas con audios generales', () => {
  const lista = (id: string, audios: string[]) => ({ id, audios }) as ListaProfesional

  it('cada general por su original de la Biblioteca; los que no tienen, se quedan; sin repetir', () => {
    const biblioteca = [audio('b1', { tipo: 'biblioteca' }), audio('g1__biblioteca', { tipo: 'biblioteca' })]
    const r = listasConOriginales(
      [
        lista('l1', ['b1__general', 'suelto', 'g1', 'b1']),
        lista('l2', ['b1']),
        lista('l3', ['hecho__general']),
      ],
      [...biblioteca, audio('hecho', { tipo: 'biblioteca', hechoPara: 'ana' })],
    )
    expect(r.map((c) => [c.lista.id, c.audios])).toEqual([['l1', ['b1', 'suelto', 'g1__biblioteca']]])
  })
})
