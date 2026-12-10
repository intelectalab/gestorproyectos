import ImagenProtegida from '@/components/common/ImagenProtegida'

function iniciales(nombre = '') {
  return nombre.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase()
}

const TAMANOS = { xs: 'size-5 text-[9px]', sm: 'size-7 text-xs', md: 'size-9 text-sm', lg: 'size-16 text-lg' }

/**
 * Foto de perfil o, si no tiene, sus iniciales.
 * fotoId cambia con cada foto nueva: sirve para que no quede la anterior en cache.
 */
export default function Avatar({ usuarioId, fotoId, nombre, tamano = 'sm', className = '' }) {
  const clase = `${TAMANOS[tamano]} shrink-0 rounded-full ring-1 ring-primario-borde ${className}`
  if (usuarioId && fotoId) {
    return <ImagenProtegida ruta={`usuarios/${usuarioId}/foto?v=${fotoId}`} alt={nombre || ''} className={`${clase} object-cover`} />
  }
  return (
    <span className={`flex items-center justify-center bg-primario-suave font-semibold text-primario ${clase}`} aria-hidden="true">
      {iniciales(nombre)}
    </span>
  )
}
