import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { Globe, LogIn, Mail, ShieldCheck } from 'lucide-react'
import Logo, { ImagenLogo } from '@/components/common/Logo'
import { EstadoVacio } from '@/components/common/Estados'
import { useSistema } from '@/context/SistemaContext'

/** Contacto del pie: un correo (mailto) o una direccion web. */
function enlaceContacto(contacto) {
  if (!contacto) return null
  return /^[^\s@]+@[^\s@]+$/.test(contacto) ? `mailto:${contacto}` : contacto
}

/** Marco del portal publico: cabecera con navegacion y pie con la institucion. */
export default function PortalLayout() {
  const { config, e } = useSistema()
  const { pathname } = useLocation()
  // La politica de privacidad se ve aunque el portal este apagado.
  const activo = config('portal.activo', true) || pathname.startsWith('/portal/privacidad')
  // Encabezado propio: barra con el color principal, logo y titulo/subtitulo del portal.
  const propio = !!config('portal.encabezado_propio') && !!config('portal.encabezado_titulo')
  const enlace = ({ isActive }) => (propio
    ? `rounded-md px-2.5 py-1.5 text-xs font-medium ${isActive ? 'bg-white/20 text-white' : 'text-white/85 hover:bg-white/10 hover:text-white'}`
    : `rounded-md px-2.5 py-1.5 text-xs font-medium ${isActive ? 'bg-primario-suave text-primario' : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'}`)
  const logo = config('institucion.logo')
  const sitioWeb = config('portal.sitio_web')
  const contacto = enlaceContacto(config('portal.contacto') || config('institucion.correo'))
  const politica = config('portal.mostrar_politica', true) !== false && config('portal.hay_politica')
  const claseEnlacePie = 'inline-flex items-center gap-1 font-medium text-slate-600 hover:text-primario hover:underline dark:text-slate-300'

  return (
    <div className="flex min-h-dvh flex-col bg-slate-50 dark:bg-slate-950">
      <header className={propio ? 'bg-primario dark:bg-slate-900 dark:border-b dark:border-slate-800' : 'border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'}>
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3">
          {propio ? (
            <Link to="/portal" className="flex min-w-0 flex-1 items-center gap-3">
              {logo ? (
                <ImagenLogo logo={logo} logoOscuro={config('apariencia.logo_oscuro')} fondoOscuro alt={config('institucion.nombre')} alto="h-9" />
              ) : (
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/15 text-xs font-bold text-white ring-1 ring-white/25">
                  {config('institucion.sigla', 'SRP')}
                </span>
              )}
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-white">{config('portal.encabezado_titulo')}</span>
                {config('portal.encabezado_subtitulo') && (
                  <span className="block truncate text-xs text-white/80">{config('portal.encabezado_subtitulo')}</span>
                )}
              </span>
            </Link>
          ) : (
            <Link to="/portal" className="min-w-0 flex-1"><Logo /></Link>
          )}
          <nav className="flex flex-wrap items-center gap-1" aria-label="Portal">
            <NavLink to="/portal" end className={enlace}>{e('termino.proyecto', 'plural')}</NavLink>
            <NavLink to="/portal/verificar" className={enlace}>Verificar {e('termino.constancia').toLowerCase()}</NavLink>
            <Link to="/login" className={`ml-1 inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium
              ${propio ? 'bg-white text-slate-900 hover:bg-white/90 dark:bg-primario dark:text-slate-950' : 'bg-primario text-white hover:bg-primario-hover dark:text-slate-950'}`}>
              <LogIn className="size-3.5" /> Ingresar al sistema
            </Link>
          </nav>
        </div>
      </header>
      <main className="flex-1">
        {activo ? <Outlet /> : (
          <div className="mx-auto max-w-6xl px-4 py-10"><EstadoVacio titulo="El portal público no está disponible por ahora" /></div>
        )}
      </main>
      <footer className="border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <span>{config('institucion.nombre')}</span>
          <nav className="flex flex-wrap items-center gap-x-4 gap-y-1" aria-label="Enlaces de la institución">
            {sitioWeb && (
              <a href={sitioWeb} target="_blank" rel="noopener noreferrer" className={claseEnlacePie}><Globe className="size-3.5" /> Sitio web</a>
            )}
            {contacto && (
              <a href={contacto} {...(contacto.startsWith('mailto:') ? {} : { target: '_blank', rel: 'noopener noreferrer' })} className={claseEnlacePie}>
                <Mail className="size-3.5" /> Contacto
              </a>
            )}
            {politica ? (
              <Link to="/portal/privacidad" className={claseEnlacePie}><ShieldCheck className="size-3.5" /> Política de privacidad</Link>
            ) : (
              <span>Los datos personales se tratan conforme a la Ley N.º 29733.</span>
            )}
          </nav>
        </div>
      </footer>
    </div>
  )
}
