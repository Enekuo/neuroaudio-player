// Tests de las reglas (adoptadas en reglas/ y en la raíz) del enlace de
// invitación y de la lista de correos del profesional: el enlace y su copia
// pública (también sin sesión), la lista (solo la escribe y la lee su
// profesional; cada persona solo ve lo suyo), el acceso al momento de quien
// está en la lista, quitar un correo (sin dejar vínculo), el límite y la
// foto de la página de invitación en Storage. En los dos modos. Necesitan
// los emuladores (y Java):
//   npm run test:reglas
import { readFileSync } from 'node:fs'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore'
import { deleteObject, getBytes, listAll, ref, uploadBytes } from 'firebase/storage'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { MODOS, sembrarCuentasProfesionales } from './modos'

const PRO = 'profesional-a'
const OTRO_PRO = 'profesional-b'
const ANA = 'oyente-ana' // su correo, en la lista de PRO
const LUIS = 'oyente-luis' // su correo, no está en ninguna lista
const TOKEN = 'lucia-Ab3dE5fG7hJ9kL1mN2pQ'
const TOKEN_NUEVO = 'lucia-Zz9yX8wV7uT6sR5qP4oN'
const GENERAL = 'audio-general'
const ARCHIVO = `audiosPro/${PRO}/${GENERAL}/archivo`

// La cuenta de Google de cada persona. El correo de Ana, con mayúsculas:
// se compara sin distinguirlas.
const CUENTAS: Record<string, { email: string; name: string }> = {
  [ANA]: { email: 'Ana.Gil@Gmail.com', name: 'Ana Gil' },
  [LUIS]: { email: 'luis@gmail.com', name: 'Luis Mora' },
  [OTRO_PRO]: { email: 'marta@gmail.com', name: 'Marta Sanz' },
  [PRO]: { email: 'lucia@gmail.com', name: 'Lucía Pérez' },
}
const CORREO_ANA = 'ana.gil@gmail.com'
const entrada = (correo: string, pro = PRO) => `invitados/${pro}__${correo}`
const vinculo = (oyente: string, pro = PRO) => `vinculos/${pro}_${oyente}`

const IMAGEN = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50,
])
const WEBP = { contentType: 'image/webp' }

let env: RulesTestEnvironment

const datosEnlace = (pro: string, extra: Record<string, unknown> = {}) => ({
  profesionalUid: pro,
  nombre: 'Lucía Pérez',
  frase: 'Hipnosis para dormir mejor',
  foto: null,
  creadoEn: serverTimestamp(),
  actualizadoEn: serverTimestamp(),
  ...extra,
})

describe.each(MODOS)('modo «$nombre»', (modo) => {
  beforeAll(async () => {
    env = await initializeTestEnvironment({
      projectId: 'demo-neuroaudio',
      firestore: { rules: readFileSync(modo.firestore, 'utf8') },
      storage: { rules: readFileSync(modo.storage, 'utf8') },
    })
  })

  afterAll(async () => {
    await env.cleanup()
  })

  /** Pone el documento tal cual, sin pasar por las reglas. */
  const sembrar = (ruta: string, datos: Record<string, unknown>) =>
    env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), ruta), datos))

  beforeEach(async () => {
    await env.clearFirestore()
    await env.clearStorage()
    await sembrarCuentasProfesionales(env)
    const ahora = Timestamp.now()
    for (const uid of [ANA, LUIS]) await sembrar(`users/${uid}`, { tipoCuenta: 'oyente' })
    // El enlace de PRO, con un correo en su lista: el de Ana.
    await sembrar(`invitaciones/${PRO}`, {
      token: TOKEN,
      creadoEn: ahora,
      invitados: 1,
      ultimoCorreo: CORREO_ANA,
    })
    await sembrar(`enlacesInvitacion/${TOKEN}`, {
      ...datosEnlace(PRO),
      creadoEn: ahora,
      actualizadoEn: ahora,
    })
    await sembrar(entrada(CORREO_ANA), {
      profesionalUid: PRO,
      correo: CORREO_ANA,
      oyenteUid: null,
      creadoEn: ahora,
    })
    await sembrar(`invitaciones/${OTRO_PRO}`, { token: 'marta-Qq1wE2rT3yU4iO5pA6sD', creadoEn: ahora })
    await sembrar(`perfilesProfesionales/${PRO}`, { nombre: 'Lucía Pérez' })
    await sembrar(`audiosProfesional/${GENERAL}`, {
      profesionalUid: PRO,
      titulo: 'Respirar',
      descripcion: '',
      estado: 'publicado',
      tipo: 'general',
      destinatarioUid: null,
      archivo: ARCHIVO,
      duracionSegundos: 600,
      tamanoBytes: 1000,
      contieneSalud: false,
      orden: 0,
      creadoEn: ahora,
      actualizadoEn: ahora,
    })
    await env.withSecurityRulesDisabled((ctx) =>
      uploadBytes(ref(ctx.storage(), ARCHIVO), new Uint8Array([1, 2, 3]), {
        contentType: 'audio/mpeg',
      }),
    )
  })

  const contexto = (uid: string, verificado = true) =>
    env.authenticatedContext(uid, {
      email: CUENTAS[uid]?.email ?? `${uid}@gmail.com`,
      email_verified: verificado,
      name: CUENTAS[uid]?.name ?? uid,
    })
  const como = (uid: string, verificado = true) => contexto(uid, verificado).firestore()
  const sinSesion = () => env.unauthenticatedContext().firestore()

  /** Lo que hace la app al entrar Ana: su vínculo y su uid en la entrada, a la vez. */
  const entrar = (
    uid: string,
    {
      pro = PRO,
      correo = CORREO_ANA,
      anotar = true,
      crear = true,
      verificado = true,
      extra = {} as Record<string, unknown>,
    } = {},
  ) => {
    const db = como(uid, verificado)
    const lote = writeBatch(db)
    if (crear)
      lote.set(doc(db, vinculo(uid, pro)), {
        profesionalUid: pro,
        oyenteUid: uid,
        estado: 'activo',
        creadoEn: serverTimestamp(),
        oyenteNombre: CUENTAS[uid]?.name ?? uid,
        oyenteEmail: correo,
        ...extra,
      })
    if (anotar) lote.update(doc(db, entrada(correo, pro)), { oyenteUid: uid })
    return lote.commit()
  }

  /** Lo que hace la app al añadir un correo: la entrada y la cuenta, a la vez. */
  const anadir = (
    db: Firestore,
    correo: string,
    { cuenta = 2, ultimo = correo, extra = {} as Record<string, unknown>, id = entrada(correo) } = {},
  ) => {
    const lote = writeBatch(db)
    lote.set(doc(db, id), {
      profesionalUid: PRO,
      correo,
      oyenteUid: null,
      creadoEn: serverTimestamp(),
      ...extra,
    })
    lote.update(doc(db, `invitaciones/${PRO}`), { invitados: cuenta, ultimoCorreo: ultimo })
    return lote.commit()
  }

  /** Lo que hace la app al quitar un correo: entrada, vínculo (si lo hay) y cuenta. */
  const quitar = (
    db: Firestore,
    correo: string,
    { oyente = null as string | null, cuenta = 0, conVinculo = true } = {},
  ) => {
    const lote = writeBatch(db)
    lote.delete(doc(db, entrada(correo)))
    if (oyente && conVinculo) lote.delete(doc(db, vinculo(oyente)))
    lote.update(doc(db, `invitaciones/${PRO}`), { invitados: cuenta, ultimoCorreo: correo })
    return lote.commit()
  }

  describe('el enlace de cada profesional', () => {
    const crearPrimero = (db: Firestore, pro: string, token: string, extra = {}) => {
      const lote = writeBatch(db)
      lote.set(doc(db, 'invitaciones', pro), { token, creadoEn: serverTimestamp(), ...extra })
      lote.set(doc(db, 'enlacesInvitacion', token), datosEnlace(pro))
      return lote.commit()
    }

    beforeEach(async () => {
      await env.withSecurityRulesDisabled(async (ctx) => {
        await deleteDoc(doc(ctx.firestore(), 'invitaciones', PRO))
        await deleteDoc(doc(ctx.firestore(), 'enlacesInvitacion', TOKEN))
      })
    })

    it('enlace nuevo: su token y su copia, a la vez (con la cuenta a cero o sin ella)', async () => {
      await assertSucceeds(crearPrimero(como(PRO), PRO, TOKEN))
    })

    it('con la cuenta a cero, también', async () => {
      await assertSucceeds(
        crearPrimero(como(PRO), PRO, TOKEN, { invitados: 0, ultimoCorreo: null }),
      )
    })

    it('no puede empezar con correos ya contados', async () => {
      await assertFails(crearPrimero(como(PRO), PRO, TOKEN, { invitados: 5 }))
    })

    it('no se crea uno sin el otro', async () => {
      const db = como(PRO)
      await assertFails(
        setDoc(doc(db, 'invitaciones', PRO), { token: TOKEN, creadoEn: serverTimestamp() }),
      )
      await assertFails(setDoc(doc(db, 'enlacesInvitacion', TOKEN), datosEnlace(PRO)))
    })

    it('token adivinable o con otro formato: no', async () => {
      for (const token of ['lucia', 'lucia-123', 'LUCIA-Ab3dE5fG7hJ9kL1mN2pQ', 'lucia_Ab3dE5fG7hJ9kL1mN2pQ'])
        await assertFails(crearPrimero(como(PRO), PRO, token))
    })

    it('una cuenta de oyente no puede crear enlaces', async () => {
      await assertFails(crearPrimero(como(ANA), ANA, 'ana-Ab3dE5fG7hJ9kL1mN2pQ'))
    })
  })

  describe('la copia pública (página /i/{token})', () => {
    it('se lee sin sesión conociendo el token; listar, nunca', async () => {
      await assertSucceeds(getDoc(doc(sinSesion(), 'enlacesInvitacion', TOKEN)))
      await assertFails(getDocs(collection(sinSesion(), 'enlacesInvitacion')))
      await assertFails(getDocs(collection(como(LUIS), 'enlacesInvitacion')))
    })

    it('el token y la cuenta de correos solo los lee su profesional', async () => {
      await assertSucceeds(getDoc(doc(como(PRO), 'invitaciones', PRO)))
      await assertFails(getDoc(doc(como(ANA), 'invitaciones', PRO)))
      await assertFails(getDoc(doc(sinSesion(), 'invitaciones', PRO)))
    })

    it('su profesional la actualiza; nadie más', async () => {
      const cambio = { nombre: 'Lucía P.', frase: 'Otra', foto: 'f1', actualizadoEn: serverTimestamp() }
      await assertSucceeds(updateDoc(doc(como(PRO), 'enlacesInvitacion', TOKEN), cambio))
      await assertFails(updateDoc(doc(como(OTRO_PRO), 'enlacesInvitacion', TOKEN), cambio))
    })
  })

  describe('cambiar el enlace', () => {
    const cambiar = (db: Firestore, borrarViejo = true) => {
      const lote = writeBatch(db)
      lote.update(doc(db, 'invitaciones', PRO), { token: TOKEN_NUEVO, creadoEn: serverTimestamp() })
      if (borrarViejo) lote.delete(doc(db, 'enlacesInvitacion', TOKEN))
      lote.set(doc(db, 'enlacesInvitacion', TOKEN_NUEVO), datosEnlace(PRO))
      return lote.commit()
    }

    it('el viejo se borra y el nuevo se crea a la vez; la lista no cambia', async () => {
      await assertSucceeds(cambiar(como(PRO)))
      let invitados: unknown
      await env.withSecurityRulesDisabled(async (ctx) => {
        invitados = (await getDoc(doc(ctx.firestore(), 'invitaciones', PRO))).data()?.invitados
      })
      if (invitados !== 1) throw new Error('la cuenta de correos ha cambiado')
    })

    it('sin borrar el viejo, no; ni lo cambia otro profesional', async () => {
      await assertFails(cambiar(como(PRO), false))
      await assertFails(cambiar(como(OTRO_PRO)))
    })

    it('al cambiar el enlace no se puede tocar la cuenta de correos', async () => {
      const db = como(PRO)
      const lote = writeBatch(db)
      lote.update(doc(db, 'invitaciones', PRO), {
        token: TOKEN_NUEVO,
        creadoEn: serverTimestamp(),
        invitados: 0,
      })
      lote.delete(doc(db, 'enlacesInvitacion', TOKEN))
      lote.set(doc(db, 'enlacesInvitacion', TOKEN_NUEVO), datosEnlace(PRO))
      await assertFails(lote.commit())
    })
  })

  describe('añadir correos a la lista', () => {
    it('el profesional añade un correo y lo cuenta, a la vez', async () => {
      await assertSucceeds(anadir(como(PRO), 'luis@gmail.com'))
    })

    it('sin contarlo, contándolo mal o con otro correo en la cuenta: no', async () => {
      const db = como(PRO)
      await assertFails(setDoc(doc(db, entrada('luis@gmail.com')), {
        profesionalUid: PRO, correo: 'luis@gmail.com', oyenteUid: null, creadoEn: serverTimestamp(),
      }))
      await assertFails(anadir(db, 'luis@gmail.com', { cuenta: 3 }))
      await assertFails(anadir(db, 'luis@gmail.com', { ultimo: 'otro@gmail.com' }))
    })

    it('la cuenta no se puede cambiar sola (ni para arriba ni para abajo)', async () => {
      const db = como(PRO)
      await assertFails(updateDoc(doc(db, 'invitaciones', PRO), { invitados: 2, ultimoCorreo: 'x@gmail.com' }))
      await assertFails(updateDoc(doc(db, 'invitaciones', PRO), { invitados: 0, ultimoCorreo: CORREO_ANA }))
    })

    it('en minúsculas, con formato de correo y con su id', async () => {
      const db = como(PRO)
      await assertFails(anadir(db, 'Luis@Gmail.com'))
      await assertFails(anadir(db, 'luis-sin-arroba'))
      await assertFails(anadir(db, 'luis@gmail.com', { id: entrada('otro@gmail.com') }))
      await assertFails(anadir(db, 'luis@gmail.com', { extra: { oyenteUid: LUIS } }))
      await assertFails(anadir(db, 'luis@gmail.com', { extra: { nota: 'x' } }))
    })

    it('un correo que ya está no se puede añadir otra vez (no se pisa)', async () => {
      await assertFails(anadir(como(PRO), CORREO_ANA))
    })

    it('nadie añade correos a la lista de otro', async () => {
      await assertFails(anadir(como(OTRO_PRO), 'luis@gmail.com'))
      await assertFails(anadir(como(ANA), 'luis@gmail.com'))
    })

    it('como mucho 500 correos', async () => {
      await sembrar(`invitaciones/${PRO}`, { token: TOKEN, creadoEn: Timestamp.now(), invitados: 499, ultimoCorreo: 'x@gmail.com' })
      await assertSucceeds(anadir(como(PRO), 'luis@gmail.com', { cuenta: 500 }))
      await assertFails(anadir(como(PRO), 'otro@gmail.com', { cuenta: 501 }))
    })
  })

  describe('leer la lista', () => {
    it('el profesional lee la suya entera; nadie la de otro', async () => {
      await assertSucceeds(getDocs(query(collection(como(PRO), 'invitados'), where('profesionalUid', '==', PRO))))
      await assertFails(getDocs(query(collection(como(OTRO_PRO), 'invitados'), where('profesionalUid', '==', PRO))))
    })

    it('cada persona solo ve las entradas con su correo (sin distinguir mayúsculas)', async () => {
      await assertSucceeds(getDocs(query(collection(como(ANA), 'invitados'), where('correo', '==', CORREO_ANA))))
      await assertSucceeds(getDoc(doc(como(ANA), entrada(CORREO_ANA))))
      await assertFails(getDocs(query(collection(como(ANA), 'invitados'), where('profesionalUid', '==', PRO))))
      await assertFails(getDocs(collection(como(ANA), 'invitados')))
      await assertFails(getDoc(doc(como(LUIS), entrada(CORREO_ANA))))
    })

    it('con el correo sin verificar o sin sesión, nada', async () => {
      await assertFails(getDocs(query(collection(como(ANA, false), 'invitados'), where('correo', '==', CORREO_ANA))))
      await assertFails(getDocs(query(collection(sinSesion(), 'invitados'), where('correo', '==', CORREO_ANA))))
    })
  })

  describe('acceso de quien está en la lista', () => {
    it('al entrar crea su vínculo y anota su uid, a la vez; desde ese momento ve el contenido', async () => {
      const antes = getDoc(doc(como(ANA), 'perfilesProfesionales', PRO))
      if (modo.todos) await assertSucceeds(antes)
      else await assertFails(antes)
      await assertFails(getDoc(doc(como(ANA), 'audiosProfesional', GENERAL)))
      await assertFails(getBytes(ref(contexto(ANA).storage(), ARCHIVO)))

      await assertSucceeds(entrar(ANA))

      await assertSucceeds(getDoc(doc(como(ANA), 'perfilesProfesionales', PRO)))
      await assertSucceeds(getDoc(doc(como(ANA), 'audiosProfesional', GENERAL)))
      await assertSucceeds(getBytes(ref(contexto(ANA).storage(), ARCHIVO)))
    })

    it('quien no está en la lista no puede crearse un vínculo (y sigue sin errores como oyente)', async () => {
      await assertFails(entrar(LUIS, { correo: 'luis@gmail.com' }))
      await assertFails(entrar(LUIS, { correo: 'luis@gmail.com', anotar: false }))
      await assertSucceeds(getDocs(query(collection(como(LUIS), 'invitados'), where('correo', '==', 'luis@gmail.com'))))
    })

    it('nadie usa la entrada de otro correo', async () => {
      await assertFails(entrar(LUIS))
      await assertFails(entrar(LUIS, { anotar: false }))
    })

    it('con el correo sin verificar, no', async () => {
      await assertFails(entrar(ANA, { verificado: false }))
    })

    it('el vínculo y la entrada van juntos: uno sin el otro, no', async () => {
      await assertFails(entrar(ANA, { anotar: false }))
      await assertFails(entrar(ANA, { crear: false }))
    })

    it('el vínculo nace activo, con su correo y sin campos de más', async () => {
      for (const extra of [
        { estado: 'pausado' },
        { oyenteEmail: 'otro@gmail.com' },
        { audiosBiblioteca: ['x'] },
        { creadoEn: Timestamp.fromMillis(0) },
      ])
        await assertFails(entrar(ANA, { extra }))
    })

    it('el profesional no puede crearlo por ella, ni otro profesional', async () => {
      const db = como(PRO)
      await assertFails(
        setDoc(doc(db, vinculo(ANA)), {
          profesionalUid: PRO,
          oyenteUid: ANA,
          estado: 'activo',
          creadoEn: serverTimestamp(),
          oyenteNombre: 'Ana Gil',
          oyenteEmail: CORREO_ANA,
        }),
      )
      await assertFails(entrar(ANA, { pro: OTRO_PRO }))
    })

    it('en la entrada solo se anota su propio uid', async () => {
      await assertFails(updateDoc(doc(como(ANA), entrada(CORREO_ANA)), { correo: 'otro@gmail.com' }))
      await assertFails(updateDoc(doc(como(PRO), entrada(CORREO_ANA)), { oyenteUid: ANA }))
    })

    it('la persona no se pausa, no se reanuda ni se borra el vínculo', async () => {
      await entrar(ANA)
      await assertFails(updateDoc(doc(como(ANA), vinculo(ANA)), { estado: 'pausado', estadoCambiadoEn: serverTimestamp() }))
      await assertFails(deleteDoc(doc(como(ANA), vinculo(ANA))))
    })
  })

  describe('quitar correos de la lista', () => {
    it('si aún no ha entrado: la entrada y la cuenta, a la vez', async () => {
      await assertSucceeds(quitar(como(PRO), CORREO_ANA))
    })

    it('si ya entró: su vínculo se borra en la misma escritura y pierde el acceso al momento', async () => {
      await entrar(ANA)
      await assertFails(quitar(como(PRO), CORREO_ANA, { oyente: ANA, conVinculo: false }))
      await assertSucceeds(quitar(como(PRO), CORREO_ANA, { oyente: ANA }))
      await assertFails(getDoc(doc(como(ANA), 'audiosProfesional', GENERAL)))
      await assertFails(getBytes(ref(contexto(ANA).storage(), ARCHIVO)))
      const perfil = getDoc(doc(como(ANA), 'perfilesProfesionales', PRO))
      if (modo.todos) await assertSucceeds(perfil)
      else await assertFails(perfil)
    })

    it('también si estaba en pausa', async () => {
      await entrar(ANA)
      await updateDoc(doc(como(PRO), vinculo(ANA)), { estado: 'pausado', estadoCambiadoEn: serverTimestamp() })
      await assertSucceeds(quitar(como(PRO), CORREO_ANA, { oyente: ANA }))
    })

    it('el vínculo no se borra mientras su correo siga en la lista', async () => {
      await entrar(ANA)
      await assertFails(deleteDoc(doc(como(PRO), vinculo(ANA))))
    })

    it('sin descontarlo, no; ni lo quita otro profesional o la propia persona', async () => {
      await assertFails(deleteDoc(doc(como(PRO), entrada(CORREO_ANA))))
      await assertFails(quitar(como(OTRO_PRO), CORREO_ANA))
      await assertFails(quitar(como(ANA), CORREO_ANA))
    })

    it('si lo vuelve a añadir, recupera el acceso al entrar', async () => {
      await entrar(ANA)
      await quitar(como(PRO), CORREO_ANA, { oyente: ANA })
      await assertFails(entrar(ANA))
      await assertSucceeds(anadir(como(PRO), CORREO_ANA, { cuenta: 1 }))
      await assertSucceeds(entrar(ANA))
      await assertSucceeds(getDoc(doc(como(ANA), 'audiosProfesional', GENERAL)))
    })
  })

  describe('como lo hace la app: con transacción (leer y escribir)', () => {
    /** anadirInvitado: lee la cuenta y la entrada (que aún no existe) y escribe. */
    const anadirConTransaccion = (db: Firestore, correo: string) =>
      runTransaction(db, async (tx) => {
        const cuenta = doc(db, 'invitaciones', PRO)
        const nueva = doc(db, entrada(correo))
        const datos = await tx.get(cuenta)
        if ((await tx.get(nueva)).exists()) throw new Error('ya está')
        const n = (datos.data()?.invitados as number | undefined) ?? 0
        tx.set(nueva, { profesionalUid: PRO, correo, oyenteUid: null, creadoEn: serverTimestamp() })
        tx.update(cuenta, { invitados: n + 1, ultimoCorreo: correo })
      })

    /** quitarInvitado: lee la cuenta, la entrada y su vínculo (si tiene uid). */
    const quitarConTransaccion = (db: Firestore, correo: string) =>
      runTransaction(db, async (tx) => {
        const cuenta = doc(db, 'invitaciones', PRO)
        const actual = doc(db, entrada(correo))
        const datos = await tx.get(cuenta)
        const leida = await tx.get(actual)
        if (!leida.exists()) return
        const n = (datos.data()?.invitados as number | undefined) ?? 0
        const oyenteUid = leida.data()?.oyenteUid
        if (typeof oyenteUid === 'string') {
          const v = doc(db, vinculo(oyenteUid))
          if ((await tx.get(v)).exists()) tx.delete(v)
        }
        tx.delete(actual)
        tx.update(cuenta, { invitados: Math.max(0, n - 1), ultimoCorreo: correo })
      })

    it('añadir: también con la cuenta de un documento de antes (sin invitados ni ultimoCorreo)', async () => {
      await sembrar(`invitaciones/${PRO}`, { token: TOKEN, creadoEn: Timestamp.now() })
      await assertSucceeds(anadirConTransaccion(como(PRO), 'luis@gmail.com'))
    })

    it('el profesional comprueba una entrada suya que aún no existe; la de otro, no', async () => {
      await assertSucceeds(getDoc(doc(como(PRO), entrada('nadie@gmail.com'))))
      await assertFails(getDoc(doc(como(OTRO_PRO), entrada('nadie@gmail.com'))))
      await assertFails(getDoc(doc(como(LUIS), entrada('nadie@gmail.com'))))
    })

    it('quitar a quien ya entró: lee su vínculo y lo borra a la vez', async () => {
      await entrar(ANA)
      await assertSucceeds(quitarConTransaccion(como(PRO), CORREO_ANA))
      await assertFails(getDoc(doc(como(ANA), 'audiosProfesional', GENERAL)))
    })

    it('quitar una entrada con uid pero sin vínculo (borrado a mano): también', async () => {
      await sembrar(entrada(CORREO_ANA), {
        profesionalUid: PRO,
        correo: CORREO_ANA,
        oyenteUid: ANA,
        creadoEn: Timestamp.now(),
      })
      await assertSucceeds(quitarConTransaccion(como(PRO), CORREO_ANA))
    })

    it('el profesional comprueba un vínculo suyo que no existe; el de otro profesional, no', async () => {
      await assertSucceeds(getDoc(doc(como(PRO), vinculo('nadie'))))
      await assertFails(getDoc(doc(como(OTRO_PRO), vinculo('nadie'))))
    })
  })

  describe('el nombre del oyente en su vínculo', () => {
    /** Ana con otro nombre en su cuenta de Google (o sin nombre). */
    const anaCon = (name?: string) =>
      env
        .authenticatedContext(ANA, {
          email: CUENTAS[ANA].email,
          email_verified: true,
          ...(name === undefined ? {} : { name }),
        })
        .firestore()

    const crearCon = (db: Firestore, oyenteNombre: string) => {
      const lote = writeBatch(db)
      lote.set(doc(db, vinculo(ANA)), {
        profesionalUid: PRO,
        oyenteUid: ANA,
        estado: 'activo',
        creadoEn: serverTimestamp(),
        oyenteNombre,
        oyenteEmail: CORREO_ANA,
      })
      lote.update(doc(db, entrada(CORREO_ANA)), { oyenteUid: ANA })
      return lote.commit()
    }

    it('al crearlo, el nombre tiene que ser el de su cuenta de Google', async () => {
      await assertFails(crearCon(como(ANA), 'Otro Nombre'))
      await assertSucceeds(crearCon(como(ANA), 'Ana Gil'))
    })

    it('si su cuenta no tiene nombre, vale el que traiga', async () => {
      await assertSucceeds(crearCon(anaCon(), ''))
    })

    it('la persona pone el nombre actual de su cuenta (también en pausa)', async () => {
      await entrar(ANA)
      await assertSucceeds(updateDoc(doc(anaCon('Ana María Gil'), vinculo(ANA)), { oyenteNombre: 'Ana María Gil' }))
      await updateDoc(doc(como(PRO), vinculo(ANA)), { estado: 'pausado', estadoCambiadoEn: serverTimestamp() })
      await assertSucceeds(updateDoc(doc(anaCon('Ana G.'), vinculo(ANA)), { oyenteNombre: 'Ana G.' }))
    })

    it('solo el de su cuenta, no uno cualquiera; y sin nombre en la cuenta, nada', async () => {
      await entrar(ANA)
      await assertFails(updateDoc(doc(anaCon('Ana María Gil'), vinculo(ANA)), { oyenteNombre: 'Inventado' }))
      await assertFails(updateDoc(doc(anaCon(), vinculo(ANA)), { oyenteNombre: 'Ana' }))
    })

    it('la persona no puede tocar ningún otro campo de su vínculo', async () => {
      await entrar(ANA)
      const db = anaCon('Ana María Gil')
      for (const cambio of [
        { estado: 'pausado', estadoCambiadoEn: serverTimestamp() },
        { audiosBiblioteca: ['x'] },
        { oyenteEmail: 'otro@gmail.com' },
        { creadoEn: Timestamp.fromMillis(0) },
        { oyenteNombre: 'Ana María Gil', estado: 'pausado' },
        { oyenteNombre: 'Ana María Gil', audiosBiblioteca: ['x'] },
      ])
        await assertFails(updateDoc(doc(db, vinculo(ANA)), cambio))
    })

    it('nadie más cambia su nombre (ni otra persona ni su profesional)', async () => {
      await entrar(ANA)
      await assertFails(updateDoc(doc(como(LUIS), vinculo(ANA)), { oyenteNombre: 'Luis Mora' }))
      await assertFails(updateDoc(doc(como(PRO), vinculo(ANA)), { oyenteNombre: 'Lucía Pérez' }))
    })

    it('su profesional sigue pausando y actualizando audiosBiblioteca', async () => {
      await entrar(ANA)
      await assertSucceeds(updateDoc(doc(como(PRO), vinculo(ANA)), { audiosBiblioteca: ['a1'] }))
      await assertSucceeds(updateDoc(doc(como(PRO), vinculo(ANA)), { estado: 'pausado', estadoCambiadoEn: serverTimestamp() }))
    })
  })

  describe('la pausa sigue igual', () => {
    it('el profesional pausa y reanuda; en pausa no ve el contenido', async () => {
      await entrar(ANA)
      await assertSucceeds(updateDoc(doc(como(PRO), vinculo(ANA)), { estado: 'pausado', estadoCambiadoEn: serverTimestamp() }))
      await assertFails(getDoc(doc(como(ANA), 'audiosProfesional', GENERAL)))
      await assertSucceeds(updateDoc(doc(como(PRO), vinculo(ANA)), { estado: 'activo', estadoCambiadoEn: serverTimestamp() }))
      await assertSucceeds(getDoc(doc(como(ANA), 'audiosProfesional', GENERAL)))
    })
  })

  describe('ya no hay solicitudes', () => {
    it('la colección solicitudes no admite nada', async () => {
      const id = `${PRO}_${LUIS}`
      await assertFails(setDoc(doc(como(LUIS), 'solicitudes', id), { profesionalUid: PRO, oyenteUid: LUIS }))
      await assertFails(getDoc(doc(como(LUIS), 'solicitudes', id)))
      await assertFails(getDocs(query(collection(como(PRO), 'solicitudes'), where('profesionalUid', '==', PRO))))
    })
  })

  describe('foto de la página de invitación (Storage)', () => {
    const RUTA = `invitaciones/${TOKEN}/foto`
    const storageDe = (uid: string) => env.authenticatedContext(uid).storage()

    it('la sube su profesional; otro no', async () => {
      await assertSucceeds(uploadBytes(ref(storageDe(PRO), RUTA), IMAGEN, WEBP))
      await assertFails(uploadBytes(ref(storageDe(OTRO_PRO), RUTA), IMAGEN, WEBP))
    })

    it('se descarga sin sesión mientras el enlace está activo; listar, no; la borra su profesional', async () => {
      await uploadBytes(ref(storageDe(PRO), RUTA), IMAGEN, WEBP)
      const anonimo = env.unauthenticatedContext().storage()
      await assertSucceeds(getBytes(ref(anonimo, RUTA)))
      await assertFails(listAll(ref(anonimo, 'invitaciones')))
      await assertFails(deleteObject(ref(storageDe(OTRO_PRO), RUTA)))
      await assertSucceeds(deleteObject(ref(storageDe(PRO), RUTA)))
    })
  })
})
