import { useEffect, useState } from 'react'
import { ImageOff } from 'lucide-react'
import api from '@/api/axios'

/**
 * Imagen que se pide a la API con la sesion (los archivos estan en el disco privado
 * y un <img src> no envia el token). Mientras carga muestra un fondo gris.
 */
export default function ImagenProtegida({ ruta, alt = '', className = '', onClick }) {
  const [src, setSrc] = useState(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    if (!ruta) return undefined
    let url = null
    let vigente = true
    setSrc(null)
    setError(false)
    api.get(ruta, { responseType: 'blob' })
      .then(({ data }) => {
        if (!vigente) return
        url = URL.createObjectURL(data)
        setSrc(url)
      })
      .catch(() => vigente && setError(true))
    return () => {
      vigente = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [ruta])

  if (error) {
    return (
      <span className={`flex items-center justify-center bg-slate-100 text-slate-400 dark:bg-slate-800 ${className}`} title="No se pudo cargar la imagen">
        <ImageOff className="size-4" />
      </span>
    )
  }
  if (!src) return <span className={`block animate-pulse bg-slate-100 dark:bg-slate-800 ${className}`} />
  return <img src={src} alt={alt} className={className} onClick={onClick} />
}
