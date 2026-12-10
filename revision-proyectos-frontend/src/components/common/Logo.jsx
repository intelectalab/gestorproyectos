import { useSistema } from '@/context/SistemaContext'
import { useTema } from '@/context/TemaContext'

/**
 * Imagen del logo segun el fondo. Sobre fondo oscuro (modo oscuro o panel de color)
 * se usa el logo para fondo oscuro; si no lo hay, el logo normal sobre una placa clara.
 */
export function ImagenLogo({ logo, logoOscuro, fondoOscuro, alt, alto = 'h-8' }) {
  if (fondoOscuro && logoOscuro) return <img src={logoOscuro} alt={alt} className={`${alto} w-auto object-contain`} />
  if (fondoOscuro) {
    return (
      <span className="inline-flex shrink-0 rounded-md bg-white px-1.5 py-1 shadow-xs ring-1 ring-black/5">
        <img src={logo} alt={alt} className={`${alto} w-auto object-contain`} />
      </span>
    )
  }
  return <img src={logo} alt={alt} className={`${alto} w-auto object-contain`} />
}

/**
 * Logo de la institucion. Si no hay logo configurado muestra la sigla.
 * claro = version para fondos oscuros (panel del login).
 */
export default function Logo({ claro = false, mostrarNombre = true, tamano = 'md' }) {
  const { config } = useSistema()
  const tema = useTema()?.tema
  const logo = config('institucion.logo')
  const logoOscuro = config('apariencia.logo_oscuro')
  const sigla = config('institucion.sigla', 'SRP')
  const nombre = config('institucion.nombre_sistema', 'Revisión de Proyectos')
  const medidas = tamano === 'lg' ? 'size-10 text-sm' : 'size-8 text-xs'
  const fondoOscuro = claro || tema === 'oscuro'

  return (
    <div className="flex min-w-0 items-center gap-2.5">
      {logo ? (
        <ImagenLogo logo={logo} logoOscuro={logoOscuro} fondoOscuro={fondoOscuro} alt={nombre} alto={tamano === 'lg' ? 'h-10' : 'h-8'} />
      ) : (
        <span
          className={`flex shrink-0 items-center justify-center rounded-lg font-bold tracking-tight ${medidas}
            ${claro ? 'bg-white/15 text-white ring-1 ring-white/25' : 'bg-primario text-white dark:text-slate-950'}`}
        >
          {sigla}
        </span>
      )}
      {mostrarNombre && (
        <span className={`line-clamp-2 text-xs font-semibold leading-tight ${claro ? 'text-white' : 'text-slate-800 dark:text-slate-100'}`}>
          {nombre}
        </span>
      )}
    </div>
  )
}
