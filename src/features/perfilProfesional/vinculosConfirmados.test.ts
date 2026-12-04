import { beforeEach, describe, expect, it, vi } from 'vitest'

// Las escuchas de vínculos del oyente solo avisan con lo que ya ha
// confirmado el servidor: el vínculo que crea la propia app llega antes como
// escritura local, y con él aún no se pueden leer los audios.
const f = vi.hoisted(() => ({
  opciones: [] as unknown[],
  avisar: [] as ((snap: unknown) => void)[],
}))

vi.mock('../../lib/firebase', () => ({ db: {}, storage: {}, auth: {} }))
vi.mock('firebase/firestore', async (original) => ({
  ...(await original<typeof import('firebase/firestore')>()),
  collection: () => 'vinculos',
  doc: () => 'doc',
  query: () => 'consulta',
  where: () => null,
  onSnapshot: (_q: unknown, opciones: unknown, avisar: (s: unknown) => void) => {
    f.opciones.push(opciones)
    f.avisar.push(avisar)
    return () => {}
  },
}))

const { escucharProfesionalesDelOyente, escucharVinculoActivo, soloConfirmado } =
  await import('./perfilService')

const vinculo = { data: () => ({ profesionalUid: 'lucia', creadoEn: null }) }
const instantanea = (pendiente: boolean, docs = [vinculo]) => ({
  metadata: { hasPendingWrites: pendiente },
  docs,
  empty: docs.length === 0,
})

beforeEach(() => {
  f.opciones.length = 0
  f.avisar.length = 0
})

describe('vínculos del oyente: solo lo confirmado por el servidor', () => {
  it('soloConfirmado', () => {
    expect(soloConfirmado({ metadata: { hasPendingWrites: true } })).toBe(false)
    expect(soloConfirmado({ metadata: { hasPendingWrites: false } })).toBe(true)
  })

  it('sus profesionales: el vínculo recién creado en este dispositivo espera a la confirmación', () => {
    const onVinculos = vi.fn()
    escucharProfesionalesDelOyente('ana', onVinculos)
    expect(f.opciones[0]).toEqual({ includeMetadataChanges: true })
    f.avisar[0](instantanea(true))
    expect(onVinculos).not.toHaveBeenCalled()
    f.avisar[0](instantanea(false))
    expect(onVinculos).toHaveBeenCalledWith([{ profesionalUid: 'lucia', creadoEn: null }])
  })

  it('¿vínculo activo con este profesional?: igual', () => {
    const onVinculado = vi.fn()
    escucharVinculoActivo('lucia', 'ana', onVinculado)
    expect(f.opciones[0]).toEqual({ includeMetadataChanges: true })
    f.avisar[0](instantanea(true))
    expect(onVinculado).not.toHaveBeenCalled()
    f.avisar[0](instantanea(false))
    expect(onVinculado).toHaveBeenCalledWith(true)
    f.avisar[0](instantanea(false, []))
    expect(onVinculado).toHaveBeenLastCalledWith(false)
  })
})
