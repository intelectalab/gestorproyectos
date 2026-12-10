import { useState } from 'react'
import { Eye, Layers, Lock, Monitor, Smartphone, User } from 'lucide-react'
import AvisoTemporal from '@/components/common/AvisoTemporal'
import FondoLogin from '@/components/common/FondoLogin'
import { ImagenLogo } from '@/components/common/Logo'
import { useSistema } from '@/context/SistemaContext'
import { variablesApariencia } from '@/utils/apariencia'
import { iconoPorNombre } from '@/utils/iconos'
import { ahoraLima } from '@/utils/fechas'

/** Perfiles simulados: los del login, o tres de ejemplo. */
function PerfilesSimulados({ nombres }) {
  return (
    <div className="mt-3 grid gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1 text-[10px] dark:border-slate-800 dark:bg-slate-900"
      style={{ gridTemplateColumns: `repeat(${Math.min(Math.max(nombres.length, 1), 4)}, minmax(0, 1fr))` }}>
      {nombres.slice(0, 4).map((n, i) => (
        <div key={n} className={i === 0 ? 'truncate rounded bg-white px-1 py-1 text-center font-medium text-slate-800 shadow-xs dark:bg-slate-800 dark:text-white' : 'truncate px-1 py-1 text-center text-slate-400'}>
          {n}
        </div>
      ))}
    </div>
  )
}

/**
 * Vista previa interactiva en tiempo real de la portada y pantalla de inicio de sesión.
 * Refleja de inmediato cualquier cambio de texto, logo, tarjetas o colores.
 */
export default function VistaPreviaLogin({ valores, logoUrl, logoOscuroUrl = null, fondoUrl = null }) {
  const [modo, setModo] = useState('escritorio') // 'escritorio' | 'movil'
  const { rolesLogin } = useSistema()
  const perfiles = rolesLogin.length ? rolesLogin.map((r) => r.nombre) : ['Administrador', 'Jefe', 'Consultor']
  const eligePerfil = valores?.login?.mostrar_perfiles !== false
  const subtitulo = eligePerfil ? 'Seleccione su perfil e ingrese sus credenciales.' : 'Ingrese sus credenciales.'
  const aviso = <AvisoTemporal texto={valores?.login?.aviso_texto} hasta={valores?.login?.aviso_hasta} className="mt-3 !px-2 !py-1.5 !text-[10px]" />

  const colorPrimario = valores?.apariencia?.color_primario || '#1D4F91'
  const colorAcento = valores?.apariencia?.color_acento || '#D97706'
  const nombreSistema = valores?.institucion?.nombre_sistema || 'Sistema de Revisión de Proyectos'
  const nombreInstitucion = valores?.institucion?.nombre || 'Institución'
  const sigla = valores?.institucion?.sigla || 'SRP'
  const titulo = valores?.login?.titulo || 'Revisión de proyectos,'
  const tituloResaltado = valores?.login?.titulo_resaltado || 'con orden y evidencia.'
  const descripcion = valores?.login?.descripcion || 'Plataforma para dar seguimiento a proyectos: fases, entregables, calificaciones y constancias en un solo lugar.'
  const tarjetas = Array.isArray(valores?.login?.tarjetas) ? valores.login.tarjetas : []
  // Mismas reglas que LoginPage: sin texto no hay pie; sin direccion no hay enlace.
  const desarrolladoPor = (valores?.institucion?.desarrollado_por || '').trim()
  const desarrolladoUrl = (valores?.institucion?.desarrollado_url || '').trim()
  const urlCorta = desarrolladoUrl.replace(/^https?:\/\//, '').replace(/\/$/, '')
  const anio = ahoraLima().slice(0, 4)

  return (
    <div className="flex flex-col rounded-xl border border-slate-200 bg-slate-100/70 p-3 shadow-inner dark:border-slate-800 dark:bg-slate-900/60">
      {/* Barra superior de la vista previa con controles */}
      <div className="mb-3 flex items-center justify-between border-b border-slate-200/80 pb-2.5 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <span className="flex size-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            Vista previa en tiempo real
          </span>
          <span className="hidden text-[11px] text-slate-400 sm:inline">
            (se actualiza al instante mientras escribes)
          </span>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-0.5 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setModo('escritorio')}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
              modo === 'escritorio'
                ? 'bg-white text-slate-800 shadow-sm dark:bg-slate-700 dark:text-white'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Monitor className="size-3.5" />
            <span className="hidden sm:inline">Escritorio</span>
          </button>
          <button
            type="button"
            onClick={() => setModo('movil')}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
              modo === 'movil'
                ? 'bg-white text-slate-800 shadow-sm dark:bg-slate-700 dark:text-white'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Smartphone className="size-3.5" />
            <span className="hidden sm:inline">Móvil</span>
          </button>
        </div>
      </div>

      {/* Marco de simulacion de navegador. Las variables CSS aplican aqui los valores sin guardar. */}
      <div className="overflow-hidden rounded-lg border border-slate-300 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-950"
        style={{
          ...variablesApariencia(valores?.apariencia?.tipografia, valores?.apariencia?.radio),
          '--primario': colorPrimario,
          '--acento': colorAcento,
          fontFamily: 'var(--fuente)',
        }}>
        {/* Cabecera simulada del navegador */}
        <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-100 px-3 py-1.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex gap-1.5">
            <span className="size-2.5 rounded-full bg-red-400/80" />
            <span className="size-2.5 rounded-full bg-amber-400/80" />
            <span className="size-2.5 rounded-full bg-emerald-400/80" />
          </div>
          <div className="flex flex-1 items-center justify-center">
            <span className="flex max-w-xs items-center gap-1 rounded bg-white px-2 py-0.5 text-[10px] text-slate-500 shadow-xs dark:bg-slate-800 dark:text-slate-400">
              <Lock className="size-2.5 text-emerald-600 dark:text-emerald-400" />
              {window.location.host}/login
            </span>
          </div>
        </div>

        {/* Contenido en modo escritorio o movil */}
        {modo === 'escritorio' ? (
          <div className={`flex min-h-[480px] w-full ${valores?.login?.panel_posicion === 'derecha' ? 'flex-row-reverse' : 'flex-row'}`}>
            {/* PANEL IZQUIERDO DE PRESENTACION */}
            <div
              className="relative flex w-1/2 flex-col justify-between overflow-hidden p-6 transition-colors duration-300"
              style={{ backgroundColor: colorPrimario }}
            >
              {/* Fondo: patron o imagen, como en el login */}
              <FondoLogin fondo={valores?.login?.fondo || 'cuadricula'} imagen={fondoUrl} escala={0.75} />

              {/* Logo / Sigla + Nombre en panel izquierdo */}
              <div className="relative z-10 flex items-center gap-2">
                {logoUrl ? (
                  <ImagenLogo logo={logoUrl} logoOscuro={logoOscuroUrl} fondoOscuro alt={nombreSistema} alto="h-7" />
                ) : (
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-white/20 text-[10px] font-bold text-white ring-1 ring-white/30">
                    {sigla}
                  </span>
                )}
                <span className="line-clamp-2 text-xs font-semibold text-white leading-tight">
                  {nombreSistema}
                </span>
              </div>

              {/* Textos y tarjetas */}
              <div className="relative z-10 my-6">
                <h2 className="text-xl font-bold leading-tight text-white xl:text-2xl">
                  {titulo}{' '}
                  <span className="block" style={{ color: colorAcento }}>
                    {tituloResaltado}
                  </span>
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-white/80 line-clamp-3">
                  {descripcion}
                </p>

                {tarjetas.length > 0 && (
                  <div className="mt-5 grid grid-cols-3 gap-2">
                    {tarjetas.slice(0, 3).map((t, idx) => {
                      const Icono = iconoPorNombre(t.icono) || Layers
                      return (
                        <div
                          key={idx}
                          className="rounded-lg border border-white/15 bg-white/10 p-2 backdrop-blur-xs"
                        >
                          <Icono className="mb-1 size-4" style={{ color: colorAcento }} />
                          <p className="text-[11px] font-semibold text-white truncate">{t.titulo || 'Título'}</p>
                          <p className="mt-0.5 text-[9px] leading-snug text-white/70 line-clamp-2">{t.texto || 'Descripción...'}</p>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Pie izquierdo */}
              <div className="relative z-10 flex items-center justify-between text-[10px] text-white/60">
                <span>&copy; {anio} {nombreInstitucion}</span>
                {desarrolladoPor && (
                  <span className={`text-white/75 font-medium ${desarrolladoUrl ? 'underline underline-offset-2' : ''}`}>
                    {desarrolladoPor}
                  </span>
                )}
              </div>
            </div>

            {/* PANEL DERECHO DE FORMULARIO */}
            <div className="flex w-1/2 flex-col justify-between bg-white p-6 dark:bg-slate-950">
              <div className="mx-auto flex w-full max-w-xs flex-1 flex-col justify-center">
                <div className="mb-4 flex items-center gap-2">
                  {logoUrl ? (
                    <img src={logoUrl} alt={nombreSistema} className="h-6 w-auto object-contain" />
                  ) : (
                    <span
                      className="flex size-6 shrink-0 items-center justify-center rounded bg-slate-800 text-[9px] font-bold text-white"
                      style={{ backgroundColor: colorPrimario }}
                    >
                      {sigla}
                    </span>
                  )}
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                    {nombreSistema}
                  </span>
                </div>

                <h3 className="text-base font-bold text-slate-900 dark:text-white">Iniciar sesión</h3>
                <p className="text-[11px] text-slate-500">{subtitulo}</p>
                {aviso}

                {/* Perfiles simulados */}
                {eligePerfil && <PerfilesSimulados nombres={perfiles} />}

                {/* Campos simulados */}
                <div className="mt-3 space-y-2">
                  <div className="relative">
                    <div className="h-8 w-full rounded border border-slate-200 bg-slate-50 px-2.5 text-[11px] text-slate-400 flex items-center dark:border-slate-700 dark:bg-slate-900">
                      usuario o correo@institucion.pe
                    </div>
                    <User className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                  </div>
                  <div className="relative">
                    <div className="h-8 w-full rounded border border-slate-200 bg-slate-50 px-2.5 text-[11px] text-slate-400 flex items-center dark:border-slate-700 dark:bg-slate-900">
                      ••••••••
                    </div>
                    <Eye className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                  </div>
                </div>

                {/* Boton simualdo con color primario */}
                <div
                  className="mt-4 flex h-8 w-full items-center justify-center rounded text-xs font-medium text-white shadow-xs transition-colors duration-200"
                  style={{ backgroundColor: colorPrimario }}
                >
                  Ingresar
                </div>
              </div>

              {/* Pie derecho */}
              <div className="mt-4 text-center space-y-1 border-t border-slate-100 pt-2 dark:border-slate-900">
                <p className="text-[10px] text-slate-400">
                  Consultar proyectos y verificar constancias
                </p>
                {desarrolladoPor && (
                  <p className="text-[10px] text-slate-400">
                    {desarrolladoPor}
                    {desarrolladoUrl && (
                      <>
                        {' · '}
                        <span className="font-medium underline underline-offset-2" style={{ color: colorPrimario }}>
                          {urlCorta}
                        </span>
                      </>
                    )}
                  </p>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* MODO MOVIL */
          <div className="mx-auto flex max-w-sm flex-col justify-between bg-white p-5 dark:bg-slate-950 min-h-[460px]">
            <div>
              <div className="mb-4 flex items-center justify-center gap-2">
                {logoUrl ? (
                  <img src={logoUrl} alt={nombreSistema} className="h-8 w-auto object-contain" />
                ) : (
                  <span
                    className="flex size-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
                    style={{ backgroundColor: colorPrimario }}
                  >
                    {sigla}
                  </span>
                )}
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {nombreSistema}
                </span>
              </div>

              <div className="text-center">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Iniciar sesión</h3>
                <p className="text-[11px] text-slate-500">{subtitulo}</p>
              </div>
              {aviso}

              {eligePerfil && <PerfilesSimulados nombres={perfiles} />}

              <div className="mt-3 space-y-2">
                <div className="h-8 w-full rounded border border-slate-200 bg-slate-50 px-2.5 text-[11px] text-slate-400 flex items-center dark:border-slate-700 dark:bg-slate-900">
                  usuario o correo@institucion.pe
                </div>
                <div className="h-8 w-full rounded border border-slate-200 bg-slate-50 px-2.5 text-[11px] text-slate-400 flex items-center dark:border-slate-700 dark:bg-slate-900">
                  ••••••••
                </div>
              </div>

              <div
                className="mt-4 flex h-8 w-full items-center justify-center rounded text-xs font-medium text-white shadow-xs"
                style={{ backgroundColor: colorPrimario }}
              >
                Ingresar
              </div>
            </div>

            <div className="mt-6 text-center space-y-1 border-t border-slate-100 pt-3 dark:border-slate-900">
              <p className="text-[10px] text-slate-400">
                Consultar proyectos y verificar constancias
              </p>
              {desarrolladoPor && (
                <p className="text-[10px] text-slate-400">
                  {desarrolladoPor}
                  {desarrolladoUrl && (
                    <>
                      {' · '}
                      <span className="font-medium underline underline-offset-2" style={{ color: colorPrimario }}>
                        {urlCorta}
                      </span>
                    </>
                  )}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
