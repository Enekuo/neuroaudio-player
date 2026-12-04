// Fase 5: «Para una persona», contra las reglas adoptadas
// y en los dos modos, con las escrituras de la app (paraUnaPersonaService):
// subir un audio «Hecho para» una persona y enviárselo con nota, cambiar la
// nota, quitárselo y «Eliminar sus audios» de una persona inactiva.
// Necesitan los emuladores (y Java):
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
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore'
import { getBytes, ref, uploadBytes } from 'firebase/storage'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { MODOS, sembrarCuentasProfesionales } from './modos'

const PRO = 'profesional-a'
const ANA = 'oyente-ana'
const LUIS = 'oyente-luis'
const ROSA = 'oyente-rosa' // inactiva (quitada de la lista)
const AUDIO = 'audio-para-ana'
const archivo = (id: string) => `bibliotecaPro/${PRO}/${id}/archivo`
const vinculo = (u: string) => `vinculos/${PRO}_${u}`
const MP3 = new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0])

let env: RulesTestEnvironment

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

  const sembrar = (ruta: string, datos: Record<string, unknown>) =>
    env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), ruta), datos))
  const ahora = Timestamp.now()

  const audioHechoPara = (extra: Record<string, unknown> = {}) => ({
    profesionalUid: PRO,
    titulo: 'Para ti, Ana',
    descripcion: '',
    estado: 'publicado',
    tipo: 'biblioteca',
    destinatarioUid: null,
    etiquetas: [],
    hechoPara: ANA,
    archivo: archivo(AUDIO),
    duracionSegundos: 600,
    tamanoBytes: 1000,
    contieneSalud: false,
    orden: 0,
    portada: 'defecto',
    portadaImagen: null,
    creadoEn: serverTimestamp(),
    actualizadoEn: serverTimestamp(),
    ...extra,
  })

  beforeEach(async () => {
    await env.clearFirestore()
    await env.clearStorage()
    await sembrarCuentasProfesionales(env)
    for (const [uid, estado] of [
      [ANA, 'activo'],
      [LUIS, 'activo'],
      [ROSA, 'inactivo'],
    ] as const) {
      await sembrar(vinculo(uid), {
        profesionalUid: PRO,
        oyenteUid: uid,
        estado,
        creadoEn: ahora,
        oyenteNombre: uid,
        oyenteEmail: `${uid}@gmail.com`,
      })
    }
    await env.withSecurityRulesDisabled((ctx) =>
      uploadBytes(ref(ctx.storage(), archivo(AUDIO)), MP3, { contentType: 'audio/mpeg' }),
    )
  })

  const contexto = (uid: string) => env.authenticatedContext(uid)
  const fs = (uid: string) => contexto(uid).firestore()

  /** enviarConNota: el envío con su nota y, a la vez, la lista de su vínculo. */
  const enviar = (destino: string, nota = 'Escúchalo antes de dormir') => {
    const db = fs(PRO)
    const lote = writeBatch(db)
    lote.set(doc(db, 'enviosAudio', `${AUDIO}__${destino}`), {
      profesionalUid: PRO,
      audioId: AUDIO,
      oyenteUid: destino,
      creadoEn: serverTimestamp(),
      nota,
      actualizadoEn: serverTimestamp(),
    })
    lote.update(doc(db, vinculo(destino)), { audiosBiblioteca: [AUDIO], listas: [] })
    return lote.commit()
  }

  it('subir un audio «Hecho para» Ana y enviárselo con nota: solo ella lo oye', async () => {
    await assertSucceeds(setDoc(doc(fs(PRO), 'audiosProfesional', AUDIO), audioHechoPara()))
    await assertSucceeds(enviar(ANA))
    await assertSucceeds(getDoc(doc(fs(ANA), 'audiosProfesional', AUDIO)))
    await assertSucceeds(getDoc(doc(fs(ANA), 'enviosAudio', `${AUDIO}__${ANA}`)))
    await assertSucceeds(getBytes(ref(contexto(ANA).storage(), archivo(AUDIO))))
    await assertFails(getDoc(doc(fs(LUIS), 'audiosProfesional', AUDIO)))
    await assertFails(getBytes(ref(contexto(LUIS).storage(), archivo(AUDIO))))
  })

  it('uno «Hecho para» Ana no se envía a otra persona, ni va a Audios ni a grupos', async () => {
    await sembrar(`audiosProfesional/${AUDIO}`, { ...audioHechoPara(), creadoEn: ahora, actualizadoEn: ahora })
    await assertFails(enviar(LUIS))
    await assertFails(
      updateDoc(doc(fs(PRO), 'audiosProfesional', AUDIO), {
        grupos: ['g1'],
        actualizadoEn: serverTimestamp(),
      }),
    )
    await assertFails(
      updateDoc(doc(fs(PRO), 'audiosProfesional', AUDIO), {
        enProgramaPublico: true,
        actualizadoEn: serverTimestamp(),
      }),
    )
  })

  it('la nota: hasta 500 caracteres; la cambia solo su profesional (y nada más del envío)', async () => {
    await sembrar(`audiosProfesional/${AUDIO}`, { ...audioHechoPara(), creadoEn: ahora, actualizadoEn: ahora })
    await assertFails(enviar(ANA, 'x'.repeat(501)))
    await assertSucceeds(enviar(ANA))
    const ruta = `enviosAudio/${AUDIO}__${ANA}`
    await assertSucceeds(updateDoc(doc(fs(PRO), ruta), { nota: 'Otra nota', actualizadoEn: serverTimestamp() }))
    await assertSucceeds(updateDoc(doc(fs(PRO), ruta), { nota: '', actualizadoEn: serverTimestamp() }))
    await assertFails(updateDoc(doc(fs(PRO), ruta), { nota: 'x'.repeat(501), actualizadoEn: serverTimestamp() }))
    await assertFails(updateDoc(doc(fs(PRO), ruta), { oyenteUid: LUIS, nota: 'a', actualizadoEn: serverTimestamp() }))
    await assertFails(updateDoc(doc(fs(ANA), ruta), { nota: 'Mía', actualizadoEn: serverTimestamp() }))
  })

  it('quitárselo: el envío y la lista de su vínculo a la vez; deja de oírlo al momento', async () => {
    await sembrar(`audiosProfesional/${AUDIO}`, { ...audioHechoPara(), creadoEn: ahora, actualizadoEn: ahora })
    await assertSucceeds(enviar(ANA))
    const db = fs(PRO)
    const lote = writeBatch(db)
    lote.delete(doc(db, 'enviosAudio', `${AUDIO}__${ANA}`))
    lote.update(doc(db, vinculo(ANA)), { audiosBiblioteca: [], listas: [] })
    await assertSucceeds(lote.commit())
    await assertFails(getBytes(ref(contexto(ANA).storage(), archivo(AUDIO))))
  })

  it('a una persona inactiva no se le envía nada; «Eliminar sus audios» borra sus cosas y su registro', async () => {
    await sembrar(`audiosProfesional/${AUDIO}`, {
      ...audioHechoPara({ hechoPara: ROSA }),
      creadoEn: ahora,
      actualizadoEn: ahora,
    })
    await assertFails(enviar(ROSA))
    await sembrar(`enviosAudio/${AUDIO}__${ROSA}`, {
      profesionalUid: PRO,
      audioId: AUDIO,
      oyenteUid: ROSA,
      creadoEn: ahora,
    })
    await sembrar(`notasPrivadas/${PRO}/oyentes/${ROSA}`, { texto: 'Nota', actualizadoEn: ahora })
    const db = fs(PRO)
    // 1. Sus envíos y la lista de su vínculo (inactivo).
    const lote = writeBatch(db)
    lote.delete(doc(db, 'enviosAudio', `${AUDIO}__${ROSA}`))
    lote.update(doc(db, vinculo(ROSA)), { audiosBiblioteca: [], listas: [] })
    await assertSucceeds(lote.commit())
    // 2. Sus audios, 3. tu nota y su registro.
    await assertSucceeds(deleteDoc(doc(db, 'audiosProfesional', AUDIO)))
    await assertSucceeds(deleteDoc(doc(db, 'notasPrivadas', PRO, 'oyentes', ROSA)))
    await assertSucceeds(deleteDoc(doc(db, vinculo(ROSA))))
    // Otra persona no puede borrar nada de esto.
    await sembrar(vinculo(ROSA), { profesionalUid: PRO, oyenteUid: ROSA, estado: 'inactivo', oyenteEmail: `${ROSA}@gmail.com` })
    await assertFails(deleteDoc(doc(fs(ROSA), vinculo(ROSA))))
  })

  it('su registro no se borra mientras su Gmail vuelve a estar en la lista', async () => {
    await sembrar(`invitados/${PRO}__${ROSA}@gmail.com`, {
      profesionalUid: PRO,
      correo: `${ROSA}@gmail.com`,
      oyenteUid: null,
      creadoEn: ahora,
    })
    await assertFails(deleteDoc(doc(fs(PRO), vinculo(ROSA))))
  })
})
