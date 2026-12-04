import { describe, expect, it, vi } from 'vitest'

// Sin Firebase: solo la lógica.
vi.mock('../../lib/firebase', () => ({ db: {}, storage: {}, auth: {} }))

const { MAX_MARCAS, marcasConNueva } = await import('./marcasOyente')
const { diaUnoPorGrupos } = await import('../programasProfesional/useProgramasDelOyente')
const { itemsParaTi } = await import('../audiosProfesional/recibidos')
type AudioProfesional = import('../audiosProfesional/modelo').AudioProfesional

const dia = (d: number) => new Date(2026, 0, d)
const ts = (d: number) => ({ toDate: () => dia(d), toMillis: () => dia(d).getTime() })

describe('el día 1 de un programa de sus grupos', () => {
  it('en cada grupo que comparten, lo más tarde (programa o persona); de todos, el primero', () => {
    const programa = { grupos: ['g1', 'g2', 'g3'], gruposDesde: { g1: ts(10), g2: ts(3), g3: ts(1) } }
    const vinculo = { grupos: ['g1', 'g2'], gruposDesde: { g1: dia(2), g2: dia(7) } }
    // g1: max(10, 2) = 10; g2: max(3, 7) = 7; g3 no lo comparten → 7.
    expect(diaUnoPorGrupos(programa, vinculo)).toEqual(dia(7))
  })

  it('sin fechas, o sin grupos en común: no se sabe', () => {
    expect(diaUnoPorGrupos({ grupos: ['g1'], gruposDesde: {} }, { grupos: ['g1'], gruposDesde: {} })).toBeNull()
    expect(diaUnoPorGrupos({ grupos: ['g1'], gruposDesde: { g1: ts(1) } }, { grupos: ['g2'], gruposDesde: {} })).toBeNull()
  })
})

describe('«Nuevo»: lo que ya ha escuchado', () => {
  it('añade el nuevo; si pasa del máximo, olvida los más antiguos (nunca el nuevo)', () => {
    const actuales: Record<string, unknown> = {}
    for (let i = 0; i < MAX_MARCAS; i++) actuales[`a${i}`] = ts(i + 1)
    const nuevas = marcasConNueva(actuales, 'nuevo', 'AHORA')
    expect(Object.keys(nuevas)).toHaveLength(MAX_MARCAS)
    expect(nuevas.nuevo).toBe('AHORA')
    expect('a0' in nuevas).toBe(false)
    expect('a1' in nuevas).toBe(true)
  })
})

describe('«Para ti»: cada audio con su nota y su fecha', () => {
  it('lo de antes y lo enviado, del más reciente al más antiguo', () => {
    const a = (id: string, creadoEn: Date) => ({ id, creadoEn }) as AudioProfesional
    const items = itemsParaTi(
      [a('antes', dia(4))],
      [
        { audio: a('r1', dia(1)), recibidoEn: dia(6), nota: 'Antes de dormir' },
        { audio: a('r2', dia(1)), recibidoEn: dia(2), nota: '' },
      ],
    )
    expect(items.map((i) => [i.audio.id, i.nota])).toEqual([
      ['r1', 'Antes de dormir'],
      ['antes', ''],
      ['r2', ''],
    ])
  })
})
