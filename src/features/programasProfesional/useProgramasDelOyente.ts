import { useEffect, useMemo, useState } from 'react'
import { escucharAudio } from '../audiosProfesional/audioProfesionalService'
import type { AudioProfesional } from '../audiosProfesional/modelo'
import { escucharMiVinculo, type MiVinculo } from '../perfilProfesional/perfilService'
import { fechaEnGrupo } from '../grupos/modelo'
import { diaUno, type AccesoPrograma, type ProgramaProfesional } from './modelo'
import {
  escucharMisAccesosPrograma,
  escucharPrograma,
  escucharProgramasDeMisGrupos,
  escucharProgramasParaTodos,
  escucharProgreso,
} from './programaService'

export type ProgramaDelOyente = {
  programa: ProgramaProfesional
  /** Ids de audio completados (vacío si aún no ha empezado). */
  completados: string[]
  /** Su día 1 (null si aún no se sabe). */
  dia1: Date | null
}

/** Escucha un documento por cada id y guarda lo que llega, por id. */
export function usePorId<T>(
  ids: string[],
  escuchar: (id: string, on: (valor: T) => void) => () => void,
) {
  const [valores, setValores] = useState<Record<string, T>>({})
  const clave = [...ids].sort().join(',')
  useEffect(() => {
    if (!clave) return
    const cancelar = clave
      .split(',')
      .map((id) => escuchar(id, (v) => setValores((a) => ({ ...a, [id]: v }))))
    return () => cancelar.forEach((c) => c())
    // `escuchar` es estable en cada uso (una función del servicio).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave])
  return valores
}

/**
 * El día 1 de un programa de sus grupos: en cada grupo que comparten, desde
 * que el programa es para ese grupo y la persona está en él (lo más tarde
 * de las dos); de todos ellos, el primero. null si no se sabe.
 */
export function diaUnoPorGrupos(
  programa: Pick<ProgramaProfesional, 'grupos' | 'gruposDesde'>,
  vinculo: Pick<MiVinculo, 'grupos' | 'gruposDesde'>,
): Date | null {
  const fechas = programa.grupos
    .filter((g) => vinculo.grupos.includes(g))
    .flatMap((g) => {
      const delPrograma = fechaEnGrupo(programa.gruposDesde ?? {}, g)
      const deLaPersona = vinculo.gruposDesde[g] ?? null
      const ambas = [delPrograma, deLaPersona].filter((d): d is Date => d !== null)
      if (ambas.length === 0) return []
      return [new Date(Math.max(...ambas.map((d) => d.getTime())))]
    })
  if (fechas.length === 0) return null
  return new Date(Math.min(...fechas.map((d) => d.getTime())))
}

/**
 * Los programas de un profesional para este oyente, en vivo: los publicados
 * para todos, los de sus grupos y los privados que le han dado (él solo),
 * cada uno con lo que ha completado y su día 1. Solo con vínculo activo (`activo`); si se pausa,
 * las reglas cortan las lecturas y la lista queda vacía, sin errores. Al
 * reanudar vuelve todo, con su progreso.
 */
export function useProgramasDelOyente(
  profesionalUid: string,
  oyenteUid: string | null,
  activo: boolean,
) {
  const [paraTodos, setParaTodos] = useState<ProgramaProfesional[] | null>(null)
  const [accesos, setAccesos] = useState<AccesoPrograma[] | null>(null)
  const [vinculo, setVinculo] = useState<MiVinculo | null>(null)
  const [deGrupos, setDeGrupos] = useState<ProgramaProfesional[] | null>(null)
  const inicioVinculo = vinculo?.creadoEn ?? null
  const misGrupos = useMemo(() => [...(vinculo?.grupos ?? [])].sort(), [vinculo])
  const claveGrupos = misGrupos.join(',')

  useEffect(() => {
    if (!activo || !oyenteUid) {
      setParaTodos(null)
      setAccesos(null)
      return
    }
    const cancelar = [
      escucharProgramasParaTodos(profesionalUid, setParaTodos, () =>
        setParaTodos([]),
      ),
      escucharMisAccesosPrograma(profesionalUid, oyenteUid, setAccesos, () =>
        setAccesos([]),
      ),
      escucharMiVinculo(profesionalUid, oyenteUid, setVinculo),
    ]
    return () => cancelar.forEach((c) => c())
  }, [profesionalUid, oyenteUid, activo])

  // Los de sus grupos (cambian si le cambian de grupo).
  useEffect(() => {
    if (!activo || !oyenteUid) {
      setDeGrupos(null)
      return
    }
    return escucharProgramasDeMisGrupos(
      profesionalUid,
      claveGrupos ? claveGrupos.split(',') : [],
      setDeGrupos,
      () => setDeGrupos([]),
    )
  }, [profesionalUid, oyenteUid, activo, claveGrupos])

  const idsPrivados = useMemo(
    () => (accesos ?? []).map((a) => a.programaId),
    [accesos],
  )
  const privadosLeidos = usePorId<ProgramaProfesional | null>(
    activo ? idsPrivados : [],
    escucharPrograma,
  )

  const todosIds = useMemo(
    () => [
      ...(paraTodos ?? []).map((p) => p.id),
      ...(deGrupos ?? []).map((p) => p.id),
      ...idsPrivados,
    ],
    [paraTodos, deGrupos, idsPrivados],
  )
  const progresos = usePorId<string[]>(
    activo && oyenteUid ? todosIds : [],
    (id, on) => escucharProgreso(id, oyenteUid ?? '', on, () => on([])),
  )

  return useMemo(() => {
    if (!activo || !paraTodos || !accesos) {
      return { paraTodos: null, privados: null, deGrupos: null }
    }
    const conProgreso = (
      programa: ProgramaProfesional,
      accesoEn: Date | null,
    ): ProgramaDelOyente => ({
      programa,
      completados: progresos[programa.id] ?? [],
      dia1: diaUno(programa, { accesoEn, vinculoCreadoEn: inicioVinculo }),
    })
    const privados = accesos.flatMap((a) => {
      const p = privadosLeidos[a.programaId]
      return p && p.estado === 'publicado' && p.para === 'algunos'
        ? [conProgreso(p, a.creadoEn)]
        : []
    })
    // Hasta saber de todos los privados, se esperan (sin pintar a medias).
    const faltan = accesos.some((a) => !(a.programaId in privadosLeidos))
    // Los de sus grupos (sin los que ya tiene él solo: esos van en «Para ti»).
    const suyos = new Set(accesos.map((a) => a.programaId))
    return {
      paraTodos: paraTodos.map((p) => conProgreso(p, null)),
      privados: faltan ? null : privados,
      deGrupos: (deGrupos ?? [])
        .filter((p) => !suyos.has(p.id))
        .map((p) =>
          conProgreso(p, vinculo ? diaUnoPorGrupos(p, vinculo) : null),
        ),
    }
  }, [activo, paraTodos, accesos, privadosLeidos, progresos, inicioVinculo, deGrupos, vinculo])
}

/** Los audios de los pasos de un programa, en vivo (null: no se puede oír). */
export function useAudiosDePasos(pasos: string[]) {
  return usePorId<AudioProfesional | null>(pasos, escucharAudio)
}
