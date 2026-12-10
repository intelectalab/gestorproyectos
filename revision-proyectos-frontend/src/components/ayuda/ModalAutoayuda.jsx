import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import {
  BookOpen,
  ChevronRight,
  Download,
  ExternalLink,
  HelpCircle,
  Lightbulb,
  LoaderCircle,
  MapPin,
  Search,
  Sparkles,
  X,
} from 'lucide-react'
import { useAyuda } from '@/context/AyudaContext'
import { iconoAyuda } from './iconosAyuda'
import { descargarManualPdf } from './manualPdf'

export default function ModalAutoayuda() {
  const navigate = useNavigate()
  const {
    abierta,
    cerrarAyuda,
    manual,
    errorManual,
    moduloObj,
    subareaObj,
    setModuloSeleccionado,
    setSubareaSeleccionada,
  } = useAyuda()

  const [vista, setVista] = useState('pantalla') // 'pantalla' | 'general'
  const [busqueda, setBusqueda] = useState('')
  const [descargando, setDescargando] = useState(false)
  const mapa = useMemo(() => manual?.MAPA_AYUDA_CONTEXTUAL || {}, [manual])

  // Escape cierra el panel, como el resto de ventanas del sistema.
  useEffect(() => {
    if (!abierta) return
    const alPresionar = (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented) cerrarAyuda()
    }
    document.addEventListener('keydown', alPresionar)
    return () => document.removeEventListener('keydown', alPresionar)
  }, [abierta, cerrarAyuda])

  // Filtrado general de búsqueda
  const resultadosBusqueda = useMemo(() => {
    if (!busqueda.trim()) return []
    const q = busqueda.toLowerCase()
    const coincidencias = []

    Object.values(mapa).forEach((mod) => {
      Object.values(mod.subareas || {}).forEach((sub) => {
        const coincideTitulo = sub.titulo.toLowerCase().includes(q)
        const coincideQueHago = sub.queEstoyHaciendo?.toLowerCase().includes(q)
        const coincideAcciones = sub.accionesClave?.some(
          (a) => a.nombre.toLowerCase().includes(q) || a.descripcion.toLowerCase().includes(q)
        )
        const coincidePasos = sub.pasos?.some((p) => p.toLowerCase().includes(q))

        if (coincideTitulo || coincideQueHago || coincideAcciones || coincidePasos) {
          coincidencias.push({
            modId: mod.id,
            subId: sub.id,
            tituloMod: mod.titulo,
            tituloSub: sub.titulo,
            resumen: sub.queEstoyHaciendo,
          })
        }
      })
    })

    return coincidencias
  }, [busqueda, mapa])

  if (!abierta) return null

  const descargarPdf = async () => {
    setDescargando(true)
    await descargarManualPdf()
    setDescargando(false)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-end bg-slate-900/50 backdrop-blur-sm transition-opacity"
      onClick={cerrarAyuda}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Autoayuda contextual"
        className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl transition-transform dark:bg-slate-900 dark:border-l dark:border-slate-800"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Encabezado con migas de pan contextuales */}
        <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="flex size-8 items-center justify-center rounded-lg bg-primario-suave text-primario">
                <BookOpen className="size-4" />
              </span>
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Autoayuda Contextual
                </h2>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
                  <span className="truncate max-w-[150px]">{moduloObj?.titulo}</span>
                  {subareaObj && (
                    <>
                      <ChevronRight className="size-3 text-slate-400 shrink-0" />
                      <span className="text-primario truncate max-w-[200px]">{subareaObj.titulo}</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={cerrarAyuda}
              aria-label="Cerrar autoayuda"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="size-5" />
            </button>
          </div>

          {/* Selector de modo: Esta pantalla vs Manual general */}
          <div className="mt-3 flex gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => {
                setVista('pantalla')
                setBusqueda('')
              }}
              className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition-all ${
                vista === 'pantalla'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="size-3.5" />
                Ayuda de esta pantalla
              </span>
            </button>
            <button
              type="button"
              onClick={() => setVista('general')}
              className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition-all ${
                vista === 'general'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <Search className="size-3.5" />
                Explorar todos los módulos
              </span>
            </button>
          </div>
        </div>

        {/* MANUAL AUN NO CARGADO */}
        {!manual && (
          <div className="flex flex-1 items-center justify-center gap-2 px-5 text-xs text-slate-500">
            {errorManual ? (
              'No se pudo cargar la ayuda. Revise su conexión y vuelva a abrirla.'
            ) : (
              <>
                <LoaderCircle className="size-4 animate-spin" />
                Cargando ayuda...
              </>
            )}
          </div>
        )}

        {/* CONTENIDO VISTA: ESTA PANTALLA */}
        {manual && vista === 'pantalla' && (
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            {/* Banner contextual: Qué estás haciendo aquí */}
            <div className="rounded-xl border border-primario/20 bg-gradient-to-br from-primario-suave/50 via-primario-suave/20 to-transparent p-4 dark:border-primario/30">
              <div className="flex items-center gap-2 text-primario font-bold text-xs mb-1.5">
                <Sparkles className="size-4 shrink-0" />
                <span>¿Qué estás haciendo en esta área?</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                {subareaObj?.queEstoyHaciendo || moduloObj?.queEstoyHaciendo}
              </p>
            </div>

            {/* Acciones clave y Botones de esta pantalla */}
            {subareaObj?.accionesClave?.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Acciones clave y botones disponibles
                </h3>
                <div className="space-y-2">
                  {subareaObj.accionesClave.map((accion, i) => (
                    <div
                      key={i}
                      className="rounded-lg border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-800/60"
                    >
                      <p className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 mb-1">
                        <span className="flex size-2 rounded-full bg-primario shrink-0" />
                        {accion.nombre}
                      </p>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed pl-3.5">
                        {accion.descripcion}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Guía operativa paso a paso */}
            {subareaObj?.pasos?.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Guía paso a paso
                </h3>
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/60">
                  {subareaObj.pasos.map((paso, idx) => (
                    <div key={idx} className="flex items-start gap-2 text-slate-600 dark:text-slate-300 leading-relaxed">
                      <span className="flex size-5 items-center justify-center rounded-full bg-primario-suave text-[10px] font-bold text-primario shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <div className="flex-1">
                        <span dangerouslySetInnerHTML={{ __html: paso.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>') }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Consejos y buenas prácticas */}
            {subareaObj?.consejos?.length > 0 && (
              <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/50 p-3.5 text-xs dark:border-emerald-900/50 dark:bg-emerald-950/20">
                <div className="flex items-center gap-1.5 font-bold text-emerald-800 dark:text-emerald-300 mb-1">
                  <Lightbulb className="size-4 shrink-0 text-emerald-600" />
                  <span>Consejos y Recomendaciones</span>
                </div>
                <ul className="space-y-1 text-slate-600 dark:text-slate-300 pl-5 list-disc">
                  {subareaObj.consejos.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Preguntas frecuentes del área */}
            {subareaObj?.faqs?.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Dudas frecuentes de esta pantalla
                </h3>
                <div className="space-y-2">
                  {subareaObj.faqs.map((f, i) => (
                    <div key={i} className="rounded-lg border border-amber-200/60 bg-amber-50/40 p-3 text-xs dark:border-amber-900/40 dark:bg-amber-950/20">
                      <p className="font-semibold text-amber-900 dark:text-amber-200 mb-1 flex items-start gap-1.5">
                        <HelpCircle className="size-3.5 shrink-0 mt-0.5 text-amber-600" />
                        {f.p}
                      </p>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed pl-5">
                        {f.r}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Si el modulo tiene otras subareas / pestanas */}
            {moduloObj?.subareas && Object.keys(moduloObj.subareas).length > 1 && (
              <div className="pt-2">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Otras pestañas de {moduloObj.titulo}:
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {Object.values(moduloObj.subareas).map((sub) => {
                    const esEsta = sub.id === subareaObj?.id
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setSubareaSeleccionada(sub.id)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          esEsta
                            ? 'bg-primario text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {sub.titulo}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* CONTENIDO VISTA: EXPLORAR TODO EL SISTEMA */}
        {manual && vista === 'general' && (
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Buscador */}
            <div className="border-b border-slate-100 px-5 py-3 dark:border-slate-800">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-slate-400" />
                <input
                  type="text"
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder="Buscar en todo el manual (ej: calificar, respaldos, semáforo, conflicto)..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-800 placeholder-slate-400 focus:border-primario focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {/* Si hay búsqueda activa */}
              {busqueda.trim() ? (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-500">
                    {resultadosBusqueda.length} resultados encontrados:
                  </p>
                  {resultadosBusqueda.map((res, i) => (
                    <div
                      key={i}
                      onClick={() => {
                        setModuloSeleccionado(res.modId)
                        setSubareaSeleccionada(res.subId)
                        setVista('pantalla')
                      }}
                      className="cursor-pointer rounded-lg border border-slate-200 p-3 text-xs hover:border-primario hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800"
                    >
                      <p className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                        <span className="text-slate-400">{res.tituloMod} &gt;</span>
                        <span className="text-primario">{res.tituloSub}</span>
                      </p>
                      <p className="text-slate-500 dark:text-slate-400 line-clamp-2 mt-1">
                        {res.resumen}
                      </p>
                    </div>
                  ))}
                  {resultadosBusqueda.length === 0 && (
                    <p className="text-xs text-slate-400 py-6 text-center">
                      No se encontraron resultados para "{busqueda}". Prueba con otro término.
                    </p>
                  )}
                </div>
              ) : (
                /* Lista de todos los módulos y sus áreas */
                <div className="space-y-4">
                  {Object.values(mapa).map((mod) => {
                    const Icono = iconoAyuda(mod.icono)
                    return (
                      <div
                        key={mod.id}
                        className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2 dark:border-slate-800 dark:bg-slate-800/60"
                      >
                        <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-bold text-xs">
                          <Icono className="size-4 text-primario" />
                          <span>{mod.titulo}</span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                          {mod.resumen}
                        </p>

                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {Object.values(mod.subareas || {}).map((sub) => (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={() => {
                                setModuloSeleccionado(mod.id)
                                setSubareaSeleccionada(sub.id)
                                setVista('pantalla')
                              }}
                              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-primario hover:text-primario dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                            >
                              {sub.titulo}
                            </button>
                          ))}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Pie de página con enlaces y descarga de PDF */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-slate-800/60">
          <button
            type="button"
            onClick={() => {
              cerrarAyuda()
              navigate('/ayuda')
            }}
            className="flex items-center gap-1.5 text-xs font-semibold text-primario hover:underline"
          >
            <span>Ver Manual Completo</span>
            <ExternalLink className="size-3.5" />
          </button>

          <button
            type="button"
            onClick={descargarPdf}
            disabled={descargando}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {descargando ? <LoaderCircle className="size-3.5 animate-spin text-slate-500" /> : <Download className="size-3.5 text-slate-500" />}
            <span>{descargando ? 'Descargando...' : 'Descargar Manual PDF'}</span>
          </button>
        </div>
      </div>
    </div>
  )
}
