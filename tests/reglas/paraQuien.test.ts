// Fase 4: «¿Para quién es?» de listas y programas, contra las reglas
// adoptadas, en los dos modos. Las escrituras tienen
// la forma de las de la app (guardarConAccesos: la lista o el programa, sus
// personas y quién oye cada audio, en la misma escritura). Necesitan los
// emuladores (y Java):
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
import { getBytes, ref, uploadBytes } from 'firebase/storage'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { MODOS, sembrarCuentasProfesionales } from './modos'

const PRO = 'profesional-a'
const ANA = 'oyente-ana' // en G1
const LUIS = 'oyente-luis' // sin grupos
const VERA = 'oyente-vera' // en G1, en pausa
const G1 = `${PRO}__grupo__AAAAAAAAAAAAAAAAAAA1`
const LISTA = `${PRO}__propia__1`
const IMAGEN = 'imagen-1'
const PROGRAMA = 'programa-1'
const B1 = 'audio-b1'
const archivo = (id: string) => `bibliotecaPro/${PRO}/${id}/archivo`
const imagenLista = `listasPro/${PRO}/${LISTA}/${IMAGEN}`
const MP3 = new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0])
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0])
const vinculo = (u: string) => `vinculos/${PRO}_${u}`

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

  const lista = (extra: Record<string, unknown>) => ({
    profesionalUid: PRO,
    tipo: 'lista',
    plantillaId: null,
    titulo: 'Para dormir',
    descripcion: '',
    estado: 'publicado',
    imagen: IMAGEN,
    audios: [B1],
    para: 'todos',
    grupos: [],
    creadoEn: ahora,
    actualizadoEn: ahora,
    ...extra,
  })

  beforeEach(async () => {
    await env.clearFirestore()
    await env.clearStorage()
    await sembrarCuentasProfesionales(env)
    for (const [uid, grupos, estado] of [
      [ANA, [G1], 'activo'],
      [LUIS, [], 'activo'],
      [VERA, [G1], 'pausado'],
    ] as const) {
      await sembrar(vinculo(uid), {
        profesionalUid: PRO,
        oyenteUid: uid,
        estado,
        creadoEn: ahora,
        oyenteNombre: uid,
        oyenteEmail: `${uid}@gmail.com`,
        grupos: [...grupos],
        gruposDesde: {},
      })
    }
    await sembrar(`audiosProfesional/${B1}`, {
      profesionalUid: PRO,
      titulo: 'Respirar',
      descripcion: '',
      estado: 'publicado',
      tipo: 'biblioteca',
      destinatarioUid: null,
      archivo: archivo(B1),
      duracionSegundos: 600,
      tamanoBytes: 1000,
      contieneSalud: false,
      orden: 0,
      creadoEn: ahora,
      actualizadoEn: ahora,
    })
    await sembrar(`programasProfesional/${PROGRAMA}`, {
      profesionalUid: PRO,
      titulo: 'Siete días',
      descripcion: '',
      estado: 'publicado',
      apertura: 'libre',
      ritmo: 'diario',
      ritmoDias: null,
      para: 'todos',
      pasos: [B1],
      publicadoEn: ahora,
      creadoEn: ahora,
      actualizadoEn: ahora,
    })
    await env.withSecurityRulesDisabled(async (ctx) => {
      await uploadBytes(ref(ctx.storage(), archivo(B1)), MP3, { contentType: 'audio/mpeg' })
      await uploadBytes(ref(ctx.storage(), imagenLista), WEBP, { contentType: 'image/webp' })
    })
  })

  const contexto = (uid: string) => env.authenticatedContext(uid)
  const leer = (uid: string, ruta: string) => getDoc(doc(contexto(uid).firestore(), ruta))
  const bajar = (uid: string, ruta: string) => getBytes(ref(contexto(uid).storage(), ruta))

  it('crear una lista para un grupo y una persona, con sus accesos, en una sola escritura', async () => {
    const db = contexto(PRO).firestore()
    const lote = writeBatch(db)
    lote.set(doc(db, 'listasProfesional', LISTA), {
      ...lista({ para: 'algunos', grupos: [G1] }),
      creadoEn: serverTimestamp(),
      actualizadoEn: serverTimestamp(),
    })
    lote.set(doc(db, 'accesosLista', `${LISTA}__${LUIS}`), {
      profesionalUid: PRO,
      listaId: LISTA,
      oyenteUid: LUIS,
      creadoEn: serverTimestamp(),
    })
    lote.update(doc(db, 'audiosProfesional', B1), {
      publicoEnAudios: false,
      enProgramaPublico: false,
      grupos: [G1],
      actualizadoEn: serverTimestamp(),
    })
    lote.update(doc(db, vinculo(LUIS)), { audiosBiblioteca: [B1], listas: [LISTA] })
    await assertSucceeds(lote.commit())

    // Ana (por su grupo) y Luis (él solo): la lista, el audio, su archivo y la imagen.
    for (const u of [ANA, LUIS]) {
      await assertSucceeds(leer(u, `listasProfesional/${LISTA}`))
      await assertSucceeds(leer(u, `audiosProfesional/${B1}`))
      await assertSucceeds(bajar(u, archivo(B1)))
      await assertSucceeds(bajar(u, imagenLista))
    }
    // Vera, en pausa: nada.
    await assertFails(leer(VERA, `listasProfesional/${LISTA}`))
    await assertFails(bajar(VERA, archivo(B1)))
    await assertFails(bajar(VERA, imagenLista))
  })

  it('la imagen de una lista de grupo: solo sus personas (el hueco cerrado)', async () => {
    await sembrar(`listasProfesional/${LISTA}`, lista({ para: 'algunos', grupos: [G1] }))
    await assertSucceeds(bajar(ANA, imagenLista))
    await assertFails(bajar(LUIS, imagenLista))
    await assertFails(bajar(VERA, imagenLista))
    // Para todos: cualquiera con vínculo activo.
    await sembrar(`listasProfesional/${LISTA}`, lista({}))
    await assertSucceeds(bajar(LUIS, imagenLista))
    // Sin asignar (o una de antes sin «para»): nadie.
    await sembrar(`listasProfesional/${LISTA}`, lista({ para: 'algunos', grupos: [] }))
    await assertFails(bajar(ANA, imagenLista))
    await assertFails(bajar(LUIS, imagenLista))
  })

  it('pasar un programa de «para todos» a una persona, con su acceso, en una sola escritura', async () => {
    const db = contexto(PRO).firestore()
    const lote = writeBatch(db)
    lote.update(doc(db, 'programasProfesional', PROGRAMA), {
      para: 'algunos',
      grupos: [],
      gruposDesde: {},
      actualizadoEn: serverTimestamp(),
    })
    lote.set(doc(db, 'accesosPrograma', `${PROGRAMA}__${LUIS}`), {
      profesionalUid: PRO,
      programaId: PROGRAMA,
      oyenteUid: LUIS,
      creadoEn: serverTimestamp(),
    })
    await assertSucceeds(lote.commit())
    await assertSucceeds(leer(LUIS, `programasProfesional/${PROGRAMA}`))
    await assertFails(leer(ANA, `programasProfesional/${PROGRAMA}`))
  })

  it('el acceso de una persona, solo si la lista o el programa quedan «para algunos» tras la escritura', async () => {
    const db = contexto(PRO).firestore()
    await sembrar(`listasProfesional/${LISTA}`, lista({}))
    await assertFails(
      setDoc(doc(db, 'accesosLista', `${LISTA}__${LUIS}`), {
        profesionalUid: PRO,
        listaId: LISTA,
        oyenteUid: LUIS,
        creadoEn: serverTimestamp(),
      }),
    )
    await assertFails(
      setDoc(doc(db, 'accesosPrograma', `${PROGRAMA}__${LUIS}`), {
        profesionalUid: PRO,
        programaId: PROGRAMA,
        oyenteUid: LUIS,
        creadoEn: serverTimestamp(),
      }),
    )
  })

  it('las listas del vínculo: solo su profesional, solo con los audios y como mucho 38', async () => {
    const db = contexto(PRO).firestore()
    await assertSucceeds(updateDoc(doc(db, vinculo(LUIS)), { listas: [LISTA] }))
    await assertSucceeds(
      updateDoc(doc(db, vinculo(LUIS)), {
        listas: Array.from({ length: 38 }, (_, i) => `l${i}`),
        audiosBiblioteca: [B1],
      }),
    )
    await assertFails(
      updateDoc(doc(db, vinculo(LUIS)), { listas: Array.from({ length: 39 }, (_, i) => `l${i}`) }),
    )
    await assertFails(updateDoc(doc(db, vinculo(LUIS)), { listas: [], estado: 'pausado' }))
    await assertFails(updateDoc(doc(contexto(LUIS).firestore(), vinculo(LUIS)), { listas: [LISTA] }))
  })

  it('quitar el grupo de una lista y del audio a la vez: deja de oírlo al momento', async () => {
    await sembrar(`listasProfesional/${LISTA}`, lista({ para: 'algunos', grupos: [G1] }))
    await sembrar(`audiosProfesional/${B1}`, {
      profesionalUid: PRO,
      titulo: 'Respirar',
      descripcion: '',
      estado: 'publicado',
      tipo: 'biblioteca',
      destinatarioUid: null,
      archivo: archivo(B1),
      duracionSegundos: 600,
      tamanoBytes: 1000,
      contieneSalud: false,
      orden: 0,
      grupos: [G1],
      creadoEn: ahora,
      actualizadoEn: ahora,
    })
    await assertSucceeds(bajar(ANA, archivo(B1)))
    const db = contexto(PRO).firestore()
    const lote = writeBatch(db)
    lote.update(doc(db, 'listasProfesional', LISTA), { grupos: [], actualizadoEn: serverTimestamp() })
    lote.update(doc(db, 'audiosProfesional', B1), {
      publicoEnAudios: false,
      enProgramaPublico: false,
      grupos: [],
      actualizadoEn: serverTimestamp(),
    })
    await assertSucceeds(lote.commit())
    await assertFails(leer(ANA, `listasProfesional/${LISTA}`))
    await assertFails(bajar(ANA, archivo(B1)))
  })
})
