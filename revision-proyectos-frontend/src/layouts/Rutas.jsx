import { Navigate, useLocation } from 'react-router'
import { Cargando } from '@/components/common/Estados'
import { useAuth } from '@/context/AuthContext'
import SinPermisoPage from '@/views/Errores/SinPermisoPage'

/** Requiere sesion. Si debe cambiar la contrasena o activar el doble factor, solo deja entrar a esa pantalla. */
export function RutaPrivada({ children }) {
  const { sesion, cargando } = useAuth()
  const { pathname } = useLocation()

  if (cargando) return <Cargando texto="Verificando su sesión..." className="min-h-dvh" />
  if (!sesion) return <Navigate to="/login" replace state={{ desde: pathname }} />
  if (sesion.usuario.debe_cambiar_password && pathname !== '/cambiar-password') {
    return <Navigate to="/cambiar-password" replace />
  }
  if (!sesion.usuario.debe_cambiar_password && sesion.debe_configurar_2fa && pathname !== '/configurar-2fa') {
    return <Navigate to="/configurar-2fa" replace />
  }
  return children
}

/** Requiere permiso sobre el modulo segun el rol activo (por defecto, ver). */
export function RutaModulo({ modulo, accion = 'ver', children }) {
  const { puede } = useAuth()
  return puede(modulo, accion) ? children : <SinPermisoPage />
}

/** Solo sin sesion (login). */
export function RutaPublica({ children }) {
  const { sesion, cargando } = useAuth()
  if (cargando) return <Cargando texto="Verificando su sesión..." className="min-h-dvh" />
  return sesion ? <Navigate to="/panel" replace /> : children
}
