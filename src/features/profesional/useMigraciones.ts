import { useEffect } from 'react'
import { useAuth } from '../auth/context/AuthContext'
import { avisarMigracion } from './migracion/estado'
import { migrarTodo } from './migracion/migracionService'

/** Profesionales ya migrados en esta sesión (una vez basta). */
const hechas = new Set<string>()

/**
 * Al abrir el panel, la migración de los datos de antes al sistema de
 * grupos (ver migracion/migracionService.ts), una vez por sesión. Solo
 * funciona con las reglas nuevas publicadas (las de antes no admiten los
 * campos nuevos): si falla, no cambia nada a medias que deje a alguien sin
 * acceso, y se vuelve a intentar la próxima vez que se abre el panel.
 */
export function useMigraciones() {
  const { user } = useAuth()
  const uid = user?.uid ?? null
  useEffect(() => {
    if (!uid || hechas.has(uid)) return
    hechas.add(uid)
    migrarTodo(uid)
      .then((r) => {
        if (r.copiados || r.listas || r.sinSitio)
          console.info('Datos de antes preparados para los grupos', r)
      })
      .catch((error) => {
        hechas.delete(uid)
        avisarMigracion({ fase: 'error' })
        console.warn('No se pudieron preparar los datos de antes', error)
      })
  }, [uid])
}
