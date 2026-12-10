import toast from 'react-hot-toast'

/** Motivo real que devolvio el servidor, o el texto por defecto. */
export function mensajeError(error, porDefecto = 'No se pudo completar la operación.') {
  return error?.response?.data?.message || error?.mensaje || porDefecto
}

/** Errores por campo de una respuesta 422: { campo: 'primer mensaje' }. */
export function erroresDeCampos(error) {
  const errores = error?.response?.data?.errors || {}
  return Object.fromEntries(Object.entries(errores).map(([campo, mensajes]) => [campo, mensajes?.[0]]))
}

/** Datos del registro en la Papelera cuando el duplicado esta eliminado. */
export function datosPapelera(error) {
  const data = error?.response?.data
  return data?.en_papelera ? data.papelera : null
}

/** Muestra el error en un aviso, salvo que ya lo haya avisado el interceptor. */
export function notificarError(error, porDefecto) {
  if (error?.manejado) return
  toast.error(mensajeError(error, porDefecto))
}
