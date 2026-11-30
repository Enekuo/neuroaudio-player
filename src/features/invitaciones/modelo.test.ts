import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import {
  FORMATO_TOKEN,
  MAX_INVITADOS,
  enlaceInvitacion,
  errorAlAnadir,
  esTokenValido,
  estadoInvitacion,
  generarToken,
  idInvitado,
  inicialesDe,
  invitadoDesdeDocumento,
  normalizarCorreo,
  ordenarInvitados,
  parteAleatoria,
  parteDelNombre,
  recorridoInvitacion,
  rutaInvitacion,
  urlCorreo,
  urlWhatsApp,
  type AccionesInvitacion,
  type EnlacePublico,
} from './modelo'

const ENLACE: EnlacePublico = {
  profesionalUid: 'lucia',
  nombre: 'Lucía Pérez',
  frase: 'Hipnosis para dormir mejor',
  foto: null,
}
const REGLAS = 'firestore.rules'

describe('enlace nuevo: el token', () => {
  it('una parte del nombre y 20 caracteres al azar', () => {
    const token = generarToken('Lucía Pérez')
    expect(token).toMatch(/^lucia-[A-Za-z0-9]{20}$/)
    expect(esTokenValido(token)).toBe(true)
  })

  it('sin nombre (o sin letras), solo la parte al azar', () => {
    expect(generarToken('')).toMatch(/^[A-Za-z0-9]{20}$/)
    expect(generarToken('🌙 ✨')).toMatch(/^[A-Za-z0-9]{20}$/)
  })

  it('la parte del nombre: primera palabra, sin tildes ni símbolos, 20 como mucho', () => {
    expect(parteDelNombre('  José-María Núñez')).toBe('josemaria')
    expect(parteDelNombre('Ñandú')).toBe('nandu')
    expect(parteDelNombre('a'.repeat(40))).toHaveLength(20)
  })

  it('nunca se repite y no se puede adivinar', () => {
    const tokens = new Set(Array.from({ length: 500 }, () => generarToken('Ana')))
    expect(tokens.size).toBe(500)
  })

  it('la parte al azar descarta los bytes que darían más peso a unas letras', () => {
    // 248..255 se saltan; 0 → «A», 61 → «9», 62 → «A» otra vez.
    const bytes = [255, 248, 0, 61, 62, ...Array(40).fill(1)]
    const azar = parteAleatoria(() => Uint8Array.from(bytes))
    expect(azar.startsWith('A9A')).toBe(true)
    expect(azar).toHaveLength(20)
  })

  it('el formato es el mismo que exigen las reglas (en los dos modos)', () => {
    for (const f of [REGLAS, 'reglas/firestore.solo-vinculados.rules'])
      expect(readFileSync(f, 'utf8')).toContain(`token.matches('${FORMATO_TOKEN.source}')`)
  })

  it('tokens que no valen', () => {
    for (const t of ['', 'lucia', 'lucia-123', 'LUCIA-Ab3dE5fG7hJ9kL1mN2pQ', null, undefined])
      expect(esTokenValido(t)).toBe(false)
  })
})

describe('el enlace y compartirlo', () => {
  const TOKEN = 'lucia-Ab3dE5fG7hJ9kL1mN2pQ'

  it('siempre en la web pública, en /i/{token}', () => {
    expect(rutaInvitacion(TOKEN)).toBe(`/i/${TOKEN}`)
    expect(enlaceInvitacion(TOKEN)).toBe(`https://www.getneuroaudio.com/i/${TOKEN}`)
  })

  it('WhatsApp, con el texto ya escrito', () => {
    const url = urlWhatsApp(enlaceInvitacion(TOKEN))
    expect(url.startsWith('https://wa.me/?text=')).toBe(true)
    expect(decodeURIComponent(url.split('text=')[1])).toBe(
      `Hola, te invito a escuchar mis audios en NeuroAudio: https://www.getneuroaudio.com/i/${TOKEN}`,
    )
  })

  it('correo, con asunto y el mismo texto', () => {
    const url = new URL(urlCorreo(enlaceInvitacion(TOKEN)))
    expect(url.protocol).toBe('mailto:')
    expect(url.searchParams.get('subject')).toBe('Te invito a NeuroAudio')
    expect(url.searchParams.get('body')).toBe(
      `Hola, te invito a escuchar mis audios en NeuroAudio: https://www.getneuroaudio.com/i/${TOKEN}`,
    )
  })
})

describe('la lista de correos', () => {
  it('se guardan sin espacios y en minúsculas (se comparan sin distinguirlas)', () => {
    expect(normalizarCorreo('  Ana.Gil@Gmail.COM ')).toBe('ana.gil@gmail.com')
    expect(idInvitado('lucia', 'ana@gmail.com')).toBe('lucia__ana@gmail.com')
  })

  it('qué no se puede añadir', () => {
    expect(errorAlAnadir('', [])).toBe('Escribe el Gmail de tu cliente.')
    expect(errorAlAnadir('ana', [])).toBe('Revisa el correo: no parece válido.')
    expect(errorAlAnadir('ana@gmail', [])).toBe('Revisa el correo: no parece válido.')
    expect(errorAlAnadir('a/b@gmail.com', [])).toBe('Revisa el correo: no parece válido.')
    expect(errorAlAnadir('ANA@gmail.com', ['ana@gmail.com'])).toBe('Ese correo ya está en tu lista.')
    expect(errorAlAnadir('ana@gmail.com', [])).toBeNull()
  })

  it(`como mucho ${MAX_INVITADOS} (el mismo límite que las reglas)`, () => {
    const llena = Array.from({ length: MAX_INVITADOS }, (_, i) => `c${i}@gmail.com`)
    expect(errorAlAnadir('nuevo@gmail.com', llena)).toMatch(/máximo/)
    expect(errorAlAnadir('nuevo@gmail.com', llena.slice(1))).toBeNull()
    expect(readFileSync(REGLAS, 'utf8')).toMatch(
      new RegExp(`function maxInvitados\\(\\) \\{\\s+return ${MAX_INVITADOS};`),
    )
  })

  it('cada entrada, tal cual; y en orden alfabético', () => {
    const a = invitadoDesdeDocumento({ profesionalUid: 'lucia', correo: 'b@gmail.com', oyenteUid: 'ana' })
    const b = invitadoDesdeDocumento({ profesionalUid: 'lucia', correo: 'a@gmail.com', oyenteUid: null })
    expect(a?.oyenteUid).toBe('ana')
    expect(b?.oyenteUid).toBeNull()
    expect(invitadoDesdeDocumento({ correo: 'x@gmail.com' })).toBeNull()
    expect(ordenarInvitados([a!, b!]).map((i) => i.correo)).toEqual(['a@gmail.com', 'b@gmail.com'])
  })
})

describe('qué ve quien abre el enlace', () => {
  const estado = (o: Partial<Parameters<typeof estadoInvitacion>[0]>) =>
    estadoInvitacion({ enlace: ENLACE, uid: 'ana', vinculo: null, ...o })

  it('enlace cambiado o que no existe', () => {
    expect(estado({ enlace: null })).toBe('inactivo')
    expect(estado({ enlace: null, uid: null })).toBe('inactivo')
  })

  it('sin sesión: entrar con Google', () => {
    expect(estado({ uid: null })).toBe('entrar')
  })

  it('su propio enlace', () => {
    expect(estado({ uid: 'lucia' })).toBe('propio')
  })

  it('con acceso; en pausa, conectado', () => {
    expect(estado({ vinculo: 'activo' })).toBe('vinculado')
    expect(estado({ vinculo: 'pausado' })).toBe('pausado')
  })

  it('sin acceso: su correo no está en la lista', () => {
    expect(estado({})).toBe('fueraDeLista')
  })

  it('iniciales', () => {
    expect(inicialesDe('Lucía Pérez Gil')).toBe('LP')
    expect(inicialesDe('')).toBe('N')
  })
})

describe('recorrido de la página', () => {
  function preparar({
    cuenta = null as 'oyente' | 'profesional' | null,
    vinculo = null as 'activo' | 'pausado' | null,
    uidGoogle = 'ana',
  } = {}) {
    return {
      entrar: vi.fn(async () => uidGoogle),
      leerCuenta: vi.fn(async () => cuenta),
      crearOyente: vi.fn(async () => {}),
      activarAccesos: vi.fn(async () => {}),
      leerVinculo: vi.fn(async () => vinculo),
    } satisfies AccionesInvitacion
  }

  it('sin sesión y sin cuenta: entra, se crea como oyente y activa sus accesos', async () => {
    const a = preparar({ vinculo: 'activo' })
    expect(await recorridoInvitacion(a, ENLACE, null)).toBe('vinculado')
    expect(a.entrar).toHaveBeenCalledOnce()
    expect(a.crearOyente).toHaveBeenCalledWith('ana')
    expect(a.activarAccesos).toHaveBeenCalledWith('ana')
  })

  it('con cuenta (oyente o profesional): entra con ella, sin crear nada', async () => {
    for (const cuenta of ['oyente', 'profesional'] as const) {
      const a = preparar({ cuenta, vinculo: 'activo' })
      expect(await recorridoInvitacion(a, ENLACE, null)).toBe('vinculado')
      expect(a.crearOyente).not.toHaveBeenCalled()
    }
  })

  it('con sesión: no vuelve a pedir Google', async () => {
    const a = preparar({ cuenta: 'oyente', vinculo: 'activo' })
    await recorridoInvitacion(a, ENLACE, 'ana')
    expect(a.entrar).not.toHaveBeenCalled()
  })

  it('su correo no está en la lista: entra como oyente normal, sin error', async () => {
    const a = preparar({ cuenta: 'oyente' })
    expect(await recorridoInvitacion(a, ENLACE, 'ana')).toBe('fueraDeLista')
  })

  it('en pausa: conectado', async () => {
    expect(await recorridoInvitacion(preparar({ cuenta: 'oyente', vinculo: 'pausado' }), ENLACE, 'ana')).toBe('pausado')
  })

  it('su propio enlace: ni accesos ni nada', async () => {
    const a = preparar({ cuenta: 'profesional', uidGoogle: 'lucia' })
    expect(await recorridoInvitacion(a, ENLACE, null)).toBe('propio')
    expect(a.activarAccesos).not.toHaveBeenCalled()
  })

  it('si falla al entrar, el error sale (para avisar)', async () => {
    const a = preparar()
    a.entrar.mockRejectedValueOnce(new Error('sin conexión'))
    await expect(recorridoInvitacion(a, ENLACE, null)).rejects.toThrow('sin conexión')
  })
})
