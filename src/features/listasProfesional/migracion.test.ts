import { beforeEach, describe, expect, it, vi } from 'vitest'

// Firestore de mentira: se anota cada escritura (las reglas se prueban
// aparte, con el emulador: tests/reglas/listasProfesional.test.ts).
const f = vi.hoisted(() => ({
  docs: new Map<string, Record<string, unknown>>(),
  escrituras: [] as unknown[][],
  fallar: new Set<string>(),
}))

vi.mock('../../lib/firebase', () => ({ db: {}, storage: {}, auth: {} }))
vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, nombre: string) => nombre,
  doc: (_db: unknown, ...partes: string[]) => partes.join('/'),
  query: (col: string, ...filtros: unknown[]) => ({ col, filtros }),
  where: (campo: string, _op: string, valor: unknown) => ({ campo, valor }),
  serverTimestamp: () => 'HORA_SERVIDOR',
  getDocs: async (q: { col: string; filtros: { campo: string; valor: unknown }[] }) => ({
    docs: [...f.docs.entries()]
      .filter(([ruta]) => ruta.startsWith(`${q.col}/`))
      .filter(([, d]) => q.filtros.every((w) => d[w.campo] === w.valor))
      .map(([ruta, d]) => ({ ref: ruta, id: ruta.split('/')[1], data: () => d })),
  }),
  updateDoc: async (ruta: string, datos: unknown) => {
    if (f.fallar.has(ruta)) throw new Error('permission-denied')
    f.escrituras.push([ruta, datos])
  },
  getDoc: vi.fn(),
  onSnapshot: vi.fn(),
  setDoc: vi.fn(),
  deleteDoc: vi.fn(),
}))

const { migrarListasSinPara } = await import('./listaProfesionalService')

beforeEach(() => {
  f.docs.clear()
  f.escrituras.length = 0
  f.fallar.clear()
  f.docs.set('listasProfesional/lucia__propia__1', { profesionalUid: 'lucia' })
  f.docs.set('listasProfesional/lucia__propia__2', { profesionalUid: 'lucia', para: 'algunos' })
  f.docs.set('listasProfesional/lucia__propia__3', { profesionalUid: 'lucia', para: null })
  f.docs.set('listasProfesional/lucia__plantilla__dormir', { profesionalUid: 'lucia' })
  f.docs.set('listasProfesional/marta__propia__1', { profesionalUid: 'marta' })
})

describe('migración: listas de antes a «para todos»', () => {
  it('solo las suyas sin el campo (las que ya lo tienen, aunque sea null, no se tocan)', async () => {
    expect(await migrarListasSinPara('lucia')).toBe(2)
    expect(f.escrituras).toEqual([
      ['listasProfesional/lucia__propia__1', { para: 'todos', actualizadoEn: 'HORA_SERVIDOR' }],
      ['listasProfesional/lucia__plantilla__dormir', { para: 'todos', actualizadoEn: 'HORA_SERVIDOR' }],
    ])
  })

  it('si una falla, las demás se pasan igual y avisa del fallo (se reintenta la próxima vez)', async () => {
    f.fallar.add('listasProfesional/lucia__propia__1')
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await expect(migrarListasSinPara('lucia')).rejects.toThrow(/1 de 2/)
    expect(f.escrituras).toEqual([
      ['listasProfesional/lucia__plantilla__dormir', { para: 'todos', actualizadoEn: 'HORA_SERVIDOR' }],
    ])
  })

  it('sin listas, o todas ya migradas: nada', async () => {
    expect(await migrarListasSinPara('nadie')).toBe(0)
    expect(f.escrituras).toEqual([])
  })
})
