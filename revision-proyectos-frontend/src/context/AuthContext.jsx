import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import toast from 'react-hot-toast'
import api, {
  CLAVE_TOKEN, CLAVE_TOKEN_ADMIN, EVENTO_CAMBIAR_PASSWORD, EVENTO_CONFIGURAR_2FA, EVENTO_FIN_SOPORTE, EVENTO_SESION_EXPIRADA,
} from '@/api/axios'
import { useSistema } from '@/context/SistemaContext'

/**
 * Sesion del usuario: datos, rol activo, roles disponibles, permisos y menu.
 */
const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const navigate = useNavigate()
  const { recargar, versionEtiquetas } = useSistema()
  const [sesion, setSesion] = useState(null)
  const [cargando, setCargando] = useState(() => !!localStorage.getItem(CLAVE_TOKEN))

  // Recupera la sesion al abrir o recargar la pagina.
  useEffect(() => {
    if (!localStorage.getItem(CLAVE_TOKEN)) return
    api.get('auth/me')
      .then(({ data }) => setSesion(data))
      .catch(() => setSesion(null))
      .finally(() => setCargando(false))
  }, [])

  useEffect(() => {
    const alExpirar = () => {
      setSesion(null)
      navigate('/login', { replace: true })
    }
    const alExigirCambio = () => {
      setSesion((s) => (s ? { ...s, usuario: { ...s.usuario, debe_cambiar_password: true } } : s))
      navigate('/cambiar-password', { replace: true })
    }
    const alExigir2fa = () => {
      setSesion((s) => (s ? { ...s, debe_configurar_2fa: true } : s))
      navigate('/configurar-2fa', { replace: true })
    }
    // La sesion de soporte vencio: el interceptor ya repuso el token del administrador.
    const alTerminarSoporte = () => {
      api.get('auth/me')
        .then(({ data }) => setSesion(data))
        .catch(() => setSesion(null))
        .finally(() => navigate('/usuarios', { replace: true }))
    }
    window.addEventListener(EVENTO_SESION_EXPIRADA, alExpirar)
    window.addEventListener(EVENTO_CAMBIAR_PASSWORD, alExigirCambio)
    window.addEventListener(EVENTO_CONFIGURAR_2FA, alExigir2fa)
    window.addEventListener(EVENTO_FIN_SOPORTE, alTerminarSoporte)
    return () => {
      window.removeEventListener(EVENTO_SESION_EXPIRADA, alExpirar)
      window.removeEventListener(EVENTO_CAMBIAR_PASSWORD, alExigirCambio)
      window.removeEventListener(EVENTO_CONFIGURAR_2FA, alExigir2fa)
      window.removeEventListener(EVENTO_FIN_SOPORTE, alTerminarSoporte)
    }
  }, [navigate])

  // Si otro administrador cambio etiquetas, se recargan.
  useEffect(() => {
    if (sesion?.etiquetas_version && versionEtiquetas && sesion.etiquetas_version !== versionEtiquetas) {
      recargar()
    }
  }, [sesion?.etiquetas_version, versionEtiquetas, recargar])

  const abrir = useCallback((data) => {
    localStorage.setItem(CLAVE_TOKEN, data.token)
    localStorage.removeItem(CLAVE_TOKEN_ADMIN)
    setSesion(data.sesion)
    if (data.aviso) toast(data.aviso, { duration: 8000 })
    return data.sesion
  }, [])

  /** Primer paso. Devuelve la sesion, o { requiere_2fa, desafio } si falta el codigo. */
  const login = useCallback(async (datos) => {
    const { data } = await api.post('auth/login', datos)
    if (data.requiere_2fa) return data
    return abrir(data)
  }, [abrir])

  /** Segundo paso: codigo de la aplicacion o de recuperacion. */
  const verificarDosFactor = useCallback(async (desafio, codigo) => {
    const { data } = await api.post('auth/2fa', { desafio, codigo })
    return abrir(data)
  }, [abrir])

  /** Sesion de soporte: guarda el token del administrador y entra con el del usuario. */
  const ingresarComo = useCallback(async (token) => {
    localStorage.setItem(CLAVE_TOKEN_ADMIN, localStorage.getItem(CLAVE_TOKEN))
    localStorage.setItem(CLAVE_TOKEN, token)
    const { data } = await api.get('auth/me')
    setSesion(data)
    navigate('/panel', { replace: true })
  }, [navigate])

  const salirSoporte = useCallback(async () => {
    try {
      await api.post('auth/salir-soporte')
    } catch {
      // Si ya vencio, igual se vuelve a la cuenta del administrador.
    }
    const tokenAdmin = localStorage.getItem(CLAVE_TOKEN_ADMIN)
    localStorage.removeItem(CLAVE_TOKEN_ADMIN)
    if (!tokenAdmin) {
      localStorage.removeItem(CLAVE_TOKEN)
      setSesion(null)
      navigate('/login', { replace: true })
      return
    }
    localStorage.setItem(CLAVE_TOKEN, tokenAdmin)
    try {
      const { data } = await api.get('auth/me')
      setSesion(data)
      toast.success('Volvió a su cuenta.')
      navigate('/usuarios', { replace: true })
    } catch {
      setSesion(null)
    }
  }, [navigate])

  const logout = useCallback(async () => {
    try {
      await api.post('auth/logout')
    } catch {
      // Si el token ya no era valido, igual se cierra la sesion local.
    }
    localStorage.removeItem(CLAVE_TOKEN)
    localStorage.removeItem(CLAVE_TOKEN_ADMIN)
    setSesion(null)
    navigate('/login', { replace: true })
  }, [navigate])

  const cambiarRol = useCallback(async (rolId) => {
    const { data } = await api.post('auth/cambiar-rol', { rol_id: rolId })
    setSesion(data.sesion)
    toast.success(data.message)
    navigate('/panel')
  }, [navigate])

  const refrescar = useCallback(async () => {
    const { data } = await api.get('auth/me')
    setSesion(data)
    return data
  }, [])

  const valor = useMemo(() => ({
    sesion,
    usuario: sesion?.usuario || null,
    rolActivo: sesion?.rol_activo || null,
    cargando,
    login,
    verificarDosFactor,
    ingresarComo,
    salirSoporte,
    logout,
    cambiarRol,
    refrescar,
    actualizarSesion: setSesion,
    puede: (modulo, accion = 'ver') => !!sesion?.permisos?.[modulo]?.[accion],
  }), [sesion, cargando, login, verificarDosFactor, ingresarComo, salirSoporte, logout, cambiarRol, refrescar])

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
