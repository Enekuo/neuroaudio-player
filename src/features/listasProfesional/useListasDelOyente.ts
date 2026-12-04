import { useEffect, useMemo, useState } from 'react'
import { escucharMiVinculo, type MiVinculo } from '../perfilProfesional/perfilService'
import { usePorId } from '../programasProfesional/useProgramasDelOyente'
import {
  escucharLista,
  escucharListasDeMisGrupos,
  escucharListasPublicadas,
  escucharMisAccesosLista,
} from './listaProfesionalService'
import type { ListaProfesional } from './modelo'

/**
 * Las listas de un profesional para este oyente, en vivo y solo con vínculo
 * activo (`activo`):
 * - paraTodos: las de todos sus oyentes;
 * - deGrupos: las de sus grupos (se ven en el perfil como las demás);
 * - soloMias: las que tiene él solo (van en «Para ti»).
 * null mientras carga. Si algo falla, esa parte queda vacía.
 */
export function useListasDelOyente(
  profesionalUid: string,
  oyenteUid: string | null,
  activo: boolean,
) {
  const [vinculo, setVinculo] = useState<MiVinculo | null>(null)
  const [paraTodos, setParaTodos] = useState<ListaProfesional[] | null>(null)
  const [deGrupos, setDeGrupos] = useState<ListaProfesional[] | null>(null)
  const [idsMias, setIdsMias] = useState<string[] | null>(null)
  const claveGrupos = [...(vinculo?.grupos ?? [])].sort().join(',')

  useEffect(() => {
    if (!activo || !oyenteUid) {
      setParaTodos(null)
      setIdsMias(null)
      setVinculo(null)
      return
    }
    const cancelar = [
      escucharMiVinculo(profesionalUid, oyenteUid, setVinculo),
      escucharListasPublicadas(profesionalUid, setParaTodos, () => setParaTodos([])),
      escucharMisAccesosLista(profesionalUid, oyenteUid, setIdsMias, () => setIdsMias([])),
    ]
    return () => cancelar.forEach((c) => c())
  }, [profesionalUid, oyenteUid, activo])

  useEffect(() => {
    if (!activo || !oyenteUid) {
      setDeGrupos(null)
      return
    }
    return escucharListasDeMisGrupos(
      profesionalUid,
      claveGrupos ? claveGrupos.split(',') : [],
      setDeGrupos,
      () => setDeGrupos([]),
    )
  }, [profesionalUid, oyenteUid, activo, claveGrupos])

  const leidas = usePorId<ListaProfesional | null>(
    activo ? (idsMias ?? []) : [],
    (id, on) => escucharLista(id, on, () => on(null)),
  )

  return useMemo(() => {
    if (!activo || !paraTodos || !deGrupos || !idsMias)
      return { paraTodos: null, deGrupos: null, soloMias: null }
    const faltan = idsMias.some((id) => !(id in leidas))
    const soloMias = idsMias.flatMap((id) => {
      const l = leidas[id]
      return l && l.estado === 'publicado' && l.profesionalUid === profesionalUid ? [l] : []
    })
    const mias = new Set(soloMias.map((l) => l.id))
    return {
      paraTodos,
      // Una de su grupo que además tiene él solo, va solo en «Para ti».
      deGrupos: deGrupos.filter((l) => !mias.has(l.id)),
      soloMias: faltan ? null : soloMias,
    }
  }, [activo, paraTodos, deGrupos, idsMias, leidas, profesionalUid])
}
