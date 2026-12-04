import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import { deleteObject, getBlob, ref, uploadBytes } from 'firebase/storage'
import { auth, db, storage } from '../../lib/firebase'
import {
  cambioDeGrupos,
  errorGruposDePersona,
  gruposDesdeCampo,
  gruposDesdeDesdeCampo,
} from '../grupos/modelo'
import { rutaFoto } from '../perfilProfesional/fotos/fotoService'
import { idVinculo } from '../perfilProfesional/modelo'
import {
  MAX_INVITADOS,
  enlaceDesdeDocumento,
  generarToken,
  idInvitado,
  invitadoDesdeDocumento,
  normalizarCorreo,
  ordenarInvitados,
  type EnlacePublico,
  type Invitado,
} from './modelo'

/** Lo del perfil que se copia a la página de invitación. */
export type DatosParaEnlace = {
  nombre: string
  frase: string
  fotoPrincipalId: string | null
}

const rutaFotoInvitacion = (token: string) => `invitaciones/${token}/foto`
const recortar = (t: string, max: number) => t.trim().slice(0, max)

const copiaPublica = (uid: string, datos: DatosParaEnlace) => ({
  profesionalUid: uid,
  nombre: recortar(datos.nombre, 80),
  frase: recortar(datos.frase, 160),
  foto: null,
  creadoEn: serverTimestamp(),
  actualizadoEn: serverTimestamp(),
})

/** El token del enlace actual del profesional, o null si aún no tiene. */
export async function leerMiToken(uid: string) {
  const snap = await getDoc(doc(db, 'invitaciones', uid))
  const token = snap.data()?.token
  return typeof token === 'string' ? token : null
}

/**
 * Copia (o quita) la foto principal en invitaciones/{token}/foto y lo anota
 * en la copia pública. Si falla, la página enseña las iniciales: no es
 * motivo para dejar al profesional sin enlace.
 */
async function copiarFoto(
  uid: string,
  token: string,
  fotoPrincipalId: string | null,
  fotoActual: string | null,
) {
  if (fotoPrincipalId === fotoActual) return
  try {
    if (fotoPrincipalId) {
      const blob = await getBlob(
        ref(storage, rutaFoto(uid, fotoPrincipalId, 'cuadrada')),
      )
      await uploadBytes(ref(storage, rutaFotoInvitacion(token)), blob, {
        contentType: blob.type || 'image/webp',
        cacheControl: 'public, max-age=3600',
      })
    } else {
      await borrarFotoInvitacion(token)
    }
    await updateDoc(doc(db, 'enlacesInvitacion', token), {
      foto: fotoPrincipalId,
      actualizadoEn: serverTimestamp(),
    })
  } catch (error) {
    console.error('No se pudo copiar la foto a la invitación', error)
  }
}

async function borrarFotoInvitacion(token: string) {
  try {
    await deleteObject(ref(storage, rutaFotoInvitacion(token)))
  } catch (error) {
    if ((error as { code?: string }).code !== 'storage/object-not-found') throw error
  }
}

/**
 * El enlace del profesional: el que ya tiene o, la primera vez, uno nuevo
 * (su token y su copia pública, en una sola escritura; después, la foto).
 * La cuenta de correos de su lista empieza a cero.
 */
export async function obtenerOCrearEnlace(uid: string, datos: DatosParaEnlace) {
  const actual = await leerMiToken(uid)
  if (actual) return actual
  const token = generarToken(datos.nombre)
  const lote = writeBatch(db)
  lote.set(doc(db, 'invitaciones', uid), {
    token,
    creadoEn: serverTimestamp(),
    invitados: 0,
    ultimoCorreo: null,
  })
  lote.set(doc(db, 'enlacesInvitacion', token), copiaPublica(uid, datos))
  await lote.commit()
  await copiarFoto(uid, token, datos.fotoPrincipalId, null)
  return token
}

/**
 * «Cambiar enlace»: el viejo deja de funcionar al momento (se borra en la
 * misma escritura que se crea el nuevo). La lista de correos no cambia.
 */
export async function cambiarEnlace(
  uid: string,
  tokenViejo: string,
  datos: DatosParaEnlace,
) {
  // La foto del viejo, antes: después ya no se puede (su enlace no existe).
  await borrarFotoInvitacion(tokenViejo).catch((error) =>
    console.error('No se pudo borrar la foto del enlace viejo', error),
  )
  const token = generarToken(datos.nombre)
  const lote = writeBatch(db)
  lote.update(doc(db, 'invitaciones', uid), { token, creadoEn: serverTimestamp() })
  lote.delete(doc(db, 'enlacesInvitacion', tokenViejo))
  lote.set(doc(db, 'enlacesInvitacion', token), copiaPublica(uid, datos))
  await lote.commit()
  await copiarFoto(uid, token, datos.fotoPrincipalId, null)
  return token
}

/**
 * Al guardar el perfil: la página de invitación enseña el nombre, la frase y
 * la foto nuevos. Sin enlace, no hace nada. Si falla, no interrumpe el
 * guardado del perfil.
 */
export async function sincronizarEnlace(uid: string, datos: DatosParaEnlace) {
  try {
    const token = await leerMiToken(uid)
    if (!token) return
    const snap = await getDoc(doc(db, 'enlacesInvitacion', token))
    const enlace = enlaceDesdeDocumento(snap.data())
    if (!enlace) return
    const nombre = recortar(datos.nombre, 80)
    const frase = recortar(datos.frase, 160)
    if (nombre !== enlace.nombre || frase !== enlace.frase) {
      await updateDoc(doc(db, 'enlacesInvitacion', token), {
        nombre,
        frase,
        actualizadoEn: serverTimestamp(),
      })
    }
    await copiarFoto(uid, token, datos.fotoPrincipalId, enlace.foto)
  } catch (error) {
    console.error('No se pudo actualizar la página de invitación', error)
  }
}

// ---------- Página /i/{token} ----------

/** La copia pública del enlace (también sin sesión); null si no existe. */
export async function leerEnlacePublico(token: string): Promise<EnlacePublico | null> {
  const snap = await getDoc(doc(db, 'enlacesInvitacion', token))
  return snap.exists() ? enlaceDesdeDocumento(snap.data()) : null
}

/** URL local (blob:) de la foto de la invitación. Hay que revocarla al salir. */
export async function descargarFotoInvitacion(token: string) {
  const blob = await getBlob(ref(storage, rutaFotoInvitacion(token)))
  return URL.createObjectURL(blob)
}

/**
 * Su vínculo con ese profesional: activo, en pausa o ninguno (también si
 * está inactivo: ya no está en su lista y no tiene acceso a nada).
 */
export async function leerVinculo(profesionalUid: string, uid: string) {
  const snap = await getDoc(doc(db, 'vinculos', idVinculo(profesionalUid, uid)))
  if (!snap.exists()) return null
  const estado = snap.data()?.estado
  if (estado === 'activo') return 'activo' as const
  return estado === 'inactivo' ? null : ('pausado' as const)
}

// ---------- La lista de correos (panel) ----------

/** La lista del profesional con sesión, en vivo y en orden alfabético. */
export function escucharMisInvitados(
  uid: string,
  onLista: (lista: Invitado[]) => void,
  onError?: (error: Error) => void,
) {
  return onSnapshot(
    query(
      collection(db, 'invitados'),
      where('profesionalUid', '==', uid),
      limit(MAX_INVITADOS),
    ),
    (snap) =>
      onLista(
        ordenarInvitados(
          snap.docs.flatMap((d) => {
            const i = invitadoDesdeDocumento(d.data({ serverTimestamps: 'estimate' }))
            return i ? [i] : []
          }),
        ),
      ),
    (error) => onError?.(error),
  )
}

/** Error de la lista que se puede enseñar tal cual. */
export class ErrorLista extends Error {}

/**
 * Añade un correo a la lista y lo cuenta, en la misma escritura (las reglas
 * lo exigen, con el límite). En una transacción: si se añade otro a la vez
 * desde otra pestaña, se vuelve a intentar con la cuenta buena. Con
 * `grupos`, entra ya en esos grupos («Añadir también a un grupo»).
 */
export async function anadirInvitado(
  uid: string,
  correo: string,
  grupos: readonly string[] = [],
) {
  const problema = errorGruposDePersona(grupos)
  if (problema) throw new ErrorLista(problema)
  const c = normalizarCorreo(correo)
  const cuenta = doc(db, 'invitaciones', uid)
  const entrada = doc(db, 'invitados', idInvitado(uid, c))
  await runTransaction(db, async (tx) => {
    const datos = await tx.get(cuenta)
    const existente = await tx.get(entrada)
    if (existente.exists()) throw new ErrorLista('Ese correo ya está en tu lista.')
    const n = (datos.data()?.invitados as number | undefined) ?? 0
    if (n >= MAX_INVITADOS)
      throw new ErrorLista(
        `Tu lista ya tiene ${MAX_INVITADOS} correos, el máximo por ahora.`,
      )
    tx.set(entrada, {
      profesionalUid: uid,
      correo: c,
      oyenteUid: null,
      creadoEn: serverTimestamp(),
      ...(grupos.length > 0 ? cambioDeGrupos({}, grupos, serverTimestamp()) : {}),
    })
    tx.update(cuenta, { invitados: n + 1, ultimoCorreo: c })
  })
}

/**
 * Quita un correo de la lista. Si esa persona ya había entrado, su vínculo
 * pasa a 'inactivo' en la misma escritura: pierde el acceso al momento y
 * sigue como oyente normal. Se conserva todo lo suyo (vínculo, envíos,
 * audios hechos para ella, programas y tu nota privada): si la vuelves a
 * añadir, lo recupera al entrar.
 */
export async function quitarInvitado(uid: string, correo: string) {
  const c = normalizarCorreo(correo)
  const cuenta = doc(db, 'invitaciones', uid)
  const entrada = doc(db, 'invitados', idInvitado(uid, c))
  await runTransaction(db, async (tx) => {
    const datos = await tx.get(cuenta)
    const actual = await tx.get(entrada)
    if (!actual.exists()) return
    const n = (datos.data()?.invitados as number | undefined) ?? 0
    const oyenteUid = actual.data()?.oyenteUid
    if (typeof oyenteUid === 'string' && oyenteUid) {
      const vinculo = doc(db, 'vinculos', idVinculo(uid, oyenteUid))
      const v = await tx.get(vinculo)
      if (v.exists() && v.data()?.estado !== 'inactivo')
        tx.update(vinculo, {
          estado: 'inactivo',
          estadoCambiadoEn: serverTimestamp(),
        })
    }
    tx.delete(entrada)
    tx.update(cuenta, { invitados: Math.max(0, n - 1), ultimoCorreo: c })
  })
}

/**
 * Cambia los grupos de una persona de la lista: su entrada y, si ya ha
 * entrado, su vínculo, en la misma escritura (las reglas exigen que sean
 * iguales). Los grupos que ya tenía conservan su fecha.
 * `nuevos`: los grupos que tendrá, o una función que los calcula a partir
 * de los que tiene guardados ahora (así, añadir o quitar uno no pisa otro
 * cambio hecho a la vez desde otra pestaña).
 */
export async function cambiarGruposDeInvitado(
  uid: string,
  correo: string,
  nuevos: readonly string[] | ((actuales: string[]) => string[]),
) {
  if (typeof nuevos !== 'function') {
    const problema = errorGruposDePersona(nuevos)
    if (problema) throw new ErrorLista(problema)
  }
  const c = normalizarCorreo(correo)
  const entrada = doc(db, 'invitados', idInvitado(uid, c))
  await runTransaction(db, async (tx) => {
    const actual = await tx.get(entrada)
    if (!actual.exists()) throw new ErrorLista('Ese correo ya no está en tu lista.')
    const datos = actual.data()
    const grupos =
      typeof nuevos === 'function' ? nuevos(gruposDesdeCampo(datos.grupos)) : nuevos
    const problema = errorGruposDePersona(grupos)
    if (problema) throw new ErrorLista(problema)
    const cambio = cambioDeGrupos(
      gruposDesdeDesdeCampo(datos.gruposDesde),
      grupos,
      serverTimestamp(),
    )
    const oyenteUid = typeof datos.oyenteUid === 'string' ? datos.oyenteUid : null
    if (oyenteUid) {
      const vinculo = doc(db, 'vinculos', idVinculo(uid, oyenteUid))
      const v = await tx.get(vinculo)
      if (v.exists() && v.data()?.estado !== 'inactivo') tx.update(vinculo, cambio)
    }
    tx.update(entrada, cambio)
  })
}

/**
 * Quita un grupo a todas las personas que lo tienen (entrada y vínculo a la
 * vez, como en `cambiarGruposDeInvitado`). Al eliminar un grupo.
 */
export async function quitarGrupoATodos(
  uid: string,
  grupoId: string,
  lista: readonly Invitado[],
) {
  for (const i of lista) {
    if (!i.grupos.includes(grupoId)) continue
    await cambiarGruposDeInvitado(uid, i.correo, (actuales) =>
      actuales.filter((g) => g !== grupoId),
    )
  }
}

// ---------- Acceso de quien está en una lista ----------

/** La persona con sesión, con su correo verificado (o null). */
function personaConCorreo() {
  const usuario = auth.currentUser
  if (!usuario?.email || !usuario.emailVerified) return null
  return { uid: usuario.uid, correo: normalizarCorreo(usuario.email) }
}

/** Nombre de la cuenta de Google (el que se guarda en su vínculo). */
async function nombreDeLaCuenta() {
  const usuario = auth.currentUser
  if (!usuario) return ''
  const { claims } = await usuario.getIdTokenResult()
  const nombre =
    typeof claims.name === 'string' ? claims.name : (usuario.displayName ?? '')
  return nombre.slice(0, 100)
}

/**
 * Da acceso al contenido de un profesional a quien está en su lista: crea su
 * vínculo (con los grupos de su entrada) y anota su uid en la entrada, en la
 * misma escritura. Si ya tenía un vínculo inactivo (le quitaron de la lista
 * y le han vuelto a añadir), lo reactiva: recupera todo lo suyo.
 */
async function activarAcceso(
  e: Invitado,
  uid: string,
  correo: string,
  vinculoInactivo: boolean,
) {
  const { profesionalUid } = e
  const lote = writeBatch(db)
  const vinculo = doc(db, 'vinculos', idVinculo(profesionalUid, uid))
  const grupos = { grupos: e.grupos, gruposDesde: e.gruposDesde }
  if (vinculoInactivo) {
    lote.update(vinculo, {
      estado: 'activo',
      estadoCambiadoEn: serverTimestamp(),
      oyenteNombre: await nombreDeLaCuenta(),
      ...grupos,
    })
  } else {
    lote.set(vinculo, {
      profesionalUid,
      oyenteUid: uid,
      estado: 'activo',
      creadoEn: serverTimestamp(),
      oyenteNombre: await nombreDeLaCuenta(),
      oyenteEmail: correo,
      ...(e.grupos.length > 0 ? grupos : {}),
    })
  }
  lote.update(doc(db, 'invitados', idInvitado(profesionalUid, correo)), {
    oyenteUid: uid,
  })
  await lote.commit()
}

/**
 * Accesos que se están activando ahora (desde la página del enlace y desde
 * la app a la vez): el segundo espera al primero en vez de repetirlo.
 */
const enCurso = new Map<string, Promise<boolean>>()

/** Activa una entrada si aún no tiene acceso. true si lo acaba de activar. */
function activarEntrada(e: Invitado, uid: string, correo: string) {
  const clave = idVinculo(e.profesionalUid, uid)
  const previa = enCurso.get(clave)
  if (previa) return previa.then(() => false)
  const promesa = (async () => {
    try {
      const actual = await getDoc(doc(db, 'vinculos', clave))
      const inactivo = actual.exists() && actual.data()?.estado === 'inactivo'
      if (e.oyenteUid === uid && actual.exists() && !inactivo) return false
      await activarAcceso(e, uid, correo, inactivo)
      return true
    } catch (error) {
      // Le han quitado de la lista justo ahora, o sin conexión: sin acceso,
      // y sin ningún error para la persona.
      console.warn('No se pudo activar un acceso', error)
      return false
    } finally {
      enCurso.delete(clave)
    }
  })()
  enCurso.set(clave, promesa)
  return promesa
}

/**
 * Activa las entradas que aún no tienen acceso (sin su uid, o sin su
 * vínculo). Devuelve los profesionales a los que acaba de tener acceso.
 */
async function activarEntradas(entradas: Invitado[], uid: string, correo: string) {
  const nuevos: string[] = []
  for (const e of entradas) {
    if (e.profesionalUid === uid) continue
    if (await activarEntrada(e, uid, correo)) nuevos.push(e.profesionalUid)
  }
  return nuevos
}

const entradasDe = (docs: { data: () => Record<string, unknown> }[]) =>
  docs.flatMap((d) => {
    const e = invitadoDesdeDocumento(d.data())
    return e ? [e] : []
  })

/**
 * Si el correo de la persona con sesión está en la lista de algún
 * profesional y aún no tiene acceso, se lo da. Devuelve los profesionales a
 * los que acaba de tener acceso. Si no está en ninguna lista (o algo falla),
 * no pasa nada: sigue como oyente normal.
 */
export async function activarMisAccesos(): Promise<string[]> {
  const persona = personaConCorreo()
  if (!persona) return []
  try {
    const snap = await getDocs(
      query(collection(db, 'invitados'), where('correo', '==', persona.correo)),
    )
    return await activarEntradas(entradasDe(snap.docs), persona.uid, persona.correo)
  } catch (error) {
    console.warn('No se pudieron comprobar tus accesos', error)
    return []
  }
}

/**
 * Al entrar: si el nombre de su cuenta de Google ha cambiado, lo pone en sus
 * vínculos (también los que están en pausa), sin que se note. Las reglas
 * solo dejan poner el nombre actual de su cuenta, y nada más. Si falla, no
 * pasa nada.
 */
export async function actualizarMiNombreEnVinculos() {
  const usuario = auth.currentUser
  if (!usuario) return
  try {
    const { claims } = await usuario.getIdTokenResult()
    if (typeof claims.name !== 'string') return
    const nombre = claims.name
    const snap = await getDocs(
      query(collection(db, 'vinculos'), where('oyenteUid', '==', usuario.uid)),
    )
    for (const d of snap.docs) {
      if (d.data().oyenteNombre === nombre) continue
      await updateDoc(doc(db, 'vinculos', d.id), { oyenteNombre: nombre })
    }
  } catch (error) {
    console.warn('No se pudo actualizar tu nombre en tus vínculos', error)
  }
}

/**
 * Escucha en vivo las entradas con el correo de la persona con sesión: si un
 * profesional la añade a su lista mientras está dentro, tiene acceso al
 * momento. Llama a `onNuevos` con los profesionales a los que acaba de tener
 * acceso. Sin correo verificado, no hace nada.
 */
export function escucharMisAccesos(onNuevos: (profesionales: string[]) => void) {
  const persona = personaConCorreo()
  if (!persona) return () => {}
  let activo = true
  let cola = Promise.resolve()
  const cancelar = onSnapshot(
    query(collection(db, 'invitados'), where('correo', '==', persona.correo)),
    (snap) => {
      const entradas = entradasDe(snap.docs)
      // Una tanda detrás de otra.
      cola = cola.then(async () => {
        if (!activo) return
        const nuevos = await activarEntradas(entradas, persona.uid, persona.correo)
        if (activo && nuevos.length > 0) onNuevos(nuevos)
      })
    },
    (error) => console.warn('No se pudieron escuchar tus accesos', error),
  )
  return () => {
    activo = false
    cancelar()
  }
}
