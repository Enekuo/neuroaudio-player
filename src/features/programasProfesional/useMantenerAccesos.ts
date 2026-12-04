import { useEffect, useMemo, useRef, useState } from 'react'
import {
  escucharMiBiblioteca,
  escucharMisAudiosGenerales,
  escucharMisEnvios,
} from '../audiosProfesional/audioProfesionalService'
import type { AudioProfesional, EnvioAudio } from '../audiosProfesional/modelo'
import {
  escucharAccesosDeMisListas,
  escucharMisListas,
} from '../listasProfesional/listaProfesionalService'
import type { ListaProfesional } from '../listasProfesional/modelo'
import type { OyenteDelProfesional } from '../perfilProfesional/modelo'
import { escucharMisOyentes } from '../perfilProfesional/perfilService'
import { calcularAccesos, type AccesoLista, type DatosDeAccesos } from './accesos'
import { repararAccesos } from './escribirConAccesos'
import type { AccesoPrograma, ProgramaProfesional } from './modelo'
import {
  escucharAccesosDeMisProgramas,
  escucharMisProgramas,
} from './programaService'

type Datos = {
  biblioteca: AudioProfesional[] | null
  generales: AudioProfesional[] | null
  envios: EnvioAudio[] | null
  programas: ProgramaProfesional[] | null
  accesos: AccesoPrograma[] | null
  listas: ListaProfesional[] | null
  accesosLista: AccesoLista[] | null
  oyentes: OyenteDelProfesional[] | null
}

const VACIO: Datos = {
  biblioteca: null,
  generales: null,
  envios: null,
  programas: null,
  accesos: null,
  listas: null,
  accesosLista: null,
  oyentes: null,
}

/**
 * Todo lo que decide quién oye cada audio (ver accesos.ts), en vivo: null
 * mientras carga o si algo no se pudo leer. Lo usan las páginas que cambian
 * listas, programas o quién los tiene, para guardar el cambio y sus accesos
 * en la misma escritura (guardarConAccesos).
 */
export function useDatosAccesos(uid: string) {
  const [datos, setDatos] = useState<Datos>(VACIO)
  const [error, setError] = useState(false)

  useEffect(() => {
    setDatos(VACIO)
    setError(false)
    const poner =
      <K extends keyof Datos>(clave: K) =>
      (valor: NonNullable<Datos[K]>) =>
        setDatos((d) => ({ ...d, [clave]: valor }))
    const fallo = () => setError(true)
    const cancelar = [
      escucharMiBiblioteca(uid, poner('biblioteca'), fallo),
      escucharMisAudiosGenerales(uid, poner('generales'), fallo),
      escucharMisEnvios(uid, poner('envios'), fallo),
      escucharMisProgramas(uid, poner('programas'), fallo),
      escucharAccesosDeMisProgramas(uid, poner('accesos'), fallo),
      escucharMisListas(uid, poner('listas'), fallo),
      escucharAccesosDeMisListas(uid, poner('accesosLista'), fallo),
      escucharMisOyentes(uid, poner('oyentes'), fallo),
    ]
    return () => cancelar.forEach((c) => c())
  }, [uid])

  const listos = useMemo<DatosDeAccesos | null>(() => {
    const d = datos
    if (
      error ||
      !d.biblioteca ||
      !d.generales ||
      !d.envios ||
      !d.programas ||
      !d.accesos ||
      !d.listas ||
      !d.accesosLista ||
      !d.oyentes
    )
      return null
    return {
      biblioteca: d.biblioteca,
      generales: d.generales,
      envios: d.envios,
      programas: d.programas,
      accesos: d.accesos,
      listas: d.listas,
      accesosLista: d.accesosLista,
      vinculos: d.oyentes,
    }
  }, [datos, error])

  return { datos: listos, error }
}

/**
 * Mantiene al día, mientras está montado, quién puede oír cada audio de la
 * Biblioteca (ver accesos.ts): lo de cada vínculo y las marcas de cada
 * audio. Repara lo que no cuadre (de antes, o de un cambio que falló a
 * medias), en el orden seguro: primero quita, después da. Solo escribe lo
 * que no cuadra, y no repite una escritura que ya ha fallado. Sin interfaz.
 * Devuelve los datos, para guardar cambios con sus accesos.
 *
 * Lo usan las páginas donde cambian esas cosas: Biblioteca, Audios, Listas
 * y programas, la ficha de un oyente y la página de un grupo.
 */
export function useMantenerAccesos(uid: string) {
  const { datos, error } = useDatosAccesos(uid)
  const intentado = useRef<string | null>(null)
  const enMarcha = useRef(false)
  // Al terminar una escritura se vuelve a mirar (por si cambió algo entre tanto).
  const [pasada, setPasada] = useState(0)

  const cambios = useMemo(() => (datos ? calcularAccesos(datos) : null), [datos])

  useEffect(() => {
    if (!cambios || !datos || enMarcha.current) return
    if (cambios.vinculos.length === 0 && cambios.audios.length === 0) {
      intentado.current = null
      return
    }
    const firma = JSON.stringify(cambios)
    if (firma === intentado.current) return
    intentado.current = firma
    enMarcha.current = true
    repararAccesos(uid, datos)
      .catch((e) =>
        console.error('No se pudieron actualizar los accesos de Biblioteca', e),
      )
      .finally(() => {
        enMarcha.current = false
        setPasada((n) => n + 1)
      })
  }, [cambios, datos, uid, pasada])

  return { datos, error }
}
