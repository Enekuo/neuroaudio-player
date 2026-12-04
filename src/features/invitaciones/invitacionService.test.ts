import { beforeEach, describe, expect, it, vi } from 'vitest'

// Firestore y Storage de mentira: se anota cada escritura para comprobar
// exactamente qué hace la app (las reglas se prueban aparte, con el emulador).
const f = vi.hoisted(() => {
  const docs = new Map<string, Record<string, unknown>>()
  const escrituras: unknown[][] = []
  const storage: unknown[][] = []
  return { docs, escrituras, storage, usuario: null as unknown, fallarLote: false }
})

vi.mock('../../lib/firebase', () => ({
  db: {},
  storage: {},
  get auth() {
    return { currentUser: f.usuario }
  },
}))

const snap = (ruta: string) => ({
  exists: () => f.docs.has(ruta),
  data: () => f.docs.get(ruta),
})

vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...partes: string[]) => partes.join('/'),
  collection: (_db: unknown, nombre: string) => nombre,
  query: (col: string, ...filtros: unknown[]) => ({ col, filtros }),
  where: (campo: string, _op: string, valor: unknown) => ({ campo, valor }),
  limit: () => null,
  onSnapshot: vi.fn(),
  serverTimestamp: () => 'HORA_SERVIDOR',
  getDoc: async (ruta: string) => snap(ruta),
  getDocs: async (q: { col: string; filtros: ({ campo: string; valor: unknown } | null)[] }) => ({
    docs: [...f.docs.entries()]
      .filter(([ruta]) => ruta.startsWith(`${q.col}/`))
      .filter(([, d]) => q.filtros.every((w) => !w || d[w.campo] === w.valor))
      .map(([ruta, d]) => ({ id: ruta.slice(q.col.length + 1), data: () => d })),
  }),
  updateDoc: async (ruta: string, datos: unknown) => {
    f.escrituras.push(['update', ruta, datos])
  },
  writeBatch: () => {
    const lote: unknown[][] = []
    return {
      set: (ruta: string, datos: unknown) => lote.push(['set', ruta, datos]),
      update: (ruta: string, datos: unknown) => lote.push(['update', ruta, datos]),
      delete: (ruta: string) => lote.push(['delete', ruta]),
      commit: async () => {
        if (f.fallarLote) throw new Error('permission-denied')
        f.escrituras.push(['lote', lote])
      },
    }
  },
  runTransaction: async (_db: unknown, fn: (tx: unknown) => Promise<void>) => {
    const lote: unknown[][] = []
    await fn({
      get: async (ruta: string) => snap(ruta),
      set: (ruta: string, datos: unknown) => lote.push(['set', ruta, datos]),
      update: (ruta: string, datos: unknown) => lote.push(['update', ruta, datos]),
      delete: (ruta: string) => lote.push(['delete', ruta]),
    })
    f.escrituras.push(['transaccion', lote])
  },
}))

vi.mock('firebase/storage', () => ({
  ref: (_s: unknown, ruta: string) => ruta,
  getBlob: async (ruta: string) => {
    f.storage.push(['leer', ruta])
    return { type: 'image/webp' }
  },
  uploadBytes: async (ruta: string) => {
    f.storage.push(['subir', ruta])
  },
  deleteObject: async (ruta: string) => {
    f.storage.push(['borrar', ruta])
  },
}))

const s = await import('./invitacionService')
const { FORMATO_TOKEN, MAX_INVITADOS } = await import('./modelo')

const DATOS = { nombre: 'Lucía Pérez', frase: 'Hipnosis', fotoPrincipalId: null }
type Escritura = [string, string, Record<string, unknown>?]
const ultimo = (tipo: string) =>
  (f.escrituras.filter((e) => e[0] === tipo).slice(-1)[0]?.[1] ?? []) as Escritura[]

const ANA = {
  uid: 'ana',
  email: 'Ana.Gil@Gmail.com',
  emailVerified: true,
  displayName: 'Ana',
  getIdTokenResult: async () => ({ claims: { name: 'Ana Gil' } }),
}

beforeEach(() => {
  f.docs.clear()
  f.escrituras.length = 0
  f.storage.length = 0
  f.usuario = null
  f.fallarLote = false
})

describe('enlace nuevo', () => {
  it('la primera vez: token y copia pública en una sola escritura, con la cuenta de correos a cero', async () => {
    const token = await s.obtenerOCrearEnlace('lucia', DATOS)
    expect(token).toMatch(FORMATO_TOKEN)
    expect(ultimo('lote')).toEqual([
      ['set', 'invitaciones/lucia', { token, creadoEn: 'HORA_SERVIDOR', invitados: 0, ultimoCorreo: null }],
      [
        'set',
        `enlacesInvitacion/${token}`,
        {
          profesionalUid: 'lucia',
          nombre: 'Lucía Pérez',
          frase: 'Hipnosis',
          foto: null,
          creadoEn: 'HORA_SERVIDOR',
          actualizadoEn: 'HORA_SERVIDOR',
        },
      ],
    ])
  })

  it('después, siempre el mismo (no crea otro)', async () => {
    f.docs.set('invitaciones/lucia', { token: 'lucia-Ab3dE5fG7hJ9kL1mN2pQ' })
    expect(await s.obtenerOCrearEnlace('lucia', DATOS)).toBe('lucia-Ab3dE5fG7hJ9kL1mN2pQ')
    expect(f.escrituras).toEqual([])
  })

  it('con foto principal, copia su versión cuadrada a la invitación', async () => {
    const token = await s.obtenerOCrearEnlace('lucia', { ...DATOS, fotoPrincipalId: 'f1' })
    expect(f.storage).toEqual([
      ['leer', 'perfiles/lucia/fotos/f1/cuadrada'],
      ['subir', `invitaciones/${token}/foto`],
    ])
  })
})

describe('cambiar enlace', () => {
  it('borra la foto del viejo; token nuevo, viejo fuera y copia nueva, a la vez (la lista no se toca)', async () => {
    const viejo = 'lucia-Ab3dE5fG7hJ9kL1mN2pQ'
    const nuevo = await s.cambiarEnlace('lucia', viejo, DATOS)
    expect(nuevo).not.toBe(viejo)
    expect(f.storage[0]).toEqual(['borrar', `invitaciones/${viejo}/foto`])
    const lote = ultimo('lote')
    expect(lote[0]).toEqual(['update', 'invitaciones/lucia', { token: nuevo, creadoEn: 'HORA_SERVIDOR' }])
    expect(lote[1]).toEqual(['delete', `enlacesInvitacion/${viejo}`])
    expect(lote[2][1]).toBe(`enlacesInvitacion/${nuevo}`)
  })
})

describe('al guardar el perfil', () => {
  it('con enlace, pone el nombre y la frase nuevos', async () => {
    f.docs.set('invitaciones/lucia', { token: 'T' })
    f.docs.set('enlacesInvitacion/T', { profesionalUid: 'lucia', nombre: 'Antes', frase: '', foto: null })
    await s.sincronizarEnlace('lucia', DATOS)
    expect(f.escrituras).toEqual([
      ['update', 'enlacesInvitacion/T', { nombre: 'Lucía Pérez', frase: 'Hipnosis', actualizadoEn: 'HORA_SERVIDOR' }],
    ])
  })
})

describe('añadir y quitar Gmails', () => {
  it('añadir: la entrada (en minúsculas) y la cuenta, en la misma escritura', async () => {
    f.docs.set('invitaciones/lucia', { token: 'T', invitados: 2 })
    await s.anadirInvitado('lucia', ' Ana.Gil@Gmail.com ')
    expect(ultimo('transaccion')).toEqual([
      ['set', 'invitados/lucia__ana.gil@gmail.com', {
        profesionalUid: 'lucia',
        correo: 'ana.gil@gmail.com',
        oyenteUid: null,
        creadoEn: 'HORA_SERVIDOR',
      }],
      ['update', 'invitaciones/lucia', { invitados: 3, ultimoCorreo: 'ana.gil@gmail.com' }],
    ])
  })

  it('uno que ya está, o con la lista llena: no se escribe nada', async () => {
    f.docs.set('invitaciones/lucia', { token: 'T', invitados: 1 })
    f.docs.set('invitados/lucia__ana@gmail.com', { profesionalUid: 'lucia', correo: 'ana@gmail.com' })
    await expect(s.anadirInvitado('lucia', 'ana@gmail.com')).rejects.toBeInstanceOf(s.ErrorLista)
    f.docs.set('invitaciones/lucia', { token: 'T', invitados: MAX_INVITADOS })
    await expect(s.anadirInvitado('lucia', 'luis@gmail.com')).rejects.toThrow(/máximo/)
    expect(f.escrituras).toEqual([])
  })

  it('quitar uno que aún no ha entrado: la entrada y la cuenta', async () => {
    f.docs.set('invitaciones/lucia', { token: 'T', invitados: 1 })
    f.docs.set('invitados/lucia__ana@gmail.com', { profesionalUid: 'lucia', correo: 'ana@gmail.com', oyenteUid: null })
    await s.quitarInvitado('lucia', 'ana@gmail.com')
    expect(ultimo('transaccion')).toEqual([
      ['delete', 'invitados/lucia__ana@gmail.com'],
      ['update', 'invitaciones/lucia', { invitados: 0, ultimoCorreo: 'ana@gmail.com' }],
    ])
  })

  it('quitar a quien ya entró: su vínculo pasa a inactivo en la misma escritura (pierde el acceso al momento, no se borra nada suyo)', async () => {
    f.docs.set('invitaciones/lucia', { token: 'T', invitados: 1 })
    f.docs.set('invitados/lucia__ana@gmail.com', { profesionalUid: 'lucia', correo: 'ana@gmail.com', oyenteUid: 'ana' })
    f.docs.set('vinculos/lucia_ana', { estado: 'pausado' })
    await s.quitarInvitado('lucia', 'ana@gmail.com')
    expect(ultimo('transaccion')).toEqual([
      ['update', 'vinculos/lucia_ana', { estado: 'inactivo', estadoCambiadoEn: 'HORA_SERVIDOR' }],
      ['delete', 'invitados/lucia__ana@gmail.com'],
      ['update', 'invitaciones/lucia', { invitados: 0, ultimoCorreo: 'ana@gmail.com' }],
    ])
  })

  it('añadir ya en un grupo: la entrada lleva el grupo y desde cuándo', async () => {
    f.docs.set('invitaciones/lucia', { token: 'T', invitados: 0 })
    await s.anadirInvitado('lucia', 'ana@gmail.com', ['g1'])
    expect(ultimo('transaccion')[0]).toEqual(['set', 'invitados/lucia__ana@gmail.com', {
      profesionalUid: 'lucia',
      correo: 'ana@gmail.com',
      oyenteUid: null,
      creadoEn: 'HORA_SERVIDOR',
      grupos: ['g1'],
      gruposDesde: { g1: 'HORA_SERVIDOR' },
    }])
  })
})

describe('grupos de una persona', () => {
  const FECHA = { segundos: 1 }

  it('aún no ha entrado: solo su entrada; los que ya tenía conservan su fecha', async () => {
    f.docs.set('invitados/lucia__ana@gmail.com', {
      profesionalUid: 'lucia', correo: 'ana@gmail.com', oyenteUid: null,
      grupos: ['g1'], gruposDesde: { g1: FECHA },
    })
    await s.cambiarGruposDeInvitado('lucia', 'ana@gmail.com', ['g1', 'g2'])
    expect(ultimo('transaccion')).toEqual([
      ['update', 'invitados/lucia__ana@gmail.com', {
        grupos: ['g1', 'g2'],
        gruposDesde: { g1: FECHA, g2: 'HORA_SERVIDOR' },
      }],
    ])
  })

  it('ya ha entrado: su vínculo cambia igual, en la misma escritura', async () => {
    f.docs.set('invitados/lucia__ana@gmail.com', {
      profesionalUid: 'lucia', correo: 'ana@gmail.com', oyenteUid: 'ana',
      grupos: ['g1', 'g2'], gruposDesde: { g1: FECHA, g2: FECHA },
    })
    f.docs.set('vinculos/lucia_ana', { estado: 'activo' })
    await s.cambiarGruposDeInvitado('lucia', 'ana@gmail.com', ['g2'])
    const cambio = { grupos: ['g2'], gruposDesde: { g2: FECHA } }
    expect(ultimo('transaccion')).toEqual([
      ['update', 'vinculos/lucia_ana', cambio],
      ['update', 'invitados/lucia__ana@gmail.com', cambio],
    ])
  })

  it('añadir a un grupo a partir de lo guardado (no pisa otro cambio hecho a la vez)', async () => {
    f.docs.set('invitados/lucia__ana@gmail.com', {
      profesionalUid: 'lucia', correo: 'ana@gmail.com', oyenteUid: null,
      grupos: ['g1', 'g2'], gruposDesde: { g1: FECHA, g2: FECHA },
    })
    await s.cambiarGruposDeInvitado('lucia', 'ana@gmail.com', (actuales) => [...actuales, 'g3'])
    expect(ultimo('transaccion')).toEqual([
      ['update', 'invitados/lucia__ana@gmail.com', {
        grupos: ['g1', 'g2', 'g3'],
        gruposDesde: { g1: FECHA, g2: FECHA, g3: 'HORA_SERVIDOR' },
      }],
    ])
  })

  it('con lo guardado ya en 10 grupos, uno más da error y no escribe nada', async () => {
    const diez = Array.from({ length: 10 }, (_, i) => `g${i}`)
    f.docs.set('invitados/lucia__ana@gmail.com', {
      profesionalUid: 'lucia', correo: 'ana@gmail.com', oyenteUid: null, grupos: diez, gruposDesde: {},
    })
    await expect(
      s.cambiarGruposDeInvitado('lucia', 'ana@gmail.com', (actuales) => [...actuales, 'g10']),
    ).rejects.toThrow(/10 grupos/)
    expect(f.escrituras).toEqual([])
  })

  it('quitar a quien está en pausa: también pasa a inactivo', async () => {
    f.docs.set('invitaciones/lucia', { token: 'T', invitados: 1 })
    f.docs.set('invitados/lucia__ana@gmail.com', { profesionalUid: 'lucia', correo: 'ana@gmail.com', oyenteUid: 'ana' })
    f.docs.set('vinculos/lucia_ana', { estado: 'pausado' })
    await s.quitarInvitado('lucia', 'ana@gmail.com')
    expect(ultimo('transaccion')[0]).toEqual(['update', 'vinculos/lucia_ana', { estado: 'inactivo', estadoCambiadoEn: 'HORA_SERVIDOR' }])
  })

  it('más de 10 grupos, o un correo que ya no está: error y nada escrito', async () => {
    const once = Array.from({ length: 11 }, (_, i) => `g${i}`)
    await expect(s.cambiarGruposDeInvitado('lucia', 'ana@gmail.com', once)).rejects.toThrow(/10 grupos/)
    await expect(s.cambiarGruposDeInvitado('lucia', 'ana@gmail.com', ['g1'])).rejects.toBeInstanceOf(s.ErrorLista)
    expect(f.escrituras).toEqual([])
  })
})

describe('su nombre de Google en sus vínculos', () => {
  it('al entrar, solo actualiza los vínculos con otro nombre (y solo el nombre)', async () => {
    f.usuario = ANA
    f.docs.set('vinculos/lucia_ana', { oyenteUid: 'ana', oyenteNombre: 'Ana' })
    f.docs.set('vinculos/marta_ana', { oyenteUid: 'ana', oyenteNombre: 'Ana Gil', estado: 'pausado' })
    f.docs.set('vinculos/lucia_luis', { oyenteUid: 'luis', oyenteNombre: 'Luis' })
    await s.actualizarMiNombreEnVinculos()
    expect(f.escrituras).toEqual([['update', 'vinculos/lucia_ana', { oyenteNombre: 'Ana Gil' }]])
  })

  it('si su cuenta no tiene nombre, o sin sesión: nada', async () => {
    f.docs.set('vinculos/lucia_ana', { oyenteUid: 'ana', oyenteNombre: 'Ana' })
    await s.actualizarMiNombreEnVinculos()
    f.usuario = { ...ANA, getIdTokenResult: async () => ({ claims: {} }) }
    await s.actualizarMiNombreEnVinculos()
    expect(f.escrituras).toEqual([])
  })
})

describe('acceso de quien está en una lista', () => {
  const entrada = (pro: string, oyenteUid: string | null = null) =>
    f.docs.set(`invitados/${pro}__ana.gil@gmail.com`, {
      profesionalUid: pro,
      correo: 'ana.gil@gmail.com',
      oyenteUid,
    })

  it('sin sesión o sin correo verificado: nada', async () => {
    entrada('lucia')
    expect(await s.activarMisAccesos()).toEqual([])
    f.usuario = { ...ANA, emailVerified: false }
    expect(await s.activarMisAccesos()).toEqual([])
    expect(f.escrituras).toEqual([])
  })

  it('en la lista: crea su vínculo (activo, con su nombre y correo) y anota su uid, a la vez', async () => {
    f.usuario = ANA
    entrada('lucia')
    expect(await s.activarMisAccesos()).toEqual(['lucia'])
    expect(ultimo('lote')).toEqual([
      ['set', 'vinculos/lucia_ana', {
        profesionalUid: 'lucia',
        oyenteUid: 'ana',
        estado: 'activo',
        creadoEn: 'HORA_SERVIDOR',
        oyenteNombre: 'Ana Gil',
        oyenteEmail: 'ana.gil@gmail.com',
      }],
      ['update', 'invitados/lucia__ana.gil@gmail.com', { oyenteUid: 'ana' }],
    ])
  })

  it('en un grupo: su vínculo lleva los mismos grupos que su entrada', async () => {
    f.usuario = ANA
    const FECHA = { segundos: 1 }
    f.docs.set('invitados/lucia__ana.gil@gmail.com', {
      profesionalUid: 'lucia', correo: 'ana.gil@gmail.com', oyenteUid: null,
      grupos: ['g1'], gruposDesde: { g1: FECHA },
    })
    await s.activarMisAccesos()
    expect(ultimo('lote')[0][2]).toMatchObject({ grupos: ['g1'], gruposDesde: { g1: FECHA } })
  })

  it('le quitaron y le han vuelto a añadir: reactiva su vínculo (recupera lo suyo) con los grupos de su entrada nueva', async () => {
    f.usuario = ANA
    entrada('lucia')
    f.docs.set('vinculos/lucia_ana', { estado: 'inactivo', grupos: ['viejo'], creadoEn: 'ANTES' })
    expect(await s.activarMisAccesos()).toEqual(['lucia'])
    expect(ultimo('lote')).toEqual([
      ['update', 'vinculos/lucia_ana', {
        estado: 'activo',
        estadoCambiadoEn: 'HORA_SERVIDOR',
        oyenteNombre: 'Ana Gil',
        grupos: [],
        gruposDesde: {},
      }],
      ['update', 'invitados/lucia__ana.gil@gmail.com', { oyenteUid: 'ana' }],
    ])
  })

  it('ya con acceso: no se repite (ni sale el aviso otra vez)', async () => {
    f.usuario = ANA
    entrada('lucia', 'ana')
    f.docs.set('vinculos/lucia_ana', { estado: 'activo' })
    expect(await s.activarMisAccesos()).toEqual([])
    expect(f.escrituras).toEqual([])
  })

  it('en varias listas: acceso a todas', async () => {
    f.usuario = ANA
    entrada('lucia')
    entrada('marta')
    expect((await s.activarMisAccesos()).sort()).toEqual(['lucia', 'marta'])
  })

  it('en ninguna lista: nada, y sin error', async () => {
    f.usuario = ANA
    expect(await s.activarMisAccesos()).toEqual([])
    expect(f.escrituras).toEqual([])
  })

  it('si las reglas lo rechazan (le acaban de quitar): sin acceso y sin error', async () => {
    f.usuario = ANA
    entrada('lucia')
    f.fallarLote = true
    expect(await s.activarMisAccesos()).toEqual([])
  })

  it('su vínculo con el profesional del enlace', async () => {
    expect(await s.leerVinculo('lucia', 'ana')).toBeNull()
    f.docs.set('vinculos/lucia_ana', { estado: 'activo' })
    expect(await s.leerVinculo('lucia', 'ana')).toBe('activo')
    f.docs.set('vinculos/lucia_ana', { estado: 'pausado' })
    expect(await s.leerVinculo('lucia', 'ana')).toBe('pausado')
    // Inactivo (ya no está en su lista): como si no tuviera vínculo.
    f.docs.set('vinculos/lucia_ana', { estado: 'inactivo' })
    expect(await s.leerVinculo('lucia', 'ana')).toBeNull()
  })

  it('enlace inactivo: la copia pública no existe', async () => {
    expect(await s.leerEnlacePublico('lucia-Ab3dE5fG7hJ9kL1mN2pQ')).toBeNull()
  })
})
