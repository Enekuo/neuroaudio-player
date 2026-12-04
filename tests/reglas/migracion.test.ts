// Fase 7: las escrituras de la migración de los datos de antes, con la misma
// forma que las hace el panel (migracionService), contra las reglas
// adoptadas y en los dos modos. Necesitan los emuladores (y Java):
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
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore'
import { deleteObject, getBytes, ref, uploadBytes } from 'firebase/storage'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { MODOS, sembrarCuentasProfesionales } from './modos'

const PRO = 'profesional-a'
const ANA = 'oyente-ana'
const G = 'general-antiguo'
const B = `${G}__biblioteca`
const NUEVO = `${B}__general`
const LISTA = `${PRO}__propia__1`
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
  const comun = {
    profesionalUid: PRO,
    titulo: 'Respirar',
    descripcion: '',
    destinatarioUid: null,
    duracionSegundos: 600,
    tamanoBytes: 1000,
    contieneSalud: false,
    portada: 'defecto',
    portadaImagen: null,
  }

  beforeEach(async () => {
    await env.clearFirestore()
    await env.clearStorage()
    await sembrarCuentasProfesionales(env)
    await sembrar(`vinculos/${PRO}_${ANA}`, {
      profesionalUid: PRO,
      oyenteUid: ANA,
      estado: 'activo',
      creadoEn: ahora,
      oyenteNombre: ANA,
      oyenteEmail: `${ANA}@gmail.com`,
    })
    // Un general antiguo (subido directamente en Audios) y una lista de
    // antes (sin «para») que lo tiene; un programa de antes «para personas».
    await sembrar(`audiosProfesional/${G}`, {
      ...comun,
      estado: 'publicado',
      tipo: 'general',
      archivo: `audiosPro/${PRO}/${G}/archivo`,
      orden: 2,
      creadoEn: ahora,
      actualizadoEn: ahora,
    })
    await sembrar(`listasProfesional/${LISTA}`, {
      profesionalUid: PRO,
      tipo: 'lista',
      plantillaId: null,
      titulo: 'Para dormir',
      descripcion: '',
      estado: 'publicado',
      imagen: null,
      audios: [G],
      creadoEn: ahora,
      actualizadoEn: ahora,
    })
    await sembrar('programasProfesional/p1', {
      profesionalUid: PRO,
      titulo: 'Siete días',
      descripcion: '',
      estado: 'publicado',
      apertura: 'libre',
      ritmo: 'diario',
      ritmoDias: null,
      para: 'personas',
      pasos: ['x'],
      publicadoEn: ahora,
      creadoEn: ahora,
      actualizadoEn: ahora,
    })
    await sembrar(`limitesSubidaAudio/${PRO}`, {
      ventanaInicio: ahora,
      cuenta: 1,
      reservada: B,
      reservadaEn: ahora,
    })
    await env.withSecurityRulesDisabled((ctx) =>
      uploadBytes(ref(ctx.storage(), `audiosPro/${PRO}/${G}/archivo`), MP3, { contentType: 'audio/mpeg' }),
    )
  })

  const fs = (uid: string) => env.authenticatedContext(uid).firestore()
  const st = (uid: string) => env.authenticatedContext(uid).storage()

  it('lista sin «para» → para todos, y programa «para personas» → «Solo algunos»', async () => {
    const db = fs(PRO)
    await assertSucceeds(updateDoc(doc(db, 'listasProfesional', LISTA), { para: 'todos', actualizadoEn: serverTimestamp() }))
    await assertSucceeds(updateDoc(doc(db, 'programasProfesional', 'p1'), { para: 'algunos', actualizadoEn: serverTimestamp() }))
    await assertSucceeds(getDoc(doc(fs(ANA), 'listasProfesional', LISTA)))
  })

  it('copiar un general antiguo a la Biblioteca y cambiarlo por su general nuevo: Ana lo sigue oyendo', async () => {
    const db = fs(PRO)
    await updateDoc(doc(db, 'listasProfesional', LISTA), { para: 'todos', actualizadoEn: serverTimestamp() })
    // 1. El archivo, en la carpeta de la Biblioteca (reservado).
    const contenido = await getBytes(ref(st(PRO), `audiosPro/${PRO}/${G}/archivo`))
    await assertSucceeds(
      uploadBytes(ref(st(PRO), `bibliotecaPro/${PRO}/${B}/archivo`), new Uint8Array(contenido), {
        contentType: 'audio/mpeg',
      }),
    )
    // 2. Su original en la Biblioteca.
    await assertSucceeds(
      setDoc(doc(db, 'audiosProfesional', B), {
        ...comun,
        estado: 'publicado',
        tipo: 'biblioteca',
        etiquetas: [],
        archivo: `bibliotecaPro/${PRO}/${B}/archivo`,
        orden: 0,
        enAudios: true,
        publicoEnAudios: true,
        creadoEn: serverTimestamp(),
        actualizadoEn: serverTimestamp(),
      }),
    )
    // 3. Su general nuevo, fuera el antiguo y la lista con el nuevo, a la vez.
    const lote = writeBatch(db)
    lote.set(doc(db, 'audiosProfesional', NUEVO), {
      ...comun,
      estado: 'publicado',
      tipo: 'general',
      deMisAudios: B,
      archivo: `bibliotecaPro/${PRO}/${B}/archivo`,
      orden: 2,
      creadoEn: serverTimestamp(),
      actualizadoEn: serverTimestamp(),
    })
    lote.delete(doc(db, 'audiosProfesional', G))
    lote.update(doc(db, 'listasProfesional', LISTA), { audios: [NUEVO], actualizadoEn: serverTimestamp() })
    await assertSucceeds(lote.commit())

    // Ana: el general nuevo y su archivo.
    await assertSucceeds(getDoc(doc(fs(ANA), 'audiosProfesional', NUEVO)))
    await assertSucceeds(getBytes(ref(st(ANA), `bibliotecaPro/${PRO}/${B}/archivo`)))
    // 4. La lista con su original de la Biblioteca, y el original marcado
    // «en algo para todos», a la vez: lo sigue oyendo desde la lista.
    const lote2 = writeBatch(db)
    lote2.update(doc(db, 'listasProfesional', LISTA), { audios: [B], actualizadoEn: serverTimestamp() })
    lote2.update(doc(db, 'audiosProfesional', B), {
      publicoEnAudios: true,
      enProgramaPublico: true,
      grupos: [],
      actualizadoEn: serverTimestamp(),
    })
    await assertSucceeds(lote2.commit())
    await assertSucceeds(getDoc(doc(fs(ANA), 'audiosProfesional', B)))
    // 5. El archivo antiguo, fuera.
    await assertSucceeds(deleteObject(ref(st(PRO), `audiosPro/${PRO}/${G}/archivo`)))
  })

  it('sin reservar, no se sube el archivo a la Biblioteca; y un oyente no copia nada', async () => {
    await assertFails(
      uploadBytes(ref(st(PRO), `bibliotecaPro/${PRO}/otro/archivo`), MP3, { contentType: 'audio/mpeg' }),
    )
    await assertFails(
      uploadBytes(ref(st(ANA), `bibliotecaPro/${PRO}/${B}/archivo`), MP3, { contentType: 'audio/mpeg' }),
    )
  })
})
