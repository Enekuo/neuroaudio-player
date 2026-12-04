import { Navigate, Outlet, useLocation } from 'react-router-dom'
import CargaPantalla from '../../../components/CargaPantalla'
import { useCuenta } from '../../cuenta/useCuenta'
import { RUTA_ELECCION, RUTA_LOGIN } from '../../cuenta/recorridos'

/**
 * Rutas con sesión. Sin sesión, a /login; con sesión pero SIN cuenta (no
 * existe users/{uid}: entró con Google y no eligió), a la pantalla de
 * elección: el /login ya no crea la cuenta al entrar.
 */
function ProtectedRoute() {
  const { uid, cuenta, cargando } = useCuenta()
  const { pathname } = useLocation()

  if (cargando) {
    // Fondo claro en el panel profesional; oscuro en la app del oyente.
    return <CargaPantalla tono={pathname.startsWith('/profesional') ? 'claro' : 'oscuro'} />
  }

  if (!uid) {
    return <Navigate to={RUTA_LOGIN} replace />
  }

  if (cuenta === null) {
    return <Navigate to={RUTA_ELECCION} replace />
  }

  return <Outlet />
}

export default ProtectedRoute
