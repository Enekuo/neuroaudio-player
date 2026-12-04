import { useEffect, useState } from 'react'
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore'
import { db } from '../../lib/firebase'
import { useAuth } from '../auth/context/AuthContext'

/**
 * La marca «Nuevo» de «Para ti»: los audios que el oyente ya ha escuchado
 * (marcasOyente/{uid}, en su cuenta: igual en todos sus dispositivos). Es un
 * dato suyo: solo él lo lee y lo escribe; su profesional nunca lo ve.
 * Como mucho MAX_MARCAS (también en las reglas): las más antiguas se olvidan.
 */
export const MAX_MARCAS = 1000

const fecha = (v: unknown) =>
  v && typeof (v as { toMillis?: unknown }).toMillis === 'function'
    ? (v as { toMillis: () => number }).toMillis()
    : 0

/** Las marcas que se guardan: las de ahora más esta, sin pasar del máximo. */
export function marcasConNueva(
  actuales: Record<string, unknown>,
  audioId: string,
  ahora: unknown,
): Record<string, unknown> {
  const todas = { ...actuales, [audioId]: ahora }
  const ids = Object.keys(todas)
  if (ids.length <= MAX_MARCAS) return todas
  // Fuera las más antiguas (la nueva siempre se queda).
  const viejas = ids
    .filter((id) => id !== audioId)
    .sort((a, b) => fecha(todas[a]) - fecha(todas[b]))
    .slice(0, ids.length - MAX_MARCAS)
  for (const id of viejas) delete todas[id]
  return todas
}

/** Sus marcas en vivo y `marcar(audioId)` al escuchar uno. */
export function useMarcasOyente() {
  const { user } = useAuth()
  const uid = user?.uid ?? null
  const [escuchados, setEscuchados] = useState<Record<string, unknown> | null>(null)

  useEffect(() => {
    if (!uid) return
    return onSnapshot(
      doc(db, 'marcasOyente', uid),
      (snap) => {
        const e = snap.data()?.escuchados
        setEscuchados(e && typeof e === 'object' ? (e as Record<string, unknown>) : {})
      },
      () => setEscuchados({}),
    )
  }, [uid])

  const marcar = (audioId: string) => {
    if (!uid || !escuchados || audioId in escuchados) return
    void setDoc(doc(db, 'marcasOyente', uid), {
      escuchados: marcasConNueva(escuchados, audioId, serverTimestamp()),
      actualizadoEn: serverTimestamp(),
    }).catch((e) => console.warn('No se pudo guardar que lo has escuchado', e))
  }

  /** ¿Es nuevo? (Mientras cargan las marcas, no se marca nada como nuevo.) */
  const esNuevo = (audioId: string) => escuchados !== null && !(audioId in escuchados)

  return { esNuevo, marcar }
}
