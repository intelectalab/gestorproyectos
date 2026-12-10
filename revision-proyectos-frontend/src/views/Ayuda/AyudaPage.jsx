import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Database,
  Download,
  ExternalLink,
  FileCheck,
  Filter,
  HelpCircle,
  Lightbulb,
  LoaderCircle,
  Search,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react'
import PageHeader from '@/components/common/PageHeader'
import { Cargando, ErrorCarga, Tarjeta } from '@/components/common/Estados'
import { iconoAyuda } from '@/components/ayuda/iconosAyuda'
import { descargarManualPdf } from '@/components/ayuda/manualPdf'
import { useAuth } from '@/context/AuthContext'
import { useAyuda } from '@/context/AyudaContext'

/** Permisos que dan acceso a cada modulo del manual (basta con uno). */
const PERMISOS_MODULO = {
  configuracion: ['configuracion'],
  proyectos: ['proyectos'],
  entregables: ['entregables'],
  actas: ['actas'],
  seguridad: ['seguridad', 'papelera', 'actividad'],
  usuarios: ['usuarios', 'roles'],
  reportes: ['reportes'],
}

/** Permiso de la pantalla a la que lleva "Ir a este módulo". */
const PERMISO_RUTA = { seguridad: 'seguridad', usuarios: 'usuarios' }

export default function AyudaPage() {
  const { manual, cargarManual } = useAyuda()
  const [error, setError] = useState(false)

  useEffect(() => {
    cargarManual().catch(() => setError(true))
  }, [cargarManual])

  if (error) return <ErrorCarga mensaje="No se pudo cargar el manual de ayuda." onReintentar={() => window.location.reload()} />
  if (!manual) return <Cargando texto="Cargando manual..." />
  return <CentroAyuda manual={manual} />
}

function CentroAyuda({ manual }) {
  const { MAPA_AYUDA_CONTEXTUAL, PREGUNTAS_FRECUENTES } = manual
  const { puede } = useAuth()
  const [params] = useSearchParams()
  const [busqueda, setBusqueda] = useState('')
  const [rolFiltro, setRolFiltro] = useState('Todos')
  const [descargando, setDescargando] = useState(false)

  const modParam = params.get('modulo') || 'configuracion'
  const subParam = params.get('area')

  const [moduloId, setModuloId] = useState(modParam)
  const [subareaId, setSubareaId] = useState(subParam)

  const puedeVerModulo = (id) => (PERMISOS_MODULO[id] || [id]).some((p) => puede(p))

  // Solo los modulos que el usuario puede ver.
  const modulosLista = useMemo(
    () => Object.values(MAPA_AYUDA_CONTEXTUAL).filter((m) => (PERMISOS_MODULO[m.id] || [m.id]).some((p) => puede(p))),
    [MAPA_AYUDA_CONTEXTUAL, puede],
  )

  const descargarPdf = async () => {
    setDescargando(true)
    await descargarManualPdf()
    setDescargando(false)
  }

  const modulosFiltrados = useMemo(() => {
    return modulosLista.filter((m) => {
      // Filtro por rol
      if (rolFiltro !== 'Todos' && !m.roles.includes(rolFiltro)) {
        return false
      }
      // Filtro por busqueda
      if (!busqueda.trim()) return true
      const q = busqueda.toLowerCase()
      const coincideMod = m.titulo.toLowerCase().includes(q) || m.resumen?.toLowerCase().includes(q)
      const coincideSub = Object.values(m.subareas || {}).some(
        (s) =>
          s.titulo.toLowerCase().includes(q) ||
          s.queEstoyHaciendo?.toLowerCase().includes(q) ||
          s.accionesClave?.some((a) => a.nombre.toLowerCase().includes(q) || a.descripcion.toLowerCase().includes(q))
      )
      return coincideMod || coincideSub
    })
  }, [modulosLista, busqueda, rolFiltro])

  const modActual = useMemo(() => {
    return modulosFiltrados.find((m) => m.id === moduloId) || modulosFiltrados[0] || modulosLista[0] || null
  }, [modulosFiltrados, moduloId, modulosLista])

  const subareasArray = useMemo(() => Object.values(modActual?.subareas || {}), [modActual])

  const subActual = useMemo(() => {
    if (subareaId && modActual?.subareas?.[subareaId]) {
      return modActual.subareas[subareaId]
    }
    return subareasArray[0] || null
  }, [subareaId, modActual, subareasArray])

  const faqsFiltradas = useMemo(() => {
    const visibles = PREGUNTAS_FRECUENTES.filter((f) => !f.modulo || (PERMISOS_MODULO[f.modulo] || [f.modulo]).some((p) => puede(p)))
    if (!busqueda.trim()) return visibles
    const q = busqueda.toLowerCase()
    return visibles.filter(
      (f) => f.pregunta.toLowerCase().includes(q) || f.respuesta.toLowerCase().includes(q)
    )
  }, [busqueda, PREGUNTAS_FRECUENTES, puede])

  const encabezado = (
    <PageHeader
      icono={BookOpen}
      titulo="Centro de Autoayuda y Manual de Uso"
      descripcion="Guía interactiva detallada por módulos y áreas del sistema, flujos de trabajo según tu perfil y resolución de dudas."
      acciones={
        <button
          type="button"
          onClick={descargarPdf}
          disabled={descargando}
          className="inline-flex items-center gap-2 rounded-lg bg-primario px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-primario/90 transition-colors disabled:opacity-60"
        >
          {descargando ? <LoaderCircle className="size-4 animate-spin" /> : <Download className="size-4" />}
          <span>{descargando ? 'Descargando manual...' : 'Descargar Manual PDF Completo'}</span>
        </button>
      }
    />
  )

  if (!modActual) {
    return (
      <div className="space-y-6">
        {encabezado}
        <Tarjeta className="p-8 text-center text-xs text-slate-500">
          Su perfil no tiene módulos con ayuda disponible. Puede descargar el manual completo en PDF.
        </Tarjeta>
      </div>
    )
  }

  const IconoActual = iconoAyuda(modActual.icono)
  const rutaPermitida = modActual.ruta && puede(PERMISO_RUTA[modActual.id] || modActual.id)

  return (
    <div className="space-y-6">
      {encabezado}

      {/* Barra de busqueda rapida y filtros por rol */}
      <Tarjeta className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-slate-400" />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="¿Qué necesitas hacer? Busca por acción, pantalla o concepto (ej: respaldos, rúbrica, semáforo)..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-800 placeholder-slate-400 focus:border-primario focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto">
            <span className="text-xs font-medium text-slate-500 shrink-0 flex items-center gap-1 mr-1">
              <Filter className="size-3.5" /> Perfil:
            </span>
            {['Todos', 'Administrador', 'Jefe', 'Consultor'].map((rol) => (
              <button
                key={rol}
                type="button"
                onClick={() => setRolFiltro(rol)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  rolFiltro === rol
                    ? 'bg-primario text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {rol}
              </button>
            ))}
          </div>
        </div>
      </Tarjeta>

      {/* Atajos rapidos de las áreas más consultadas */}
      <div>
        <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
          <Sparkles className="size-4 text-amber-500" />
          <span>Áreas de Ayuda Destacadas</span>
        </h3>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {puedeVerModulo('configuracion') && <div
            onClick={() => {
              setModuloId('configuracion')
              setSubareaId('mantenimiento')
            }}
            className="cursor-pointer group rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm transition-all hover:border-primario hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 mb-1.5">
              <Database className="size-4" />
              <span className="text-xs font-bold">Respaldos y Mantenimiento</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
              Estado del sistema, limpieza de la caché y exportaciones rápidas a Excel.
            </p>
          </div>}

          {puedeVerModulo('entregables') && <div
            onClick={() => {
              setModuloId('entregables')
              setSubareaId('detalle')
            }}
            className="cursor-pointer group rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm transition-all hover:border-primario hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 mb-1.5">
              <FileCheck className="size-4" />
              <span className="text-xs font-bold">Subir o corregir entrega</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
              Carga de archivos con control de versiones y corrección de observaciones.
            </p>
          </div>}

          {puedeVerModulo('entregables') && <div
            onClick={() => {
              setModuloId('entregables')
              setSubareaId('detalle')
            }}
            className="cursor-pointer group rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm transition-all hover:border-primario hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 mb-1.5">
              <CheckCircle2 className="size-4" />
              <span className="text-xs font-bold">Calificar con Rúbrica</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
              Evaluación cuantitativa por criterios y aprobación de fases por el Jefe.
            </p>
          </div>}

          {puedeVerModulo('configuracion') && <div
            onClick={() => {
              setModuloId('configuracion')
              setSubareaId('login')
            }}
            className="cursor-pointer group rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm transition-all hover:border-primario hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center gap-2 text-purple-600 dark:text-purple-400 mb-1.5">
              <SlidersHorizontal className="size-4" />
              <span className="text-xs font-bold">Portada y Vista Previa</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
              Personalización de la pantalla de inicio, textos, tarjetas, iconos y colores.
            </p>
          </div>}
        </div>
      </div>

      {/* Explorador de Manual por Módulos y Subáreas */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Menú lateral de módulos */}
        <div className="lg:col-span-4 space-y-1.5">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1 mb-2">
            Módulos del Sistema ({modulosFiltrados.length})
          </p>

          {modulosFiltrados.map((modulo) => {
            const Icono = iconoAyuda(modulo.icono)
            const activo = modulo.id === modActual.id
            return (
              <button
                key={modulo.id}
                type="button"
                onClick={() => {
                  setModuloId(modulo.id)
                  setSubareaId(null)
                }}
                className={`flex w-full items-center gap-3 rounded-xl p-3 text-left transition-all ${
                  activo
                    ? 'bg-primario text-white shadow-md'
                    : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                <span
                  className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${
                    activo ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
                  }`}
                >
                  <Icono className="size-4" />
                </span>
                <div className="flex-1 truncate">
                  <p className="text-xs font-semibold truncate">{modulo.titulo}</p>
                  <p className={`text-[11px] truncate ${activo ? 'text-white/80' : 'text-slate-400'}`}>
                    {modulo.resumen}
                  </p>
                </div>
                <ChevronRight className={`size-4 shrink-0 ${activo ? 'text-white' : 'text-slate-400'}`} />
              </button>
            )
          })}
        </div>

        {/* Panel de contenido del módulo y subárea */}
        <div className="lg:col-span-8">
          <Tarjeta className="p-5 space-y-5">
            {/* Cabecera del módulo */}
            <div className="flex flex-col gap-2 pb-4 border-b border-slate-100 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-xl bg-primario-suave text-primario">
                  <IconoActual className="size-5" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">{modActual.titulo}</h2>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="text-[11px] text-slate-400">Aplica a:</span>
                    {modActual.roles?.map((r) => (
                      <span
                        key={r}
                        className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      >
                        {r}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {rutaPermitida && (
                <Link
                  to={modActual.ruta}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-primario hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
                >
                  <span>Ir a este módulo</span>
                  <ExternalLink className="size-3.5" />
                </Link>
              )}
            </div>

            {/* Pestañas de subáreas del módulo */}
            {subareasArray.length > 0 && (
              <div className="flex gap-1.5 overflow-x-auto border-b border-slate-100 pb-3 dark:border-slate-800">
                {subareasArray.map((sub) => {
                  const activa = sub.id === subActual?.id
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setSubareaId(sub.id)}
                      className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                        activa
                          ? 'bg-primario text-white shadow-sm'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                      }`}
                    >
                      <span>{sub.titulo}</span>
                    </button>
                  )
                })}
              </div>
            )}

            {/* Cuadro destacado: ¿Qué estás haciendo en esta área? */}
            <div className="rounded-xl border border-primario/20 bg-gradient-to-br from-primario-suave/40 to-transparent p-4 dark:border-primario/30">
              <div className="flex items-center gap-2 text-primario font-bold text-xs mb-1.5">
                <Sparkles className="size-4" />
                <span>¿Qué estás haciendo en {subActual?.titulo || modActual.titulo}?</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                {subActual?.queEstoyHaciendo || modActual.queEstoyHaciendo}
              </p>
            </div>

            {/* Acciones clave y Botones */}
            {subActual?.accionesClave?.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Acciones clave y botones
                </h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {subActual.accionesClave.map((acc, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-800/60"
                    >
                      <p className="font-bold text-slate-800 dark:text-slate-100 mb-1 flex items-center gap-1.5">
                        <span className="size-2 rounded-full bg-primario shrink-0" />
                        {acc.nombre}
                      </p>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed pl-3.5">
                        {acc.descripcion}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Guía operativa paso a paso */}
            {subActual?.pasos?.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Guía operativa paso a paso
                </h3>
                <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/60">
                  {subActual.pasos.map((paso, idx) => (
                    <div key={idx} className="flex items-start gap-2.5 text-slate-600 dark:text-slate-300 leading-relaxed">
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
            {subActual?.consejos?.length > 0 && (
              <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/50 p-3.5 text-xs dark:border-emerald-900/50 dark:bg-emerald-950/20">
                <div className="flex items-center gap-1.5 font-bold text-emerald-800 dark:text-emerald-300 mb-1">
                  <Lightbulb className="size-4 shrink-0 text-emerald-600" />
                  <span>Consejos y Buenas Prácticas</span>
                </div>
                <ul className="space-y-1 text-slate-600 dark:text-slate-300 pl-5 list-disc">
                  {subActual.consejos.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Preguntas frecuentes del área */}
            {subActual?.faqs?.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Dudas frecuentes de esta pantalla
                </h3>
                <div className="space-y-2">
                  {subActual.faqs.map((f, i) => (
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
          </Tarjeta>
        </div>
      </div>

      {/* Sección global de Preguntas Frecuentes */}
      <Tarjeta className="p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400">
              <HelpCircle className="size-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                Preguntas Frecuentes del Sistema
              </h3>
              <p className="text-xs text-slate-500">Respuestas rápidas a las consultas más habituales de los usuarios.</p>
            </div>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {faqsFiltradas.map((faq, i) => (
            <div
              key={i}
              className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
            >
              <p className="font-semibold text-xs text-slate-800 dark:text-slate-100 mb-1.5 flex items-start gap-2">
                <span className="text-amber-500 font-bold shrink-0">?</span>
                {faq.pregunta}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed pl-4">
                {faq.respuesta}
              </p>
            </div>
          ))}
        </div>
      </Tarjeta>
    </div>
  )
}
