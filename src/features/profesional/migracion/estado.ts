import { useEffect, useState } from 'react'

/**
 * Cómo va la migración de los datos de antes (para el aviso del panel).
 * Solo vive en esta pestaña: si se cierra, la próxima vez sigue.
 */
export type EstadoMigracion = {
  fase: 'nada' | 'listas' | 'copiando' | 'accesos' | 'hecho' | 'error'
  hechos?: number
  total?: number
  /** Esperando al límite de subidas por minuto. */
  esperando?: boolean
  /** Generales antiguos que no caben en la Biblioteca (llena). */
  sinSitio?: number
}

let estado: EstadoMigracion = { fase: 'nada' }
const oyentes = new Set<(e: EstadoMigracion) => void>()

export function avisarMigracion(cambio: Partial<EstadoMigracion>) {
  estado = { ...estado, ...cambio }
  oyentes.forEach((o) => o(estado))
}

export function useEstadoMigracion() {
  const [e, setE] = useState(estado)
  useEffect(() => {
    oyentes.add(setE)
    setE(estado)
    return () => {
      oyentes.delete(setE)
    }
  }, [])
  return e
}
