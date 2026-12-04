// Tests de las reglas de los grupos (adoptadas desde la propuesta de la fase 2):
// «para quién» de listas y programas, acceso por grupos a los audios de la
// Biblioteca (Firestore y Storage), audios «Hecho para» una persona, nota de
// los envíos, personas inactivas y la marca «Nuevo» del oyente. En los dos
// modos. Necesitan los emuladores (y Java):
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
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore'
import { getBytes, ref, uploadBytes } from 'firebase/storage'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { MODOS, sembrarCuentasProfesionales } from './modos'

const PRO = 'profesional-a'
const OTRO_PRO = 'profesional-b'
const ANA = 'oyente-ana' // en el grupo G1
const LUIS = 'oyente-luis' // vinculado, sin grupos
const VERA = 'oyente-vera' // en G1, pero en pausa
const G1 = `${PRO}__grupo__AAAAAAAAAAAAAAAAAAA1`
const G2 = `${PRO}__grupo__AAAAAAAAAAAAAAAAAAA2`
const CORREO: Record<string, string> = {
  [ANA]: 'ana@gmail.com',
  [LUIS]: 'luis@gmail.com',
  [VERA]: 'vera@gmail.com',
}
const NOMBRE: Record<string, string> = {
  [ANA]: 'Ana Gil',
  [LUIS]: 'Luis Mora',
  [VERA]: 'Vera Ruiz',
}
const LISTA = `${PRO}__propia__1`
const PROGRAMA = 'programa-1'
const AUDIO_GRUPO = 'audio-grupo' // en la Biblioteca, para G1
const AUDIO_PERSONAL = 'audio-para-ana' // «Hecho para» Ana
const archivo = (id: string) => `bibliotecaPro/${PRO}/${id}/archivo`
const MP3 = new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0])

const entrada = (correo: string) => `invitados/${PRO}__${correo}`
const vinculo = (oyente: string) => `vinculos/${PRO}_${oyente}`

let env: RulesTestEnvironment

function audioBiblioteca(id: string, extra: Record<string, unknown> = {}) {
  return {
    profesionalUid: PRO,
    titulo: 'Respirar',
    descripcion: '',
    estado: 'publicado',
    tipo: 'biblioteca',
    destinatarioUid: null,
    archivo: archivo(id),
    duracionSegundos: 600,
    tamanoBytes: 1000,
    contieneSalud: false,
    orden: 0,
    creadoEn: serverTimestamp(),
    actualizadoEn: serverTimestamp(),
    ...extra,
  }
}

function lista(extra: Record<string, unknown> = {}) {
  return {
    profesionalUid: PRO,
    tipo: 'lista',
    titulo: 'Para dormir',
    descripcion: '',
    estado: 'publicado',
    plantillaId: null,
    imagen: null,
    audios: [AUDIO_GRUPO],
    creadoEn: serverTimestamp(),
    actualizadoEn: serverTimestamp(),
    ...extra,
  }
}

function programa(extra: Record<string, unknown> = {}) {
  return {
    profesionalUid: PRO,
    titulo: 'Siete días',
    descripcion: '',
    estado: 'publicado',
    apertura: 'libre',
    ritmo: 'diario',
    ritmoDias: null,
    para: 'algunos',
    grupos: [G1],
    pasos: [AUDIO_GRUPO],
    publicadoEn: serverTimestamp(),
    creadoEn: serverTimestamp(),
    actualizadoEn: serverTimestamp(),
    ...extra,
  }
}

const grupo = (extra: Record<string, unknown> = {}) => ({
  profesionalUid: PRO,
  nombre: 'Insomnio',
  descripcion: 'Clientes con problemas de sueño',
  color: 'morado',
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
  }, 120000)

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
    await sembrar(`invitaciones/${PRO}`, {
      token: 'lucia-Ab3dE5fG7hJ9kL1mN2pQ',
      creadoEn: ahora,
      invitados: 3,
      ultimoCorreo: CORREO[VERA],
    })
    for (const [uid, grupos, estado] of [
      [ANA, [G1], 'activo'],
      [LUIS, [], 'activo'],
      [VERA, [G1], 'pausado'],
    ] as const) {
      await sembrar(`users/${uid}`, { tipoCuenta: 'oyente' })
      await sembrar(entrada(CORREO[uid]), {
        profesionalUid: PRO,
        correo: CORREO[uid],
        oyenteUid: uid,
        creadoEn: ahora,
        grupos: [...grupos],
        gruposDesde: {},
      })
      await sembrar(vinculo(uid), {
        profesionalUid: PRO,
        oyenteUid: uid,
        estado,
        creadoEn: ahora,
        oyenteNombre: NOMBRE[uid],
        oyenteEmail: CORREO[uid],
        grupos: [...grupos],
        gruposDesde: {},
      })
    }
    await sembrar(`grupos/${G1}`, { ...grupo(), creadoEn: ahora, actualizadoEn: ahora })
    const fechas = { creadoEn: ahora, actualizadoEn: ahora }
    await sembrar(`audiosProfesional/${AUDIO_GRUPO}`, audioBiblioteca(AUDIO_GRUPO, { ...fechas, grupos: [G1] }))
    await sembrar(`audiosProfesional/${AUDIO_PERSONAL}`, audioBiblioteca(AUDIO_PERSONAL, { ...fechas, hechoPara: ANA }))
    await env.withSecurityRulesDisabled(async (ctx) => {
      for (const id of [AUDIO_GRUPO, AUDIO_PERSONAL])
        await uploadBytes(ref(ctx.storage(), archivo(id)), MP3, { contentType: 'audio/mpeg' })
    })
  })

  const contexto = (uid: string) =>
    env.authenticatedContext(uid, {
      email: CORREO[uid] ?? `${uid}@gmail.com`,
      email_verified: true,
      name: NOMBRE[uid] ?? uid,
    })
  const como = (uid: string) => contexto(uid).firestore()
  const bajar = (uid: string, id: string) => getBytes(ref(contexto(uid).storage(), archivo(id)))

  describe('grupos: solo los ve y los escribe su profesional', () => {
    it('el profesional crea, cambia y borra sus grupos', async () => {
      const db = como(PRO)
      await assertSucceeds(setDoc(doc(db, 'grupos', G2), grupo({ nombre: 'Ansiedad', color: 'verde' })))
      await assertSucceeds(updateDoc(doc(db, 'grupos', G2), { nombre: 'Ansiedad leve', actualizadoEn: serverTimestamp() }))
      await assertSucceeds(getDoc(doc(db, 'grupos', G1)))
      await assertSucceeds(getDocs(query(collection(db, 'grupos'), where('profesionalUid', '==', PRO))))
      await assertSucceeds(deleteDoc(doc(db, 'grupos', G2)))
    })

    it('id con su uid y al azar; nombre, descripción y color válidos', async () => {
      const db = como(PRO)
      await assertFails(setDoc(doc(db, 'grupos', `${PRO}__grupo__1`), grupo()))
      await assertFails(setDoc(doc(db, 'grupos', `${OTRO_PRO}__grupo__AAAAAAAAAAAAAAAAAAA3`), grupo()))
      for (const extra of [
        { nombre: '' },
        { nombre: 'x'.repeat(61) },
        { descripcion: 'x'.repeat(301) },
        { color: 'fucsia' },
        { personas: [ANA] },
      ])
        await assertFails(setDoc(doc(db, 'grupos', G2), grupo(extra)))
    })

    it('ningún oyente ve un grupo (ni el suyo), ni otro profesional', async () => {
      await assertFails(getDoc(doc(como(ANA), 'grupos', G1)))
      await assertFails(getDocs(query(collection(como(ANA), 'grupos'), where('profesionalUid', '==', PRO))))
      await assertFails(getDoc(doc(como(OTRO_PRO), 'grupos', G1)))
      await assertFails(updateDoc(doc(como(OTRO_PRO), 'grupos', G1), { nombre: 'Mío', actualizadoEn: serverTimestamp() }))
      await assertFails(deleteDoc(doc(como(ANA), 'grupos', G1)))
    })
  })

  describe('quién está en cada grupo', () => {
    const cambiarGrupos = (db: Firestore, uid: string, grupos: string[], { entradaSi = true, vinculoSi = true } = {}) => {
      const lote = writeBatch(db)
      if (entradaSi) lote.update(doc(db, entrada(CORREO[uid])), { grupos, gruposDesde: {} })
      if (vinculoSi) lote.update(doc(db, vinculo(uid)), { grupos, gruposDesde: {} })
      return lote.commit()
    }

    it('el profesional cambia los grupos de alguien: su entrada y su vínculo, a la vez', async () => {
      await assertSucceeds(cambiarGrupos(como(PRO), LUIS, [G1, G2]))
      await assertFails(cambiarGrupos(como(PRO), LUIS, [G2], { vinculoSi: false }))
      await assertFails(cambiarGrupos(como(PRO), LUIS, [G2], { entradaSi: false }))
    })

    it('como mucho 10 grupos por persona, sin repetir', async () => {
      const once = Array.from({ length: 11 }, (_, i) => `${PRO}__grupo__AAAAAAAAAAAAAAAAAA${String(i).padStart(2, '0')}`)
      await assertFails(cambiarGrupos(como(PRO), LUIS, once))
      await assertFails(cambiarGrupos(como(PRO), LUIS, [G1, G1]))
      await assertSucceeds(cambiarGrupos(como(PRO), LUIS, once.slice(0, 10)))
    })

    it('al añadir un Gmail, ya con sus grupos', async () => {
      const db = como(PRO)
      const lote = writeBatch(db)
      lote.set(doc(db, entrada('nuevo@gmail.com')), {
        profesionalUid: PRO,
        correo: 'nuevo@gmail.com',
        oyenteUid: null,
        creadoEn: serverTimestamp(),
        grupos: [G1],
        gruposDesde: {},
      })
      lote.update(doc(db, `invitaciones/${PRO}`), { invitados: 4, ultimoCorreo: 'nuevo@gmail.com' })
      await assertSucceeds(lote.commit())
    })

    it('la persona no puede cambiarse de grupo, ni otro profesional', async () => {
      await assertFails(cambiarGrupos(como(LUIS), LUIS, [G1]))
      await assertFails(updateDoc(doc(como(LUIS), vinculo(LUIS)), { grupos: [G1] }))
      await assertFails(cambiarGrupos(como(OTRO_PRO), LUIS, [G1]))
    })

    it('al entrar, su vínculo lleva los grupos de su entrada (ni más ni menos)', async () => {
      await env.withSecurityRulesDisabled(async (ctx) => {
        await deleteDoc(doc(ctx.firestore(), vinculo(LUIS)))
        await setDoc(doc(ctx.firestore(), entrada(CORREO[LUIS])), {
          profesionalUid: PRO, correo: CORREO[LUIS], oyenteUid: null, creadoEn: Timestamp.now(), grupos: [G2], gruposDesde: {},
        })
      })
      const entrar = (grupos: string[]) => {
        const db = como(LUIS)
        const lote = writeBatch(db)
        lote.set(doc(db, vinculo(LUIS)), {
          profesionalUid: PRO, oyenteUid: LUIS, estado: 'activo', creadoEn: serverTimestamp(),
          oyenteNombre: NOMBRE[LUIS], oyenteEmail: CORREO[LUIS], grupos, gruposDesde: {},
        })
        lote.update(doc(db, entrada(CORREO[LUIS])), { oyenteUid: LUIS })
        return lote.commit()
      }
      await assertFails(entrar([G1, G2]))
      await assertSucceeds(entrar([G2]))
    })
  })

  describe('listas: para quién', () => {
    const leer = (uid: string) => getDoc(doc(como(uid), 'listasProfesional', LISTA))
    const ponerLista = (extra: Record<string, unknown>) =>
      sembrar(`listasProfesional/${LISTA}`, { ...lista(), creadoEn: Timestamp.now(), actualizadoEn: Timestamp.now(), ...extra })

    it('«para todos»: cualquier vinculado activo', async () => {
      await ponerLista({ para: 'todos' })
      await assertSucceeds(leer(LUIS))
      await assertFails(leer(VERA))
    })

    it('sin el campo «para» no la ve ningún oyente (las de antes se pasan a «para todos» antes)', async () => {
      await ponerLista({})
      await assertFails(leer(LUIS))
      await assertSucceeds(getDoc(doc(como(PRO), 'listasProfesional', LISTA)))
    })

    it('«para algunos» con un grupo: solo las personas de ese grupo (activas)', async () => {
      await ponerLista({ para: 'algunos', grupos: [G1] })
      await assertSucceeds(leer(ANA))
      await assertFails(leer(LUIS))
      await assertFails(leer(VERA))
    })

    it('«para algunos» con una persona (accesosLista): solo ella', async () => {
      await ponerLista({ para: 'algunos', grupos: [] })
      await assertFails(leer(LUIS))
      await assertSucceeds(
        setDoc(doc(como(PRO), 'accesosLista', `${LISTA}__${LUIS}`), {
          profesionalUid: PRO, listaId: LISTA, oyenteUid: LUIS, creadoEn: serverTimestamp(),
        }),
      )
      await assertSucceeds(leer(LUIS))
      await assertFails(leer(ANA))
      await assertSucceeds(getDocs(query(collection(como(LUIS), 'accesosLista'), where('oyenteUid', '==', LUIS))))
    })

    it('sin asignar: solo el profesional', async () => {
      await ponerLista({ para: null })
      await assertFails(leer(ANA))
      await assertFails(leer(LUIS))
      await assertSucceeds(getDoc(doc(como(PRO), 'listasProfesional', LISTA)))
    })

    it('el oyente pide las de todos y las de sus grupos por separado', async () => {
      await ponerLista({ para: 'algunos', grupos: [G1] })
      await sembrar(`listasProfesional/${PRO}__propia__2`, { ...lista({ para: 'todos' }), creadoEn: Timestamp.now(), actualizadoEn: Timestamp.now() })
      const base = () => [where('profesionalUid', '==', PRO), where('estado', '==', 'publicado')] as const
      await assertSucceeds(getDocs(query(collection(como(ANA), 'listasProfesional'), ...base(), where('para', '==', 'todos'))))
      await assertSucceeds(getDocs(query(collection(como(ANA), 'listasProfesional'), ...base(), where('grupos', 'array-contains-any', [G1]))))
      // Pedir las de un grupo que no es suyo, no (ni sin filtrar por «para»).
      await assertFails(getDocs(query(collection(como(LUIS), 'listasProfesional'), ...base(), where('grupos', 'array-contains-any', [G1]))))
      await assertFails(getDocs(query(collection(como(LUIS), 'listasProfesional'), ...base())))
    })

    it('el profesional decide para quién (y lo cambia); accesos solo en sus listas «para algunos» y con vínculo activo', async () => {
      const db = como(PRO)
      await assertSucceeds(setDoc(doc(db, 'listasProfesional', LISTA), lista({ para: 'algunos', grupos: [G1] })))
      await assertSucceeds(updateDoc(doc(db, 'listasProfesional', LISTA), { para: 'todos', grupos: [], actualizadoEn: serverTimestamp() }))
      await assertFails(updateDoc(doc(db, 'listasProfesional', LISTA), { para: 'ellos', actualizadoEn: serverTimestamp() }))
      // Lista «para todos»: no lleva accesos.
      await assertFails(setDoc(doc(db, 'accesosLista', `${LISTA}__${LUIS}`), { profesionalUid: PRO, listaId: LISTA, oyenteUid: LUIS, creadoEn: serverTimestamp() }))
      await updateDoc(doc(db, 'listasProfesional', LISTA), { para: 'algunos', actualizadoEn: serverTimestamp() })
      // Persona en pausa, o de otro profesional: no.
      await assertFails(setDoc(doc(db, 'accesosLista', `${LISTA}__${VERA}`), { profesionalUid: PRO, listaId: LISTA, oyenteUid: VERA, creadoEn: serverTimestamp() }))
      await assertFails(setDoc(doc(como(OTRO_PRO), 'accesosLista', `${LISTA}__${LUIS}`), { profesionalUid: OTRO_PRO, listaId: LISTA, oyenteUid: LUIS, creadoEn: serverTimestamp() }))
      await assertFails(setDoc(doc(como(LUIS), 'accesosLista', `${LISTA}__${LUIS}`), { profesionalUid: PRO, listaId: LISTA, oyenteUid: LUIS, creadoEn: serverTimestamp() }))
    })
  })

  describe('programas: para quién', () => {
    const leer = (uid: string) => getDoc(doc(como(uid), 'programasProfesional', PROGRAMA))
    const ponerPrograma = (extra: Record<string, unknown>) =>
      sembrar(`programasProfesional/${PROGRAMA}`, {
        ...programa(), publicadoEn: Timestamp.now(), creadoEn: Timestamp.now(), actualizadoEn: Timestamp.now(), ...extra,
      })

    it('«para algunos» con un grupo: las personas del grupo (activas)', async () => {
      await ponerPrograma({})
      await assertSucceeds(leer(ANA))
      await assertFails(leer(LUIS))
      await assertFails(leer(VERA))
    })

    it('los «para personas» de antes siguen igual (con su acceso)', async () => {
      await ponerPrograma({ para: 'personas', grupos: [] })
      await assertFails(leer(LUIS))
      await sembrar(`accesosPrograma/${PROGRAMA}__${LUIS}`, { profesionalUid: PRO, programaId: PROGRAMA, oyenteUid: LUIS, creadoEn: Timestamp.now() })
      await assertSucceeds(leer(LUIS))
    })

    it('el profesional cambia para quién es; los accesos valen en los «para algunos»', async () => {
      await ponerPrograma({ para: 'todos', grupos: [] })
      const db = como(PRO)
      await assertSucceeds(updateDoc(doc(db, 'programasProfesional', PROGRAMA), { para: 'algunos', grupos: [G1], actualizadoEn: serverTimestamp() }))
      await assertSucceeds(
        setDoc(doc(db, 'accesosPrograma', `${PROGRAMA}__${LUIS}`), {
          profesionalUid: PRO, programaId: PROGRAMA, oyenteUid: LUIS, creadoEn: serverTimestamp(),
        }),
      )
      await assertSucceeds(updateDoc(doc(db, 'programasProfesional', PROGRAMA), { para: null, grupos: [], actualizadoEn: serverTimestamp() }))
      await assertFails(leer(ANA))
    })
  })

  describe('audios de la Biblioteca para un grupo', () => {
    it('las personas del grupo (activas) lo leen y lo descargan; el resto, no', async () => {
      await assertSucceeds(getDoc(doc(como(ANA), 'audiosProfesional', AUDIO_GRUPO)))
      await assertSucceeds(bajar(ANA, AUDIO_GRUPO))
      await assertFails(getDoc(doc(como(LUIS), 'audiosProfesional', AUDIO_GRUPO)))
      await assertFails(bajar(LUIS, AUDIO_GRUPO))
      await assertFails(getDoc(doc(como(VERA), 'audiosProfesional', AUDIO_GRUPO)))
      await assertFails(bajar(VERA, AUDIO_GRUPO))
    })

    it('al quitarle el grupo al audio, deja de oírlo al momento', async () => {
      await assertSucceeds(updateDoc(doc(como(PRO), 'audiosProfesional', AUDIO_GRUPO), { grupos: [], actualizadoEn: serverTimestamp() }))
      await assertFails(getDoc(doc(como(ANA), 'audiosProfesional', AUDIO_GRUPO)))
      await assertFails(bajar(ANA, AUDIO_GRUPO))
    })

    it('al sacar a la persona del grupo, también', async () => {
      const db = como(PRO)
      const lote = writeBatch(db)
      lote.update(doc(db, entrada(CORREO[ANA])), { grupos: [], gruposDesde: {} })
      lote.update(doc(db, vinculo(ANA)), { grupos: [], gruposDesde: {} })
      await assertSucceeds(lote.commit())
      await assertFails(bajar(ANA, AUDIO_GRUPO))
    })

    it('solo el profesional pone los grupos de un audio; como mucho 30', async () => {
      await assertFails(updateDoc(doc(como(LUIS), 'audiosProfesional', AUDIO_GRUPO), { grupos: [G1, G2] }))
      const treintaYUno = Array.from({ length: 31 }, (_, i) => `${PRO}__grupo__AAAAAAAAAAAAAAAAAA${String(i).padStart(2, '0')}`)
      await assertFails(updateDoc(doc(como(PRO), 'audiosProfesional', AUDIO_GRUPO), { grupos: treintaYUno, actualizadoEn: serverTimestamp() }))
    })
  })

  describe('audios «Hecho para» una persona', () => {
    it('solo ella con un envío lo oye; nunca para nadie más', async () => {
      await assertFails(bajar(ANA, AUDIO_PERSONAL))
      const enviar = (db: Firestore, oyente: string) =>
        setDoc(doc(db, 'enviosAudio', `${AUDIO_PERSONAL}__${oyente}`), {
          profesionalUid: PRO, audioId: AUDIO_PERSONAL, oyenteUid: oyente, creadoEn: serverTimestamp(), nota: 'Escúchalo antes de dormir.',
        })
      await assertFails(enviar(como(PRO), LUIS))
      await assertSucceeds(enviar(como(PRO), ANA))
    })

    it('no puede ir a Audios, ni ser para todos, ni para grupos, ni cambiar de persona', async () => {
      const db = como(PRO)
      for (const extra of [
        { enAudios: true },
        { publicoEnAudios: true },
        { enProgramaPublico: true },
        { grupos: [G1] },
      ])
        await assertFails(updateDoc(doc(db, 'audiosProfesional', AUDIO_PERSONAL), { ...extra, actualizadoEn: serverTimestamp() }))
      await assertFails(updateDoc(doc(db, 'audiosProfesional', AUDIO_PERSONAL), { hechoPara: LUIS, actualizadoEn: serverTimestamp() }))
      await assertFails(
        setDoc(doc(db, 'audiosProfesional', `${AUDIO_PERSONAL}__general`), {
          ...audioBiblioteca(AUDIO_PERSONAL), tipo: 'general', deMisAudios: AUDIO_PERSONAL,
        }),
      )
    })

    it('se crea en la Biblioteca para una persona (sin grupos ni «para todos»)', async () => {
      await assertSucceeds(setDoc(doc(como(PRO), 'audiosProfesional', 'para-luis'), audioBiblioteca('para-luis', { hechoPara: LUIS })))
      await assertFails(setDoc(doc(como(PRO), 'audiosProfesional', 'para-luis-2'), audioBiblioteca('para-luis-2', { hechoPara: LUIS, grupos: [G1] })))
      // Solo en los de la Biblioteca.
      await assertFails(
        setDoc(doc(como(PRO), 'audiosProfesional', 'personal-viejo'), {
          ...audioBiblioteca('personal-viejo'), tipo: 'personal', destinatarioUid: LUIS,
          archivo: `audiosPro/${PRO}/personal-viejo/archivo`, hechoPara: LUIS,
        }),
      )
    })
  })

  describe('la nota de cada envío', () => {
    const ID = `${AUDIO_GRUPO}__${LUIS}`
    beforeEach(() =>
      sembrar(`enviosAudio/${ID}`, { profesionalUid: PRO, audioId: AUDIO_GRUPO, oyenteUid: LUIS, creadoEn: Timestamp.now() }),
    )

    it('el profesional la pone o la cambia después (como mucho 500 caracteres)', async () => {
      await assertSucceeds(updateDoc(doc(como(PRO), 'enviosAudio', ID), { nota: 'Para esta semana.', actualizadoEn: serverTimestamp() }))
      await assertFails(updateDoc(doc(como(PRO), 'enviosAudio', ID), { nota: 'x'.repeat(501), actualizadoEn: serverTimestamp() }))
    })

    it('solo la nota: nada más del envío, y nadie más', async () => {
      await assertFails(updateDoc(doc(como(PRO), 'enviosAudio', ID), { nota: 'Hola', oyenteUid: ANA, actualizadoEn: serverTimestamp() }))
      await assertFails(updateDoc(doc(como(LUIS), 'enviosAudio', ID), { nota: 'Hola', actualizadoEn: serverTimestamp() }))
      await assertFails(updateDoc(doc(como(OTRO_PRO), 'enviosAudio', ID), { nota: 'Hola', actualizadoEn: serverTimestamp() }))
    })

    it('al enviar, con nota o sin ella', async () => {
      const db = como(PRO)
      await assertSucceeds(setDoc(doc(db, 'enviosAudio', `${AUDIO_GRUPO}__${ANA}`), { profesionalUid: PRO, audioId: AUDIO_GRUPO, oyenteUid: ANA, creadoEn: serverTimestamp() }))
      await assertFails(setDoc(doc(db, 'enviosAudio', `${AUDIO_GRUPO}__${VERA}`), { profesionalUid: PRO, audioId: AUDIO_GRUPO, oyenteUid: VERA, creadoEn: serverTimestamp(), nota: 'x'.repeat(501) }))
    })
  })

  describe('personas inactivas', () => {
    /** Quitar a Ana de la lista: su entrada fuera y su vínculo inactivo, a la vez. */
    const quitar = (db: Firestore, { estado = 'inactivo' as string | null } = {}) => {
      const lote = writeBatch(db)
      lote.delete(doc(db, entrada(CORREO[ANA])))
      if (estado) lote.update(doc(db, vinculo(ANA)), { estado, estadoCambiadoEn: serverTimestamp() })
      lote.update(doc(db, `invitaciones/${PRO}`), { invitados: 2, ultimoCorreo: CORREO[ANA] })
      return lote.commit()
    }

    it('al quitarla de la lista, su vínculo pasa a inactivo a la vez (sin dejar acceso)', async () => {
      await assertFails(quitar(como(PRO), { estado: null }))
      await assertFails(quitar(como(PRO), { estado: 'pausado' }))
      await assertSucceeds(quitar(como(PRO)))
      await assertFails(getDoc(doc(como(ANA), 'audiosProfesional', AUDIO_GRUPO)))
      await assertFails(bajar(ANA, AUDIO_GRUPO))
    })

    it('el profesional no la pasa a inactiva mientras siga en la lista, ni la reactiva él', async () => {
      await assertFails(updateDoc(doc(como(PRO), vinculo(ANA)), { estado: 'inactivo', estadoCambiadoEn: serverTimestamp() }))
      await quitar(como(PRO))
      await assertFails(updateDoc(doc(como(PRO), vinculo(ANA)), { estado: 'activo', estadoCambiadoEn: serverTimestamp() }))
      await assertFails(updateDoc(doc(como(PRO), vinculo(ANA)), { grupos: [G2], gruposDesde: {} }))
    })

    it('si el profesional la vuelve a añadir, ella la reactiva al entrar (con los grupos de su entrada)', async () => {
      await quitar(como(PRO))
      const reactivar = (grupos: string[], conEntrada = true) => {
        const db = como(ANA)
        const lote = writeBatch(db)
        lote.update(doc(db, vinculo(ANA)), { estado: 'activo', estadoCambiadoEn: serverTimestamp(), grupos, gruposDesde: {} })
        if (conEntrada) lote.update(doc(db, entrada(CORREO[ANA])), { oyenteUid: ANA })
        return lote.commit()
      }
      // Sin estar en la lista, no.
      await assertFails(reactivar([G1], false))
      const pro = como(PRO)
      const lote = writeBatch(pro)
      lote.set(doc(pro, entrada(CORREO[ANA])), {
        profesionalUid: PRO, correo: CORREO[ANA], oyenteUid: null, creadoEn: serverTimestamp(), grupos: [G2], gruposDesde: {},
      })
      lote.update(doc(pro, `invitaciones/${PRO}`), { invitados: 3, ultimoCorreo: CORREO[ANA] })
      await assertSucceeds(lote.commit())
      await assertFails(reactivar([G1]))
      await assertSucceeds(reactivar([G2]))
    })

    it('mientras está inactiva no ve nada, ni lo personal', async () => {
      await sembrar(`enviosAudio/${AUDIO_PERSONAL}__${ANA}`, { profesionalUid: PRO, audioId: AUDIO_PERSONAL, oyenteUid: ANA, creadoEn: Timestamp.now() })
      await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), vinculo(ANA)), { audiosBiblioteca: [AUDIO_PERSONAL] }))
      await assertSucceeds(bajar(ANA, AUDIO_PERSONAL))
      await quitar(como(PRO))
      await assertFails(bajar(ANA, AUDIO_PERSONAL))
      await assertFails(getDoc(doc(como(ANA), 'audiosProfesional', AUDIO_PERSONAL)))
    })

    it('«Eliminar sus audios»: el profesional la borra del todo (vínculo, sus audios, envíos y nota)', async () => {
      await quitar(como(PRO))
      await sembrar(`enviosAudio/${AUDIO_PERSONAL}__${ANA}`, { profesionalUid: PRO, audioId: AUDIO_PERSONAL, oyenteUid: ANA, creadoEn: Timestamp.now() })
      await sembrar(`notasPrivadas/${PRO}/oyentes/${ANA}`, { texto: 'Nota', actualizadoEn: Timestamp.now() })
      const db = como(PRO)
      const lote = writeBatch(db)
      lote.delete(doc(db, `enviosAudio/${AUDIO_PERSONAL}__${ANA}`))
      lote.delete(doc(db, 'audiosProfesional', AUDIO_PERSONAL))
      lote.delete(doc(db, `notasPrivadas/${PRO}/oyentes/${ANA}`))
      lote.delete(doc(db, vinculo(ANA)))
      await assertSucceeds(lote.commit())
    })
  })

  describe('la marca «Nuevo»: solo la ve el oyente', () => {
    const marcas = (uid: string) => doc(como(uid), 'marcasOyente', uid)

    it('el oyente la escribe y la lee', async () => {
      await assertSucceeds(setDoc(marcas(ANA), { escuchados: { [AUDIO_PERSONAL]: true }, actualizadoEn: serverTimestamp() }))
      await assertSucceeds(getDoc(marcas(ANA)))
    })

    it('su profesional, otra persona o sin sesión: nada', async () => {
      await sembrar(`marcasOyente/${ANA}`, { escuchados: {}, actualizadoEn: Timestamp.now() })
      await assertFails(getDoc(doc(como(PRO), 'marcasOyente', ANA)))
      await assertFails(getDoc(doc(como(LUIS), 'marcasOyente', ANA)))
      await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'marcasOyente', ANA)))
      await assertFails(setDoc(doc(como(PRO), 'marcasOyente', ANA), { escuchados: {}, actualizadoEn: serverTimestamp() }))
    })

    it('como mucho 1000 marcas y sin campos de más', async () => {
      const mil = Object.fromEntries(Array.from({ length: 1001 }, (_, i) => [`a${i}`, true]))
      await assertFails(setDoc(marcas(ANA), { escuchados: mil, actualizadoEn: serverTimestamp() }))
      await assertFails(setDoc(marcas(ANA), { escuchados: {}, profesional: PRO, actualizadoEn: serverTimestamp() }))
    })
  })

  describe('lo personal del vínculo: hasta 500 audios', () => {
    it('500 sí; 501 no', async () => {
      const ids = Array.from({ length: 501 }, (_, i) => `a${i}`)
      await assertSucceeds(updateDoc(doc(como(PRO), vinculo(LUIS)), { audiosBiblioteca: ids.slice(0, 500) }))
      await assertFails(updateDoc(doc(como(PRO), vinculo(LUIS)), { audiosBiblioteca: ids }))
    })
  })
})
