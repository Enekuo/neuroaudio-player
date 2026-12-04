import { describe, expect, it } from 'vitest'
import type { CambiosDeAccesos } from './accesos'
import { AHORA, POR_ESCRITURA, planEscritura, type Actual, type Operacion } from './planEscritura'

const actualVacio: Actual = { audios: new Map(), vinculos: new Map() }
const lista: Operacion = { tipo: 'update', ruta: 'listasProfesional/l1', datos: { para: 'algunos' } }

describe('planEscritura: nunca deja a nadie con un acceso que no le toca', () => {
  it('si cabe, todo en una sola escritura (con lo final)', () => {
    const cambios: CambiosDeAccesos = {
      audios: [{ audioId: 'b1', publicoEnAudios: false, enProgramaPublico: false, grupos: ['g2'] }],
      vinculos: [{ oyenteUid: 'ana', audiosBiblioteca: ['b1'], listas: ['l1'] }],
    }
    const crear: Operacion = { tipo: 'set', ruta: 'accesosLista/l1__ana', datos: {} }
    const tandas = planEscritura({
      profesionalUid: 'pro',
      principal: [lista],
      dan: [crear],
      cambios,
      actual: actualVacio,
    })
    expect(tandas).toEqual([
      [
        lista,
        crear,
        {
          tipo: 'update',
          ruta: 'audiosProfesional/b1',
          datos: { publicoEnAudios: false, enProgramaPublico: false, grupos: ['g2'], actualizadoEn: AHORA },
        },
        { tipo: 'update', ruta: 'vinculos/pro_ana', datos: { audiosBiblioteca: ['b1'], listas: ['l1'] } },
      ],
    ])
  })

  it('sin nada que escribir, ninguna tanda', () => {
    expect(
      planEscritura({ profesionalUid: 'pro', principal: [], cambios: { audios: [], vinculos: [] }, actual: actualVacio }),
    ).toEqual([])
  })

  it('si no cabe: primero lo que quita, después el cambio y al final lo que da', () => {
    // Un audio pasa de g1 a g2 (pierde y gana) y otros muchos solo ganan.
    const muchos = Array.from({ length: POR_ESCRITURA }, (_, i) => ({
      audioId: `a${i}`,
      publicoEnAudios: false,
      enProgramaPublico: true,
      grupos: [],
    }))
    const cambios: CambiosDeAccesos = {
      audios: [{ audioId: 'b1', publicoEnAudios: false, enProgramaPublico: false, grupos: ['g2'] }, ...muchos],
      vinculos: [{ oyenteUid: 'ana', audiosBiblioteca: ['b2'], listas: [] }],
    }
    const actual: Actual = {
      audios: new Map<string, { publicoEnAudios: boolean; enProgramaPublico: boolean; grupos: string[] }>([
        ['b1', { publicoEnAudios: false, enProgramaPublico: false, grupos: ['g1'] }],
        ...muchos.map(
          (m): [string, { publicoEnAudios: boolean; enProgramaPublico: boolean; grupos: string[] }] => [
            m.audioId,
            { publicoEnAudios: false, enProgramaPublico: false, grupos: [] },
          ],
        ),
      ]),
      vinculos: new Map([['ana', { audiosBiblioteca: ['b1'], listas: [] }]]),
    }
    const borrar: Operacion = { tipo: 'delete', ruta: 'accesosLista/l1__luis' }
    const tandas = planEscritura({
      profesionalUid: 'pro',
      principal: [lista],
      quitan: [borrar],
      cambios,
      actual,
    })
    const todas = tandas.flat()
    const posicion = (pred: (o: Operacion) => boolean) => todas.findIndex(pred)
    const quitaB1 = posicion((o) => o.ruta === 'audiosProfesional/b1' && o.tipo === 'update' && (o.datos.grupos as string[]).length === 0)
    const daB1 = posicion((o) => o.ruta === 'audiosProfesional/b1' && o.tipo === 'update' && (o.datos.grupos as string[])[0] === 'g2')
    const quitaAna = posicion((o) => o.ruta === 'vinculos/pro_ana' && o.tipo === 'update' && (o.datos.audiosBiblioteca as string[]).length === 0)
    const daAna = posicion((o) => o.ruta === 'vinculos/pro_ana' && o.tipo === 'update' && (o.datos.audiosBiblioteca as string[])[0] === 'b2')
    const cambio = posicion((o) => o === lista)
    expect(posicion((o) => o === borrar)).toBeLessThan(cambio)
    expect(quitaB1).toBeLessThan(cambio)
    expect(quitaAna).toBeLessThan(cambio)
    expect(daB1).toBeGreaterThan(cambio)
    expect(daAna).toBeGreaterThan(cambio)
    // El cambio, en su propia tanda; ninguna pasa del máximo.
    expect(tandas.some((t) => t.length === 1 && t[0] === lista)).toBe(true)
    expect(tandas.every((t) => t.length <= POR_ESCRITURA)).toBe(true)
    // Los que solo ganan no se escriben antes del cambio.
    expect(posicion((o) => o.ruta === 'audiosProfesional/a0')).toBeGreaterThan(cambio)
  })
})
