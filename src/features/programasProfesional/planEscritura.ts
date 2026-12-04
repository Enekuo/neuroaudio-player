import type { CambioAudio, CambioVinculo, CambiosDeAccesos } from './accesos'

/**
 * Cómo se escriben un cambio de listas o programas y los accesos que
 * provoca, sin dejar nunca a nadie con un acceso que no le toca:
 * - Si todo cabe en una escritura (Firestore admite 500), va todo junto.
 * - Si no, en tandas y en este orden: primero lo que quita acceso, después
 *   el cambio en sí, y al final lo que da acceso. Un audio o un vínculo
 *   que gana y pierde a la vez se escribe dos veces: primero con lo que
 *   conserva (solo quita) y al final con lo nuevo.
 * Sin Firebase: rutas y datos, para probarlo solo (planEscritura.test.ts).
 */

/** Hora del servidor: el servicio la cambia por serverTimestamp(). */
export const AHORA = '__AHORA__'

export type Operacion =
  | { tipo: 'set'; ruta: string; datos: Record<string, unknown> }
  | { tipo: 'update'; ruta: string; datos: Record<string, unknown> }
  | { tipo: 'delete'; ruta: string }

/** Lo que cabe en una escritura, con margen. */
export const POR_ESCRITURA = 450

const rutaVinculo = (profesionalUid: string, oyenteUid: string) =>
  `vinculos/${profesionalUid}_${oyenteUid}`
const rutaAudio = (audioId: string) => `audiosProfesional/${audioId}`

const datosAudio = (c: Omit<CambioAudio, 'audioId'>) => ({
  publicoEnAudios: c.publicoEnAudios,
  enProgramaPublico: c.enProgramaPublico,
  grupos: c.grupos,
  actualizadoEn: AHORA,
})

const datosVinculo = (c: Omit<CambioVinculo, 'oyenteUid'>) => ({
  audiosBiblioteca: c.audiosBiblioteca,
  listas: c.listas,
})

const comunes = (a: readonly string[], b: readonly string[]) => {
  const sb = new Set(b)
  return a.filter((x) => sb.has(x))
}
const contenido = (a: readonly string[], b: readonly string[]) => {
  const sb = new Set(b)
  return a.every((x) => sb.has(x))
}

export type Actual = {
  audios: Map<string, Omit<CambioAudio, 'audioId'>>
  vinculos: Map<string, Omit<CambioVinculo, 'oyenteUid'>>
}

/**
 * Las tandas de escritura. `quitan` y `dan`: escrituras propias del cambio
 * que quitan o dan acceso (borrar o crear accesos de personas); `principal`:
 * el cambio de la lista o el programa.
 */
export function planEscritura({
  profesionalUid,
  principal,
  quitan = [],
  dan = [],
  cambios,
  actual,
}: {
  profesionalUid: string
  principal: Operacion[]
  quitan?: Operacion[]
  dan?: Operacion[]
  cambios: CambiosDeAccesos
  actual: Actual
}): Operacion[][] {
  const finales: Operacion[] = [
    ...cambios.audios.map((c) => ({
      tipo: 'update' as const,
      ruta: rutaAudio(c.audioId),
      datos: datosAudio(c),
    })),
    ...cambios.vinculos.map((c) => ({
      tipo: 'update' as const,
      ruta: rutaVinculo(profesionalUid, c.oyenteUid),
      datos: datosVinculo(c),
    })),
  ]
  const total = principal.length + quitan.length + dan.length + finales.length
  if (total <= POR_ESCRITURA) {
    const todo = [...quitan, ...principal, ...dan, ...finales]
    return todo.length > 0 ? [todo] : []
  }

  // No cabe: lo que quita, el cambio, lo que da.
  const primero: Operacion[] = [...quitan]
  const despues: Operacion[] = [...dan]
  for (const c of cambios.audios) {
    const antes = actual.audios.get(c.audioId)
    const ruta = rutaAudio(c.audioId)
    const pierde = antes
      ? (antes.publicoEnAudios && !c.publicoEnAudios) ||
        (antes.enProgramaPublico && !c.enProgramaPublico) ||
        !contenido(antes.grupos, c.grupos)
      : false
    const gana = antes
      ? (!antes.publicoEnAudios && c.publicoEnAudios) ||
        (!antes.enProgramaPublico && c.enProgramaPublico) ||
        !contenido(c.grupos, antes.grupos)
      : true
    if (pierde && antes) {
      primero.push({
        tipo: 'update',
        ruta,
        datos: datosAudio({
          publicoEnAudios: antes.publicoEnAudios && c.publicoEnAudios,
          enProgramaPublico: antes.enProgramaPublico && c.enProgramaPublico,
          grupos: comunes(antes.grupos, c.grupos),
        }),
      })
    }
    if (gana) despues.push({ tipo: 'update', ruta, datos: datosAudio(c) })
  }
  for (const c of cambios.vinculos) {
    const antes = actual.vinculos.get(c.oyenteUid)
    const ruta = rutaVinculo(profesionalUid, c.oyenteUid)
    const pierde = antes
      ? !contenido(antes.audiosBiblioteca, c.audiosBiblioteca) ||
        !contenido(antes.listas, c.listas)
      : false
    const gana = antes
      ? !contenido(c.audiosBiblioteca, antes.audiosBiblioteca) ||
        !contenido(c.listas, antes.listas)
      : true
    if (pierde && antes) {
      primero.push({
        tipo: 'update',
        ruta,
        datos: datosVinculo({
          audiosBiblioteca: comunes(antes.audiosBiblioteca, c.audiosBiblioteca),
          listas: comunes(antes.listas, c.listas),
        }),
      })
    }
    if (gana) despues.push({ tipo: 'update', ruta, datos: datosVinculo(c) })
  }

  const enTandas = (ops: Operacion[]) => {
    const tandas: Operacion[][] = []
    for (let i = 0; i < ops.length; i += POR_ESCRITURA)
      tandas.push(ops.slice(i, i + POR_ESCRITURA))
    return tandas
  }
  return [...enTandas(primero), ...enTandas(principal), ...enTandas(despues)]
}
