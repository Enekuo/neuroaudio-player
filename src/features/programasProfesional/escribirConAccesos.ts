import { doc, serverTimestamp, writeBatch } from 'firebase/firestore'
import { db } from '../../lib/firebase'
import { calcularAccesos, type DatosDeAccesos } from './accesos'
import { AHORA, planEscritura, type Actual, type Operacion } from './planEscritura'

/** Cambia AHORA por la hora del servidor (también dentro de mapas). */
function conHora(valor: unknown): unknown {
  if (valor === AHORA) return serverTimestamp()
  if (Array.isArray(valor)) return valor
  if (valor && typeof valor === 'object' && valor.constructor === Object) {
    return Object.fromEntries(
      Object.entries(valor).map(([k, v]) => [k, conHora(v)]),
    )
  }
  return valor
}

/** Escribe las tandas en orden (cada una, de una vez). */
export async function ejecutarTandas(tandas: Operacion[][]) {
  for (const tanda of tandas) {
    const lote = writeBatch(db)
    for (const op of tanda) {
      const ref = doc(db, op.ruta)
      if (op.tipo === 'delete') lote.delete(ref)
      else if (op.tipo === 'set')
        lote.set(ref, conHora(op.datos) as Record<string, unknown>)
      else lote.update(ref, conHora(op.datos) as Record<string, unknown>)
    }
    await lote.commit()
  }
}

/** Cómo están ahora los audios y vínculos (para el orden de las tandas). */
function actualDe(datos: DatosDeAccesos): Actual {
  return {
    audios: new Map(
      datos.biblioteca.map((a) => [
        a.id,
        {
          publicoEnAudios: a.publicoEnAudios,
          enProgramaPublico: a.enProgramaPublico,
          grupos: a.grupos ?? [],
        },
      ]),
    ),
    vinculos: new Map(
      datos.vinculos.map((v) => [
        v.oyenteUid,
        { audiosBiblioteca: v.audiosBiblioteca, listas: v.listas ?? [] },
      ]),
    ),
  }
}

/**
 * Guarda un cambio de listas o programas (o de quién los tiene) y, en la
 * misma escritura, quién puede oír cada audio (ver planEscritura: si no
 * cabe, primero se quita y después se da). `despues`: cómo quedan las
 * listas, programas y accesos tras el cambio.
 */
export async function guardarConAccesos(
  profesionalUid: string,
  datos: DatosDeAccesos,
  cambio: {
    principal: Operacion[]
    quitan?: Operacion[]
    dan?: Operacion[]
    despues: Partial<
      Pick<
        DatosDeAccesos,
        'listas' | 'programas' | 'accesos' | 'accesosLista' | 'envios'
      >
    >
  },
) {
  const cambios = calcularAccesos({ ...datos, ...cambio.despues })
  await ejecutarTandas(
    planEscritura({
      profesionalUid,
      principal: cambio.principal,
      quitan: cambio.quitan,
      dan: cambio.dan,
      cambios,
      actual: actualDe(datos),
    }),
  )
}

/** Solo repara los accesos (lo que no cuadra), en el orden seguro. */
export async function repararAccesos(
  profesionalUid: string,
  datos: DatosDeAccesos,
) {
  await guardarConAccesos(profesionalUid, datos, {
    principal: [],
    despues: {},
  })
}
