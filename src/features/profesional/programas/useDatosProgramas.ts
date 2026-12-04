import { useEffect, useMemo, useState } from 'react'
import { escucharMiBiblioteca } from '../../audiosProfesional/audioProfesionalService'
import type { AudioProfesional } from '../../audiosProfesional/modelo'
import type { OyenteDelProfesional } from '../../perfilProfesional/modelo'
import { escucharMisOyentes } from '../../perfilProfesional/perfilService'
import type {
  AccesoPrograma,
  ProgramaProfesional,
} from '../../programasProfesional/modelo'
import {
  escucharAccesosDeMisProgramas,
  escucharMisProgramas,
} from '../../programasProfesional/programaService'

export type DatosProgramas = {
  uid: string
  programas: ProgramaProfesional[] | null
  /** Las personas de cada programa privado, por id del programa. */
  accesosPorPrograma: Map<string, AccesoPrograma[]>
  biblioteca: AudioProfesional[] | null
  oyentes: OyenteDelProfesional[] | null
  error: boolean
}

/**
 * Lo que necesitan la pestaña «Programas» y la página de un programa: sus
 * programas, sus personas, su Biblioteca y sus oyentes, en vivo. Mientras
 * está montada, la página «Listas y programas» mantiene al día quién puede
 * oír cada audio de Biblioteca (ProveedorAccesos).
 */
export function useDatosProgramas(uid: string): DatosProgramas {
  const [programas, setProgramas] = useState<ProgramaProfesional[] | null>(null)
  const [accesos, setAccesos] = useState<AccesoPrograma[] | null>(null)
  const [biblioteca, setBiblioteca] = useState<AudioProfesional[] | null>(null)
  const [oyentes, setOyentes] = useState<OyenteDelProfesional[] | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    const fallo = () => setError(true)
    const cancelar = [
      escucharMisProgramas(uid, setProgramas, fallo),
      escucharAccesosDeMisProgramas(uid, setAccesos, fallo),
      escucharMiBiblioteca(uid, setBiblioteca, fallo),
      escucharMisOyentes(uid, setOyentes, fallo),
    ]
    return () => cancelar.forEach((c) => c())
  }, [uid])

  const accesosPorPrograma = useMemo(() => {
    const mapa = new Map<string, AccesoPrograma[]>()
    for (const a of accesos ?? []) {
      mapa.set(a.programaId, [...(mapa.get(a.programaId) ?? []), a])
    }
    return mapa
  }, [accesos])

  return {
    uid,
    programas: accesos ? programas : null,
    accesosPorPrograma,
    biblioteca,
    oyentes,
    error,
  }
}
