import { beforeEach, describe, expect, it, vi } from 'vitest'

// Subir en «Audios generales» guarda el audio también en la Biblioteca, una
// sola vez y con el mismo archivo. Firestore de mentira: se anota cada
// escritura, en orden.
const f = vi.hoisted(() => ({ escrituras: [] as unknown[][], cuenta: 0 }))

vi.mock('../../lib/firebase', () => ({ db: {}, storage: {}, auth: {} }))
vi.mock('firebase/storage', () => ({
  deleteObject: vi.fn(),
  getBlob: vi.fn(),
  ref: vi.fn(),
  uploadBytesResumable: vi.fn(),
}))
vi.mock('firebase/firestore', async (original) => ({
  ...(await original<typeof import('firebase/firestore')>()),
  collection: (_db: unknown, nombre: string) => nombre,
  doc: (_db: unknown, col: string, id: string) => `${col}/${id}`,
  query: () => 'consulta',
  where: () => null,
  serverTimestamp: () => 'HORA',
  setDoc: async (ruta: string, datos: unknown) => {
    f.escrituras.push(['set', ruta, datos])
  },
  writeBatch: () => {
    const lote: unknown[][] = []
    return {
      set: (ruta: string, datos: unknown) => lote.push(['set', ruta, datos]),
      update: (ruta: string, datos: unknown) => lote.push(['update', ruta, datos]),
      commit: async () => {
        f.escrituras.push(['lote', lote])
      },
    }
  },
  getCountFromServer: async () => ({ data: () => ({ count: f.cuenta }) }),
}))

const s = await import('./audioProfesionalService')

const SUBIDO = {
  audioId: 'a1',
  archivo: 'bibliotecaPro/lucia/a1/archivo',
  duracionSegundos: 300,
  tamanoBytes: 1234,
}
const DATOS = {
  titulo: ' Respirar ',
  descripcion: '',
  contieneSalud: false,
  estado: 'borrador' as const,
  portada: 'defecto' as const,
  portadaImagen: null,
}

beforeEach(() => {
  f.escrituras.length = 0
})

describe('subir en Audios generales: también en la Biblioteca', () => {
  it('primero el de la Biblioteca; después, juntos, su general (con su estado y orden) y la marca «En Audios»', async () => {
    await s.crearAudioGeneralEnBiblioteca('lucia', SUBIDO, DATOS, -3)
    const [biblioteca, lote] = f.escrituras as [unknown[], unknown[]]
    expect(biblioteca[0]).toBe('set')
    expect(biblioteca[1]).toBe('audiosProfesional/a1')
    expect(biblioteca[2]).toMatchObject({
      tipo: 'biblioteca',
      archivo: SUBIDO.archivo,
      estado: 'publicado',
      etiquetas: [],
      titulo: 'Respirar',
    })
    expect(lote[0]).toBe('lote')
    const [general, marca] = lote[1] as unknown[][]
    expect(general[1]).toBe('audiosProfesional/a1__general')
    expect(general[2]).toMatchObject({
      tipo: 'general',
      deMisAudios: 'a1',
      archivo: SUBIDO.archivo,
      estado: 'borrador',
      orden: -3,
      tamanoBytes: 1234,
    })
    expect(marca).toEqual([
      'update',
      'audiosProfesional/a1',
      { enAudios: true, publicoEnAudios: false, actualizadoEn: 'HORA' },
    ])
  })

  it('publicado: la marca «publicado en Audios» también', async () => {
    await s.crearAudioGeneralEnBiblioteca('lucia', SUBIDO, { ...DATOS, estado: 'publicado' }, 0)
    const lote = (f.escrituras[1] as unknown[])[1] as unknown[][]
    expect(lote[1][2]).toMatchObject({ publicoEnAudios: true })
  })

  it('cuenta los audios de la Biblioteca (para su límite de 500)', async () => {
    f.cuenta = 500
    expect(await s.contarMiBiblioteca('lucia')).toBe(500)
  })
})
