import { useEffect, useState } from 'react'
import {
  escucharMisAudiosGenerales,
  escucharMisAudiosPersonales,
} from '../../audiosProfesional/audioProfesionalService'
import type { AudioProfesional } from '../../audiosProfesional/modelo'
import {
  escucharAccesosDeMisListas,
  escucharMisListas,
} from '../../listasProfesional/listaProfesionalService'
import type { ListaProfesional } from '../../listasProfesional/modelo'
import type {
  AccesoPrograma,
  ProgramaProfesional,
} from '../../programasProfesional/modelo'
import {
  escucharAccesosDeMisProgramas,
  escucharMisProgramas,
} from '../../programasProfesional/programaService'

export type Contenido = {
  generales: AudioProfesional[]
  personales: AudioProfesional[]
  listas: ListaProfesional[]
  programas: ProgramaProfesional[]
  accesosPrograma: AccesoPrograma[]
  accesosLista: { listaId: string; oyenteUid: string }[]
}

/**
 * Lo que el profesional puede dar a sus oyentes (audios, listas, programas y
 * sus accesos), en vivo: para «Qué puede ver» en la ficha y para la página
 * de un grupo. null mientras carga; `error` si algo no se pudo leer.
 */
export function useContenido(uid: string, intento = 0) {
  const [generales, setGenerales] = useState<AudioProfesional[] | null>(null)
  const [personales, setPersonales] = useState<AudioProfesional[] | null>(null)
  const [listas, setListas] = useState<ListaProfesional[] | null>(null)
  const [programas, setProgramas] = useState<ProgramaProfesional[] | null>(null)
  const [accesosPrograma, setAccesosPrograma] = useState<AccesoPrograma[] | null>(null)
  const [accesosLista, setAccesosLista] = useState<Contenido['accesosLista'] | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    setError(false)
    const fallo = () => setError(true)
    const parar = [
      escucharMisAudiosGenerales(uid, setGenerales, fallo),
      escucharMisAudiosPersonales(uid, setPersonales, fallo),
      escucharMisListas(uid, setListas, fallo),
      escucharMisProgramas(uid, setProgramas, fallo),
      escucharAccesosDeMisProgramas(uid, setAccesosPrograma, fallo),
      escucharAccesosDeMisListas(uid, setAccesosLista, fallo),
    ]
    return () => parar.forEach((p) => p())
  }, [uid, intento])

  const contenido: Contenido | null =
    generales && personales && listas && programas && accesosPrograma && accesosLista
      ? { generales, personales, listas, programas, accesosPrograma, accesosLista }
      : null
  return { contenido, error }
}
