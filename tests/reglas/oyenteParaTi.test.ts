// Fase 6: lo que pide la app del oyente (Inicio y página del profesional),
// contra las reglas adoptadas y en los dos modos, con
// las mismas consultas que la app: listas y programas de sus grupos, sus
// listas solo para él y sus marcas «Nuevo». Necesitan los emuladores (y Java):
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
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { MODOS, sembrarCuentasProfesionales } from './modos'

const PRO = 'profesional-a'
const ANA = 'oyente-ana' // en G1 y G2
const LUIS = 'oyente-luis' // sin grupos
const G1 = `${PRO}__grupo__AAAAAAAAAAAAAAAAAAA1`
const G2 = `${PRO}__grupo__AAAAAAAAAAAAAAAAAAA2`
const G3 = `${PRO}__grupo__AAAAAAAAAAAAAAAAAAA3`

let env: RulesTestEnvironment

describe.each(MODOS)('modo «$nombre»', (modo) => {
  beforeAll(async () => {
    env = await initializeTestEnvironment({
      projectId: 'demo-neuroaudio',
      firestore: { rules: readFileSync(modo.firestore, 'utf8') },
    })
  }, 120000)

  afterAll(async () => {
    await env.cleanup()
  })

  const sembrar = (ruta: string, datos: Record<string, unknown>) =>
    env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), ruta), datos))
  const ahora = Timestamp.now()
  const fs = (uid: string) => env.authenticatedContext(uid).firestore()

  const lista = (n: number, extra: Record<string, unknown>) => ({
    profesionalUid: PRO,
    tipo: 'lista',
    plantillaId: null,
    titulo: `Lista ${n}`,
    descripcion: '',
    estado: 'publicado',
    imagen: null,
    audios: [],
    creadoEn: ahora,
    actualizadoEn: ahora,
    ...extra,
  })
  const programa = (extra: Record<string, unknown>) => ({
    profesionalUid: PRO,
    titulo: 'Programa',
    descripcion: '',
    estado: 'publicado',
    apertura: 'libre',
    ritmo: 'diario',
    ritmoDias: null,
    pasos: ['a'],
    publicadoEn: ahora,
    creadoEn: ahora,
    actualizadoEn: ahora,
    ...extra,
  })

  beforeEach(async () => {
    await env.clearFirestore()
    await sembrarCuentasProfesionales(env)
    for (const [uid, grupos] of [
      [ANA, [G1, G2]],
      [LUIS, []],
    ] as const) {
      await sembrar(`vinculos/${PRO}_${uid}`, {
        profesionalUid: PRO,
        oyenteUid: uid,
        estado: 'activo',
        creadoEn: ahora,
        oyenteNombre: uid,
        oyenteEmail: `${uid}@gmail.com`,
        grupos: [...grupos],
        gruposDesde: Object.fromEntries(grupos.map((g) => [g, ahora])),
      })
    }
    await sembrar(`listasProfesional/${PRO}__propia__1`, lista(1, { para: 'todos', grupos: [] }))
    await sembrar(`listasProfesional/${PRO}__propia__2`, lista(2, { para: 'algunos', grupos: [G1] }))
    await sembrar(`listasProfesional/${PRO}__propia__3`, lista(3, { para: 'algunos', grupos: [G3] }))
    await sembrar(`listasProfesional/${PRO}__propia__4`, lista(4, { para: 'algunos', grupos: [] }))
    await sembrar(`accesosLista/${PRO}__propia__4__${LUIS}`, {
      profesionalUid: PRO,
      listaId: `${PRO}__propia__4`,
      oyenteUid: LUIS,
      creadoEn: ahora,
    })
    await sembrar('programasProfesional/p-g2', programa({ para: 'algunos', grupos: [G2], gruposDesde: { [G2]: ahora } }))
    await sembrar('programasProfesional/p-g3', programa({ para: 'algunos', grupos: [G3], gruposDesde: { [G3]: ahora } }))
  })

  /** escucharListasDeMisGrupos con los grupos de su vínculo. */
  const listasDeGrupos = (uid: string, grupos: string[]) =>
    getDocs(
      query(
        collection(fs(uid), 'listasProfesional'),
        where('profesionalUid', '==', PRO),
        where('estado', '==', 'publicado'),
        where('para', '==', 'algunos'),
        where('grupos', 'array-contains-any', grupos),
      ),
    )
  /** escucharProgramasDeMisGrupos. */
  const programasDeGrupos = (uid: string, grupos: string[]) =>
    getDocs(
      query(
        collection(fs(uid), 'programasProfesional'),
        where('profesionalUid', '==', PRO),
        where('estado', '==', 'publicado'),
        where('grupos', 'array-contains-any', grupos),
      ),
    )

  it('las listas y programas de sus grupos, con la consulta de la app; de otros grupos, no', async () => {
    const listas = await assertSucceeds(listasDeGrupos(ANA, [G1, G2]))
    expect(listas.docs.map((d) => d.id)).toEqual([`${PRO}__propia__2`])
    const programas = await assertSucceeds(programasDeGrupos(ANA, [G1, G2]))
    expect(programas.docs.map((d) => d.id)).toEqual(['p-g2'])
    // Pedir las de un grupo que no es suyo: no.
    await assertFails(listasDeGrupos(ANA, [G3]))
    await assertFails(programasDeGrupos(LUIS, [G1]))
  })

  it('sus listas solo para él: sus accesos y cada lista por su id; las de otro, no', async () => {
    const accesos = await assertSucceeds(
      getDocs(
        query(
          collection(fs(LUIS), 'accesosLista'),
          where('profesionalUid', '==', PRO),
          where('oyenteUid', '==', LUIS),
        ),
      ),
    )
    expect(accesos.docs).toHaveLength(1)
    await assertSucceeds(getDoc(doc(fs(LUIS), 'listasProfesional', `${PRO}__propia__4`)))
    await assertFails(getDoc(doc(fs(ANA), 'listasProfesional', `${PRO}__propia__4`)))
    await assertFails(
      getDocs(
        query(
          collection(fs(ANA), 'accesosLista'),
          where('profesionalUid', '==', PRO),
          where('oyenteUid', '==', LUIS),
        ),
      ),
    )
  })

  it('su vínculo (para saber sus grupos): solo él y su profesional', async () => {
    await assertSucceeds(getDoc(doc(fs(ANA), 'vinculos', `${PRO}_${ANA}`)))
    await assertFails(getDoc(doc(fs(LUIS), 'vinculos', `${PRO}_${ANA}`)))
  })

  it('«Nuevo»: sus marcas, solo él; como mucho 1000; su profesional no las ve', async () => {
    const ref = (uid: string) => doc(fs(uid), 'marcasOyente', ANA)
    await assertSucceeds(
      setDoc(ref(ANA), { escuchados: { a1: serverTimestamp() }, actualizadoEn: serverTimestamp() }),
    )
    await assertSucceeds(getDoc(ref(ANA)))
    await assertFails(getDoc(ref(PRO)))
    await assertFails(setDoc(ref(LUIS), { escuchados: {}, actualizadoEn: serverTimestamp() }))
    const mil: Record<string, boolean> = {}
    for (let i = 0; i <= 1000; i++) mil[`a${i}`] = true
    await assertFails(setDoc(ref(ANA), { escuchados: mil, actualizadoEn: serverTimestamp() }))
  })
})
