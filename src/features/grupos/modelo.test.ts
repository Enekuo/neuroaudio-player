import { describe, expect, it } from 'vitest'
import {
  COLORES_GRUPO,
  MAX_GRUPOS,
  MAX_GRUPOS_POR_PERSONA,
  TONOS_GRUPO,
  cambioDeGrupos,
  errorGrupo,
  anadirAGrupo,
  errorGruposDePersona,
  gruposVigentes,
  grupoDesdeDocumento,
  gruposDesdeCampo,
  nuevoIdGrupo,
  ordenarGrupos,
} from './modelo'

describe('grupos: límites y colores (los mismos que las reglas)', () => {
  it('30 grupos, 10 por persona y los 9 colores de las reglas', () => {
    expect(MAX_GRUPOS).toBe(30)
    expect(MAX_GRUPOS_POR_PERSONA).toBe(10)
    expect(COLORES_GRUPO).toEqual([
      'azul', 'turquesa', 'verde', 'amarillo', 'naranja', 'rojo', 'rosa', 'morado', 'gris',
    ])
    for (const c of COLORES_GRUPO) {
      expect(TONOS_GRUPO[c].light.punto).toMatch(/^#[0-9a-f]{6}$/)
      expect(TONOS_GRUPO[c].dark.punto).toMatch(/^#[0-9a-f]{6}$/)
    }
  })

  it('id nuevo: {uid}__grupo__{20 al azar}, distinto cada vez', () => {
    const id = nuevoIdGrupo('lucia')
    expect(id).toMatch(/^lucia__grupo__[A-Za-z0-9]{20}$/)
    expect(nuevoIdGrupo('lucia')).not.toBe(id)
  })
})

describe('validar un grupo', () => {
  const ok = { nombre: 'Taller', descripcion: '', color: 'azul' as const }
  it('nombre obligatorio, hasta 60; descripción hasta 300; un color de la lista', () => {
    expect(errorGrupo(ok)).toBeNull()
    expect(errorGrupo({ ...ok, nombre: '   ' })).toMatch(/nombre/)
    expect(errorGrupo({ ...ok, nombre: 'x'.repeat(61) })).toMatch(/60/)
    expect(errorGrupo({ ...ok, descripcion: 'x'.repeat(301) })).toMatch(/300/)
    expect(errorGrupo({ ...ok, color: 'negro' as never })).toMatch(/color/)
  })
})

describe('leer grupos', () => {
  it('un color desconocido cuenta como gris; sin dueño, no es un grupo', () => {
    expect(grupoDesdeDocumento('g', { profesionalUid: 'lucia', nombre: 'A', color: 'negro' })?.color).toBe('gris')
    expect(grupoDesdeDocumento('g', { nombre: 'A' })).toBeNull()
  })

  it('por nombre, sin distinguir tildes ni mayúsculas', () => {
    const g = (id: string, nombre: string) => grupoDesdeDocumento(id, { profesionalUid: 'p', nombre })!
    expect(ordenarGrupos([g('1', 'Último'), g('2', 'adultos'), g('3', 'Ansiedad')]).map((x) => x.nombre)).toEqual([
      'adultos', 'Ansiedad', 'Último',
    ])
  })

  it('los grupos de un documento: solo textos y sin repetir', () => {
    expect(gruposDesdeCampo(['a', 'a', 3, 'b'])).toEqual(['a', 'b'])
    expect(gruposDesdeCampo('a')).toEqual([])
  })
})

describe('cambiar los grupos de una persona', () => {
  it('los que ya tenía conservan su fecha; los nuevos, la de ahora; sin repetir', () => {
    expect(cambioDeGrupos({ a: 'ANTES', c: 'ANTES' }, ['a', 'b', 'b'], 'AHORA')).toEqual({
      grupos: ['a', 'b'],
      gruposDesde: { a: 'ANTES', b: 'AHORA' },
    })
  })

  it('los grupos ya eliminados no cuentan para el límite ni se arrastran al añadir otro', () => {
    const existentes = new Set(['a', 'b', 'c'])
    expect(gruposVigentes(['a', 'viejo', 'b'], existentes)).toEqual(['a', 'b'])
    expect(anadirAGrupo(['a', 'viejo'], 'c', existentes)).toEqual(['a', 'c'])
    expect(anadirAGrupo(['a', 'c'], 'c', existentes)).toEqual(['a', 'c'])
  })

  it('como mucho 10', () => {
    const diez = Array.from({ length: 10 }, (_, i) => `g${i}`)
    expect(errorGruposDePersona(diez)).toBeNull()
    expect(errorGruposDePersona([...diez, 'g10'])).toMatch(/10 grupos/)
  })
})
