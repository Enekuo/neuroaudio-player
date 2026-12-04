// Fase 3: las escrituras de la página «Oyentes» y de la ventana «Invitar
// oyente», con la misma forma que las hace la app (invitacionService,
// grupoService, listaProfesionalService), contra las reglas adoptadas y en
// los dos modos. Necesitan los emuladores (y Java):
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
  arrayRemove,
  collection,
  deleteDoc,
  deleteField,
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
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { cambioDeGrupos, nuevoIdGrupo } from '../../src/features/grupos/modelo'
import { MODOS, sembrarCuentasProfesionales } from './modos'

const PRO = 'profesional-a'
const ANA = 'oyente-ana' // ya ha entrado, en G1
const NUEVO = 'oyente-nuevo' // aún no está en la lista
const CORREO = { [ANA]: 'ana@gmail.com', [NUEVO]: 'nuevo@gmail.com' } as Record<string, string>
const NOMBRE = { [ANA]: 'Ana Gil', [NUEVO]: 'Nuevo Oyente' } as Record<string, string>
const G1 = `${PRO}__grupo__AAAAAAAAAAAAAAAAAAA1`
const G2 = `${PRO}__grupo__AAAAAAAAAAAAAAAAAAA2`
const PARA_TODOS = `${PRO}__propia__1`
const DE_G1 = `${PRO}__propia__2`
const DE_G2 = `${PRO}__propia__3`
const PROGRAMA = 'programa-g1'
const AUDIO = 'audio-g1'

const entrada = (correo: string) => `invitados/${PRO}__${correo}`
const vinculo = (oyente: string) => `vinculos/${PRO}_${oyente}`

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

  const ahora = Timestamp.fromMillis(Date.UTC(2026, 0, 2, 3, 4, 5, 678))

  beforeEach(async () => {
    await env.clearFirestore()
    await sembrarCuentasProfesionales(env)
    await sembrar(`invitaciones/${PRO}`, {
      token: 'lucia-Ab3dE5fG7hJ9kL1mN2pQ',
      creadoEn: ahora,
      invitados: 1,
      ultimoCorreo: CORREO[ANA],
    })
    // Con microsegundos: al copiarla tiene que quedar idéntica.
    const desde = new Timestamp(1767323045, 678123000)
    await sembrar(entrada(CORREO[ANA]), {
      profesionalUid: PRO,
      correo: CORREO[ANA],
      oyenteUid: ANA,
      creadoEn: ahora,
      grupos: [G1],
      gruposDesde: { [G1]: desde },
    })
    await sembrar(vinculo(ANA), {
      profesionalUid: PRO,
      oyenteUid: ANA,
      estado: 'activo',
      creadoEn: ahora,
      oyenteNombre: NOMBRE[ANA],
      oyenteEmail: CORREO[ANA],
      grupos: [G1],
      gruposDesde: { [G1]: desde },
    })
    for (const g of [G1, G2])
      await sembrar(`grupos/${g}`, {
        profesionalUid: PRO,
        nombre: g === G1 ? 'Insomnio' : 'Ansiedad',
        descripcion: '',
        color: 'azul',
        creadoEn: ahora,
        actualizadoEn: ahora,
      })
    const lista = (para: string | null, grupos: string[]) => ({
      profesionalUid: PRO,
      tipo: 'lista',
      titulo: 'Lista',
      descripcion: '',
      estado: 'publicado',
      plantillaId: null,
      imagen: null,
      audios: [AUDIO],
      para,
      grupos,
      creadoEn: ahora,
      actualizadoEn: ahora,
    })
    await sembrar(`listasProfesional/${PARA_TODOS}`, lista('todos', []))
    await sembrar(`listasProfesional/${DE_G1}`, lista('algunos', [G1]))
    await sembrar(`listasProfesional/${DE_G2}`, lista('algunos', [G2]))
    await sembrar(`programasProfesional/${PROGRAMA}`, {
      profesionalUid: PRO,
      titulo: 'Siete días',
      descripcion: '',
      estado: 'publicado',
      apertura: 'libre',
      ritmo: 'diario',
      ritmoDias: null,
      para: 'algunos',
      grupos: [G1],
      gruposDesde: { [G1]: ahora },
      pasos: [AUDIO],
      publicadoEn: ahora,
      creadoEn: ahora,
      actualizadoEn: ahora,
    })
    await sembrar(`audiosProfesional/${AUDIO}`, {
      profesionalUid: PRO,
      titulo: 'Respirar',
      descripcion: '',
      estado: 'publicado',
      tipo: 'biblioteca',
      destinatarioUid: null,
      archivo: `bibliotecaPro/${PRO}/${AUDIO}/archivo`,
      duracionSegundos: 600,
      tamanoBytes: 1000,
      contieneSalud: false,
      orden: 0,
      grupos: [G1],
      creadoEn: ahora,
      actualizadoEn: ahora,
    })
  })

  const como = (uid: string) =>
    env
      .authenticatedContext(uid, {
        email: CORREO[uid] ?? `${uid}@gmail.com`,
        email_verified: true,
        name: NOMBRE[uid] ?? uid,
      })
      .firestore()
  const leer = (uid: string, ruta: string) => getDoc(doc(como(uid), ruta))

  /** anadirInvitado(uid, correo, grupos), con su transacción. */
  const anadir = (db: Firestore, correo: string, grupos: string[]) =>
    runTransaction(db, async (tx) => {
      const cuenta = doc(db, `invitaciones/${PRO}`)
      const ref = doc(db, entrada(correo))
      const n = ((await tx.get(cuenta)).data()?.invitados as number) ?? 0
      if ((await tx.get(ref)).exists()) throw new Error('ya está')
      tx.set(ref, {
        profesionalUid: PRO,
        correo,
        oyenteUid: null,
        creadoEn: serverTimestamp(),
        ...(grupos.length > 0 ? cambioDeGrupos({}, grupos, serverTimestamp()) : {}),
      })
      tx.update(cuenta, { invitados: n + 1, ultimoCorreo: correo })
    })

  /** cambiarGruposDeInvitado(uid, correo, grupos). */
  const cambiarGrupos = (db: Firestore, correo: string, grupos: string[]) =>
    runTransaction(db, async (tx) => {
      const ref = doc(db, entrada(correo))
      const datos = (await tx.get(ref)).data()!
      const cambio = cambioDeGrupos(datos.gruposDesde ?? {}, grupos, serverTimestamp())
      if (datos.oyenteUid) {
        const v = doc(db, vinculo(datos.oyenteUid))
        const actual = await tx.get(v)
        if (actual.exists() && actual.data().estado !== 'inactivo') tx.update(v, cambio)
      }
      tx.update(ref, cambio)
    })

  /** quitarInvitado(uid, correo). */
  const quitar = (db: Firestore, correo: string) =>
    runTransaction(db, async (tx) => {
      const cuenta = doc(db, `invitaciones/${PRO}`)
      const ref = doc(db, entrada(correo))
      const n = ((await tx.get(cuenta)).data()?.invitados as number) ?? 0
      const datos = (await tx.get(ref)).data()!
      if (datos.oyenteUid) {
        const v = doc(db, vinculo(datos.oyenteUid))
        const actual = await tx.get(v)
        if (actual.exists() && actual.data().estado !== 'inactivo')
          tx.update(v, { estado: 'inactivo', estadoCambiadoEn: serverTimestamp() })
      }
      tx.delete(ref)
      tx.update(cuenta, { invitados: Math.max(0, n - 1), ultimoCorreo: correo })
    })

  /** activarAcceso (al entrar con un Gmail de la lista): crear o reactivar. */
  const entrar = async (uid: string) => {
    const db = como(uid)
    const e = (await getDoc(doc(db, entrada(CORREO[uid])))).data()!
    const v = await getDoc(doc(db, vinculo(uid)))
    const grupos = { grupos: e.grupos ?? [], gruposDesde: e.gruposDesde ?? {} }
    const lote = writeBatch(db)
    if (v.exists() && v.data().estado === 'inactivo') {
      lote.update(doc(db, vinculo(uid)), {
        estado: 'activo',
        estadoCambiadoEn: serverTimestamp(),
        oyenteNombre: NOMBRE[uid],
        ...grupos,
      })
    } else {
      lote.set(doc(db, vinculo(uid)), {
        profesionalUid: PRO,
        oyenteUid: uid,
        estado: 'activo',
        creadoEn: serverTimestamp(),
        oyenteNombre: NOMBRE[uid],
        oyenteEmail: CORREO[uid],
        ...(grupos.grupos.length > 0 ? grupos : {}),
      })
    }
    lote.update(doc(db, entrada(CORREO[uid])), { oyenteUid: uid })
    await lote.commit()
  }

  it('crear y editar un grupo como la app', async () => {
    const db = como(PRO)
    const id = nuevoIdGrupo(PRO)
    await assertSucceeds(
      setDoc(doc(db, 'grupos', id), {
        profesionalUid: PRO,
        nombre: 'Taller de enero',
        descripcion: '',
        color: 'verde',
        creadoEn: serverTimestamp(),
        actualizadoEn: serverTimestamp(),
      }),
    )
    await assertSucceeds(
      updateDoc(doc(db, 'grupos', id), {
        nombre: 'Taller',
        descripcion: 'Los del taller',
        color: 'rosa',
        actualizadoEn: serverTimestamp(),
      }),
    )
  })

  it('las consultas del panel: sus grupos, su lista y sus accesos a listas', async () => {
    const db = como(PRO)
    const suyos = (col: string) => getDocs(query(collection(db, col), where('profesionalUid', '==', PRO)))
    await assertSucceeds(suyos('grupos'))
    await assertSucceeds(suyos('invitados'))
    await assertSucceeds(suyos('accesosLista'))
    // Un oyente no puede pedir los grupos.
    await assertFails(getDocs(query(collection(como(ANA), 'grupos'), where('profesionalUid', '==', PRO))))
  })

  it('invitar con un grupo y, al entrar, su vínculo lleva el mismo grupo: ve la lista de ese grupo', async () => {
    await assertSucceeds(anadir(como(PRO), CORREO[NUEVO], [G2]))
    await assertSucceeds(entrar(NUEVO))
    const v = (await leer(NUEVO, vinculo(NUEVO))).data()!
    expect(v.grupos).toEqual([G2])
    await assertSucceeds(leer(NUEVO, `listasProfesional/${DE_G2}`))
    await assertFails(leer(NUEVO, `listasProfesional/${DE_G1}`))
  })

  it('cambiar los grupos de quien ya entró: entrada y vínculo a la vez, conservando la fecha de los que ya tenía', async () => {
    await assertSucceeds(cambiarGrupos(como(PRO), CORREO[ANA], [G1, G2]))
    const e = (await leer(PRO, entrada(CORREO[ANA]))).data()!
    const v = (await leer(PRO, vinculo(ANA))).data()!
    expect(v.grupos).toEqual([G1, G2])
    expect(v.gruposDesde).toEqual(e.gruposDesde)
    expect((e.gruposDesde[G1] as Timestamp).nanoseconds).toBe(678123000)
    await assertSucceeds(leer(ANA, `listasProfesional/${DE_G2}`))
    // Sacarla de G1: deja de ver lo de G1 al momento.
    await assertSucceeds(cambiarGrupos(como(PRO), CORREO[ANA], [G2]))
    await assertFails(leer(ANA, `listasProfesional/${DE_G1}`))
    await assertFails(leer(ANA, `programasProfesional/${PROGRAMA}`))
    await assertFails(leer(ANA, `audiosProfesional/${AUDIO}`))
  })

  it('cambiar grupos solo en la entrada (sin su vínculo), no', async () => {
    await assertFails(
      updateDoc(doc(como(PRO), entrada(CORREO[ANA])), { grupos: [G1, G2], gruposDesde: {} }),
    )
  })

  it('quitar de la lista: vínculo inactivo a la vez (no ve nada); al volver a añadirla, lo reactiva ella al entrar', async () => {
    await assertSucceeds(quitar(como(PRO), CORREO[ANA]))
    expect((await leer(PRO, vinculo(ANA))).data()?.estado).toBe('inactivo')
    await assertFails(leer(ANA, `listasProfesional/${PARA_TODOS}`))
    await assertFails(leer(ANA, `listasProfesional/${DE_G1}`))
    // Inactiva no puede reactivarse sola (su correo no está en la lista).
    await assertFails(
      updateDoc(doc(como(ANA), vinculo(ANA)), { estado: 'activo', estadoCambiadoEn: serverTimestamp() }),
    )
    // Vuelve a la lista, ahora en G2.
    await assertSucceeds(anadir(como(PRO), CORREO[ANA], [G2]))
    await assertSucceeds(entrar(ANA))
    const v = (await leer(ANA, vinculo(ANA))).data()!
    expect(v.estado).toBe('activo')
    expect(v.grupos).toEqual([G2])
    expect(v.creadoEn).toEqual(ahora)
    await assertSucceeds(leer(ANA, `listasProfesional/${PARA_TODOS}`))
    await assertSucceeds(leer(ANA, `listasProfesional/${DE_G2}`))
    await assertFails(leer(ANA, `listasProfesional/${DE_G1}`))
  })

  it('eliminar un grupo: primero sale de listas, programas y audios; luego de las personas; al final, el grupo', async () => {
    const db = como(PRO)
    const quitarDe = (ruta: string, conFecha: boolean) =>
      updateDoc(doc(db, ruta), {
        grupos: arrayRemove(G1),
        ...(conFecha ? { [`gruposDesde.${G1}`]: deleteField() } : {}),
        actualizadoEn: serverTimestamp(),
      })
    await assertSucceeds(quitarDe(`listasProfesional/${DE_G1}`, false))
    await assertSucceeds(quitarDe(`programasProfesional/${PROGRAMA}`, true))
    await assertSucceeds(quitarDe(`audiosProfesional/${AUDIO}`, false))
    await assertSucceeds(cambiarGrupos(db, CORREO[ANA], []))
    await assertSucceeds(deleteDoc(doc(db, 'grupos', G1)))
    const p = (await leer(PRO, `programasProfesional/${PROGRAMA}`)).data()!
    expect(p.grupos).toEqual([])
    expect(p.gruposDesde).toEqual({})
    await assertFails(leer(ANA, `listasProfesional/${DE_G1}`))
  })

  describe('casos raros', () => {
    it('listas nuevas como las crea la app (para todos): el oyente las ve y la consulta de su app funciona', async () => {
      const db = como(PRO)
      const propia = `${PRO}__propia__4`
      await assertSucceeds(
        setDoc(doc(db, 'listasProfesional', propia), {
          profesionalUid: PRO,
          tipo: 'lista',
          plantillaId: null,
          para: 'todos',
          titulo: 'Nueva',
          descripcion: '',
          estado: 'publicado',
          imagen: null,
          audios: [],
          actualizadoEn: serverTimestamp(),
          creadoEn: serverTimestamp(),
        }),
      )
      await assertSucceeds(
        setDoc(doc(db, 'listasProfesional', `${PRO}__plantilla__dormir`), {
          profesionalUid: PRO,
          tipo: 'lista',
          plantillaId: 'dormir',
          para: 'todos',
          titulo: '',
          descripcion: '',
          estado: 'publicado',
          imagen: null,
          audios: [],
          actualizadoEn: serverTimestamp(),
          creadoEn: serverTimestamp(),
        }),
      )
      // actualizarLista no toca «para»: sigue siendo para todos.
      await assertSucceeds(
        updateDoc(doc(db, 'listasProfesional', propia), {
          titulo: 'Otra',
          descripcion: '',
          estado: 'publicado',
          imagen: null,
          audios: [],
          actualizadoEn: serverTimestamp(),
        }),
      )
      await assertSucceeds(leer(ANA, `listasProfesional/${propia}`))
      const consulta = await getDocs(
        query(
          collection(como(ANA), 'listasProfesional'),
          where('profesionalUid', '==', PRO),
          where('estado', '==', 'publicado'),
          where('para', '==', 'todos'),
        ),
      )
      expect(consulta.docs.map((d) => d.id).sort()).toEqual(
        [PARA_TODOS, propia, `${PRO}__plantilla__dormir`].sort(),
      )
    })

    it('en pausa: no ve nada; se le pueden cambiar los grupos; quitarla y volver a añadirla la deja activa', async () => {
      const db = como(PRO)
      await assertSucceeds(
        updateDoc(doc(db, vinculo(ANA)), { estado: 'pausado', estadoCambiadoEn: serverTimestamp() }),
      )
      await assertFails(leer(ANA, `listasProfesional/${PARA_TODOS}`))
      await assertFails(leer(ANA, `listasProfesional/${DE_G1}`))
      await assertSucceeds(cambiarGrupos(db, CORREO[ANA], [G1, G2]))
      await assertFails(leer(ANA, `listasProfesional/${DE_G2}`))
      await assertSucceeds(quitar(db, CORREO[ANA]))
      expect((await leer(PRO, vinculo(ANA))).data()?.estado).toBe('inactivo')
      await assertSucceeds(anadir(db, CORREO[ANA], []))
      await assertSucceeds(entrar(ANA))
      const v = (await leer(ANA, vinculo(ANA))).data()!
      expect(v.estado).toBe('activo')
      expect(v.grupos).toEqual([])
      await assertSucceeds(leer(ANA, `listasProfesional/${PARA_TODOS}`))
    })

    it('inactiva: el profesional no le cambia los grupos ni la pausa, y ella no se reactiva sin estar en la lista', async () => {
      const db = como(PRO)
      await assertSucceeds(quitar(db, CORREO[ANA]))
      await assertFails(updateDoc(doc(db, vinculo(ANA)), { grupos: [G2], gruposDesde: {} }))
      await assertFails(
        updateDoc(doc(db, vinculo(ANA)), { estado: 'pausado', estadoCambiadoEn: serverTimestamp() }),
      )
      await assertFails(
        updateDoc(doc(como(ANA), vinculo(ANA)), {
          estado: 'activo',
          estadoCambiadoEn: serverTimestamp(),
          grupos: [],
          gruposDesde: {},
        }),
      )
    })

    it('10 grupos por persona sí; 11, no (ni en la entrada ni al invitar)', async () => {
      const db = como(PRO)
      const diez = Array.from({ length: 10 }, (_, i) => `${PRO}__grupo__AAAAAAAAAAAAAAAAAA${String(i).padStart(2, '0')}`)
      await assertSucceeds(cambiarGrupos(db, CORREO[ANA], diez))
      await assertFails(cambiarGrupos(db, CORREO[ANA], [...diez, G1]))
      await assertFails(anadir(db, CORREO[NUEVO], [...diez, G1]))
    })

    it('500 Gmails: el 501 no entra', async () => {
      await sembrar(`invitaciones/${PRO}`, {
        token: 'lucia-Ab3dE5fG7hJ9kL1mN2pQ',
        creadoEn: ahora,
        invitados: 500,
        ultimoCorreo: CORREO[ANA],
      })
      await assertFails(anadir(como(PRO), CORREO[NUEVO], []))
    })

    it('grupo eliminado con una persona que aún no ha entrado: solo cambia su entrada; al entrar, no tiene ese grupo', async () => {
      const db = como(PRO)
      await assertSucceeds(anadir(db, CORREO[NUEVO], [G1, G2]))
      await assertSucceeds(cambiarGrupos(db, CORREO[NUEVO], [G2]))
      await assertSucceeds(deleteDoc(doc(db, 'grupos', G1)))
      await assertSucceeds(entrar(NUEVO))
      expect((await leer(NUEVO, vinculo(NUEVO))).data()?.grupos).toEqual([G2])
      await assertFails(leer(NUEVO, `listasProfesional/${DE_G1}`))
    })

    it('un oyente no lee ningún grupo, ni el suyo, ni la lista de Gmails', async () => {
      await assertFails(leer(ANA, `grupos/${G1}`))
      await assertFails(
        getDocs(query(collection(como(ANA), 'invitados'), where('profesionalUid', '==', PRO))),
      )
      // Su propia entrada (por su correo), sí: así entra.
      await assertSucceeds(
        getDocs(query(collection(como(ANA), 'invitados'), where('correo', '==', CORREO[ANA]))),
      )
    })

  })
})
