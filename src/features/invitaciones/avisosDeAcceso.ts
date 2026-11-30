import { useSyncExternalStore } from 'react'

/**
 * Profesionales a los que la persona con sesión acaba de tener acceso, para
 * enseñarle el aviso «Ya tienes acceso al contenido de…» (uno detrás de
 * otro). Solo en memoria: el aviso sale cuando se activa el acceso, que pasa
 * una sola vez por cada vez que el profesional la añade a su lista.
 */
let cola: string[] = []
const oyentes = new Set<() => void>()
const avisar = () => oyentes.forEach((o) => o())

export function avisarNuevosAccesos(profesionales: string[]) {
  const nuevos = profesionales.filter((p) => !cola.includes(p))
  if (nuevos.length === 0) return
  cola = [...cola, ...nuevos]
  avisar()
}

/** Quita el aviso que se está enseñando (el primero de la cola). */
export function cerrarAvisoDeAcceso() {
  cola = cola.slice(1)
  avisar()
}

/** El profesional del aviso que toca enseñar ahora, o null. */
export const avisoDeAccesoActual = () => cola[0] ?? null

/** Lo mismo, en vivo para un componente. */
export function useAvisoDeAcceso() {
  return useSyncExternalStore(
    (cambio) => {
      oyentes.add(cambio)
      return () => oyentes.delete(cambio)
    },
    avisoDeAccesoActual,
    () => null,
  )
}

/** Para los tests: vacía la cola. */
export function vaciarAvisosDeAcceso() {
  cola = []
  avisar()
}
