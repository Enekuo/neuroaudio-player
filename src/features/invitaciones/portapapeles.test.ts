import { describe, expect, it, vi } from 'vitest'
import { copiarAlPortapapeles } from './portapapeles'

describe('copiar el enlace', () => {
  it('con la API del navegador', async () => {
    const writeText = vi.fn(async () => {})
    expect(await copiarAlPortapapeles('https://x/i/abc', { clipboard: { writeText } })).toBe(true)
    expect(writeText).toHaveBeenCalledWith('https://x/i/abc')
  })

  it('sin permiso, con el método clásico (campo oculto que luego se quita)', async () => {
    const campo = {
      value: '',
      style: {} as Record<string, string>,
      setAttribute: vi.fn(),
      select: vi.fn(),
      remove: vi.fn(),
    }
    const documento = {
      createElement: vi.fn(() => campo),
      body: { appendChild: vi.fn() },
      execCommand: vi.fn(() => true),
    } as unknown as Document
    const writeText = vi.fn(async () => {
      throw new Error('denegado')
    })
    expect(
      await copiarAlPortapapeles('https://x/i/abc', { clipboard: { writeText }, documento }),
    ).toBe(true)
    expect(campo.value).toBe('https://x/i/abc')
    expect(documento.execCommand).toHaveBeenCalledWith('copy')
    expect(campo.remove).toHaveBeenCalled()
  })

  it('sin nada con qué copiar: avisa de que no se pudo', async () => {
    expect(await copiarAlPortapapeles('x', {})).toBe(false)
  })
})
