import api from '@/api/axios'

/** "1,2 MB", "340 KB". */
export function tamanoLegible(bytes) {
  if (!bytes && bytes !== 0) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`
}

/** Nombre de archivo que envia el servidor en Content-Disposition. */
function nombreDesdeCabecera(cabecera) {
  if (!cabecera) return null
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(cabecera)
  if (utf8) return decodeURIComponent(utf8[1])
  const simple = /filename="?([^";]+)"?/i.exec(cabecera)
  return simple ? simple[1] : null
}

/**
 * Descarga un archivo de la API con el token de sesion y lo guarda con el
 * nombre que indica el servidor (por ejemplo "CV - Ana Quispe Rojas.pdf").
 */
export async function descargarArchivo(url, nombrePorDefecto = 'archivo', opciones = {}) {
  const respuesta = await api.get(url, { responseType: 'blob', ...opciones })
  const nombre = nombreDesdeCabecera(respuesta.headers['content-disposition']) || nombrePorDefecto
  const enlace = document.createElement('a')
  enlace.href = URL.createObjectURL(respuesta.data)
  enlace.download = nombre
  document.body.appendChild(enlace)
  enlace.click()
  enlace.remove()
  setTimeout(() => URL.revokeObjectURL(enlace.href), 1000)
}

/**
 * Con responseType 'blob' el mensaje de error del servidor llega como blob:
 * se convierte a JSON para poder mostrar el motivo real.
 */
export async function leerErrorBlob(error) {
  const data = error?.response?.data
  if (data instanceof Blob) {
    try {
      error.response.data = JSON.parse(await data.text())
    } catch {
      // No era JSON: se deja como estaba.
    }
  }
  return error
}
