import { useEffect } from 'react'
import { useAuth } from '../auth/context/AuthContext'
import { avisarNuevosAccesos } from './avisosDeAcceso'
import {
  actualizarMiNombreEnVinculos,
  escucharMisAccesos,
} from './invitacionService'

/**
 * Para cualquier persona con sesión (entre por el enlace o directamente): si
 * su correo está en la lista de un profesional, tiene acceso a su contenido
 * al momento, también si la añaden mientras está dentro. Si no está en
 * ninguna lista, no pasa nada. Además, al entrar pone su nombre de Google
 * al día en sus vínculos. No pinta nada: el aviso lo enseña
 * AvisoDeAcceso, dentro de la app.
 */
function ActivadorDeAccesos() {
  const { user } = useAuth()
  const uid = user?.uid ?? null
  const correo = user?.emailVerified ? user.email : null

  useEffect(() => {
    if (!uid || !correo) return
    return escucharMisAccesos(avisarNuevosAccesos)
  }, [uid, correo])

  // Cada vez que entra: su nombre de Google, al día en sus vínculos.
  useEffect(() => {
    if (uid) void actualizarMiNombreEnVinculos()
  }, [uid])

  return null
}

export default ActivadorDeAccesos
