import { deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore'
import { db } from '../../lib/firebase'
import { idVinculo } from '../perfilProfesional/modelo'
import type { DatosDeAccesos } from '../programasProfesional/accesos'
import { guardarConAccesos } from '../programasProfesional/escribirConAccesos'
import { AHORA, type Operacion } from '../programasProfesional/planEscritura'
import { borrarAudio } from './audioProfesionalService'
import { MAX_NOTA_ENVIO, idEnvio, type AudioProfesional, type EnvioAudio } from './modelo'
import { loQueSeBorra } from './paraUnaPersona'

const limpiarNota = (nota: string) => nota.trim().slice(0, MAX_NOTA_ENVIO)

/**
 * Envía audios de la Biblioteca a una persona (con vínculo activo: lo
 * exigen las reglas), con una nota opcional, y en la misma escritura los
 * pone en la lista de su vínculo (lo que mira Storage).
 */
export async function enviarConNota(
  profesionalUid: string,
  accesos: DatosDeAccesos,
  oyenteUid: string,
  audioIds: readonly string[],
  nota: string,
) {
  const yaTiene = new Set(
    accesos.envios.filter((e) => e.oyenteUid === oyenteUid).map((e) => e.audioId),
  )
  const nuevos = audioIds.filter((id) => !yaTiene.has(id))
  if (nuevos.length === 0) return
  const texto = limpiarNota(nota)
  const principal: Operacion[] = nuevos.map((audioId) => ({
    tipo: 'set',
    ruta: `enviosAudio/${idEnvio(audioId, oyenteUid)}`,
    datos: {
      profesionalUid,
      audioId,
      oyenteUid,
      creadoEn: AHORA,
      ...(texto ? { nota: texto, actualizadoEn: AHORA } : {}),
    },
  }))
  const envios: EnvioAudio[] = [
    ...accesos.envios,
    ...nuevos.map((audioId) => ({
      id: idEnvio(audioId, oyenteUid),
      profesionalUid,
      audioId,
      oyenteUid,
      creadoEn: null,
      nota: texto,
    })),
  ]
  // Si el audio es nuevo (subido ahora para ella), aún no está en los datos.
  const biblioteca = [
    ...accesos.biblioteca,
    ...nuevos
      .filter((id) => !accesos.biblioteca.some((a) => a.id === id))
      .map(
        (id) =>
          ({
            id,
            tipo: 'biblioteca',
            hechoPara: oyenteUid,
            publicoEnAudios: false,
            enProgramaPublico: false,
            grupos: [],
          }) as unknown as AudioProfesional,
      ),
  ]
  await guardarConAccesos(profesionalUid, { ...accesos, biblioteca }, {
    principal,
    despues: { envios },
  })
}

/** Cambia la nota de un audio enviado (vacía, sin nota). */
export async function cambiarNota(audioId: string, oyenteUid: string, nota: string) {
  await updateDoc(doc(db, 'enviosAudio', idEnvio(audioId, oyenteUid)), {
    nota: limpiarNota(nota),
    actualizadoEn: serverTimestamp(),
  })
}

/**
 * Le quita un audio enviado: el envío y, en la misma escritura, el audio
 * de la lista de su vínculo (salvo que lo tenga por otra cosa). El audio
 * sigue en la Biblioteca.
 */
export async function retirarAudio(
  profesionalUid: string,
  accesos: DatosDeAccesos,
  envio: Pick<EnvioAudio, 'audioId' | 'oyenteUid'>,
) {
  const id = idEnvio(envio.audioId, envio.oyenteUid)
  await guardarConAccesos(profesionalUid, accesos, {
    principal: [],
    quitan: [{ tipo: 'delete', ruta: `enviosAudio/${id}` }],
    despues: { envios: accesos.envios.filter((e) => e.id !== id) },
  })
}

/**
 * «Eliminar sus audios» de una persona inactiva (ya no está en tu lista):
 * lo borra todo y no se puede deshacer.
 * 1. Sus envíos y sus accesos a listas y programas, con sus accesos.
 * 2. Los audios «Hecho para» ella y sus audios personales de antes (con
 *    sus archivos).
 * 3. Tu nota privada sobre ella y, al final, su vínculo (su registro).
 * Si algo falla a medias se puede repetir: lo que ya se borró no vuelve.
 */
export async function eliminarAudiosDePersona(
  profesionalUid: string,
  accesos: DatosDeAccesos,
  oyenteUid: string,
  personales: readonly AudioProfesional[],
) {
  const borrar = loQueSeBorra(oyenteUid, {
    envios: accesos.envios,
    biblioteca: accesos.biblioteca,
    personales,
    accesosPrograma: accesos.accesos,
    accesosLista: accesos.accesosLista ?? [],
  })
  await guardarConAccesos(profesionalUid, accesos, {
    principal: [],
    quitan: [
      ...borrar.envios.map((e): Operacion => ({ tipo: 'delete', ruta: `enviosAudio/${e.id}` })),
      ...borrar.accesosPrograma.map((a): Operacion => ({ tipo: 'delete', ruta: `accesosPrograma/${a.id}` })),
      ...borrar.accesosLista.map(
        (a): Operacion => ({ tipo: 'delete', ruta: `accesosLista/${a.listaId}__${a.oyenteUid}` }),
      ),
    ],
    despues: {
      envios: accesos.envios.filter((e) => e.oyenteUid !== oyenteUid),
      accesos: accesos.accesos.filter((a) => a.oyenteUid !== oyenteUid),
      accesosLista: (accesos.accesosLista ?? []).filter((a) => a.oyenteUid !== oyenteUid),
    },
  })
  for (const audio of [...borrar.hechosParaElla, ...borrar.personales]) await borrarAudio(audio)
  await deleteDoc(doc(db, 'notasPrivadas', profesionalUid, 'oyentes', oyenteUid))
  await deleteDoc(doc(db, 'vinculos', idVinculo(profesionalUid, oyenteUid)))
}
