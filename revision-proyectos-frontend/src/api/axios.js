import axios from 'axios'
import toast from 'react-hot-toast'

export const CLAVE_TOKEN = 'rp_token'
/** Token del administrador guardado mientras usa una sesion de soporte. */
export const CLAVE_TOKEN_ADMIN = 'rp_token_admin'

/** Eventos globales que escuchan AuthContext y las rutas. */
export const EVENTO_SESION_EXPIRADA = 'rp:sesion-expirada'
export const EVENTO_CAMBIAR_PASSWORD = 'rp:cambiar-password'
export const EVENTO_CONFIGURAR_2FA = 'rp:configurar-2fa'
export const EVENTO_FIN_SOPORTE = 'rp:fin-soporte'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  timeout: 30000,
  headers: { Accept: 'application/json' },
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(CLAVE_TOKEN)
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

/**
 * Manejo global de errores. Los errores que se avisan aqui quedan marcados
 * con error.manejado = true para que las pantallas no repitan el aviso.
 */
api.interceptors.response.use(
  (respuesta) => respuesta,
  async (error) => {
    const respuesta = error.response
    const url = error.config?.url || ''

    // Descargas (responseType 'blob'): el JSON de error llega como Blob; se convierte
    // antes de leer el mensaje para mostrar el motivo real (por ejemplo, el 429).
    if (respuesta?.data instanceof Blob && (respuesta.data.type || '').includes('json')) {
      try {
        respuesta.data = JSON.parse(await respuesta.data.text())
      } catch {
        // No era JSON valido: se deja como estaba.
      }
    }

    if (!respuesta) {
      error.manejado = true
      if (error.code === 'ECONNABORTED') {
        error.mensaje = 'El servidor tardó demasiado en responder. Intente de nuevo.'
      } else if (!navigator.onLine) {
        error.mensaje = 'Sin conexión a internet. Revise su red e intente de nuevo.'
      } else {
        error.mensaje = 'No se pudo conectar con el servidor. Verifique que el sistema esté en línea.'
      }
      toast.error(error.mensaje, { id: 'sin-conexion' })
      return Promise.reject(error)
    }

    const { status, data } = respuesta
    error.mensaje = data?.message

    // Peticion enviada con un token que ya se reemplazo (otra respuesta 401 ya lo atendio).
    const tokenUsado = String(error.config?.headers?.Authorization || '').replace('Bearer ', '')
    const tokenViejo = tokenUsado && tokenUsado !== localStorage.getItem(CLAVE_TOKEN)

    if (status === 401 && tokenViejo) {
      error.manejado = true
    } else if (status === 401 && !url.includes('auth/login') && !url.includes('auth/2fa')) {
      error.manejado = true
      const tokenAdmin = localStorage.getItem(CLAVE_TOKEN_ADMIN)
      if (tokenAdmin && localStorage.getItem(CLAVE_TOKEN) !== tokenAdmin) {
        // Vencio la sesion de soporte: se vuelve a la cuenta del administrador.
        localStorage.setItem(CLAVE_TOKEN, tokenAdmin)
        localStorage.removeItem(CLAVE_TOKEN_ADMIN)
        window.dispatchEvent(new CustomEvent(EVENTO_FIN_SOPORTE))
        toast('La sesión de soporte terminó. Volvió a su cuenta.', { id: 'fin-soporte' })
      } else {
        localStorage.removeItem(CLAVE_TOKEN)
        localStorage.removeItem(CLAVE_TOKEN_ADMIN)
        window.dispatchEvent(new CustomEvent(EVENTO_SESION_EXPIRADA, { detail: data?.message }))
        toast.error(data?.message || 'Su sesión expiró. Ingrese nuevamente.', { id: 'sesion-expirada' })
      }
    } else if (status === 403 && data?.codigo === 'DEBE_CAMBIAR_PASSWORD') {
      error.manejado = true
      window.dispatchEvent(new CustomEvent(EVENTO_CAMBIAR_PASSWORD))
    } else if (status === 403 && data?.codigo === 'DEBE_CONFIGURAR_2FA') {
      error.manejado = true
      window.dispatchEvent(new CustomEvent(EVENTO_CONFIGURAR_2FA))
    } else if (status === 403 && ['SESION_SOPORTE', 'IP_BLOQUEADA'].includes(data?.codigo)) {
      error.manejado = true
      toast.error(data.message, { id: data.codigo })
    } else if (status === 429) {
      error.manejado = true
      toast.error(data?.message || 'Demasiadas solicitudes seguidas. Espere un momento.', { id: 'demasiadas' })
    } else if (status === 503) {
      error.manejado = true
      toast.error(data?.message || 'El sistema está en mantenimiento. Intente en unos minutos.', { id: 'mantenimiento' })
    }

    return Promise.reject(error)
  },
)

export default api
