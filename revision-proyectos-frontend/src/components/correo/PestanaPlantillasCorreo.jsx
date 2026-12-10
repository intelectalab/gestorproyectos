import { useCallback, useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import {
  Eye,
  Monitor,
  RotateCcw,
  Save,
  Send,
  Smartphone,
  Sparkles,
} from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import Campo, { Casilla, claseControl } from '@/components/common/Campo'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { Cargando, ErrorCarga, Tarjeta } from '@/components/common/Estados'
import Insignia from '@/components/common/Insignia'
import Modal from '@/components/common/Modal'
import EditorTexto from '@/components/editor/EditorTexto'
import { useAuth } from '@/context/AuthContext'
import { mensajeError, notificarError } from '@/utils/errores'

/** Texto junto al interruptor "Plantilla activa" para las plantillas con un comportamiento propio. */
const DESCRIPCION_ACTIVA = {
  recuperar_password: 'Obligatoria: sin este correo nadie podría recuperar su contraseña.',
  bienvenida_usuario: 'Si la desactiva, este correo no se envía. Al activarla, cada usuario nuevo recibe su contraseña temporal por correo.',
}

export default function PestanaPlantillasCorreo({ editable = true }) {
  const { usuario } = useAuth()
  const [plantillas, setPlantillas] = useState([])
  const [categorias, setCategorias] = useState({})
  const [categoriaActiva, setCategoriaActiva] = useState('todas')
  const [codigoSeleccionado, setCodigoSeleccionado] = useState(null)
  const [cargandoLista, setCargandoLista] = useState(true)
  const [cargandoDetalle, setCargandoDetalle] = useState(false)
  const [errorCarga, setErrorCarga] = useState(null)

  // Datos en edición de la plantilla activa
  const [plantillaActiva, setPlantillaActiva] = useState(null)
  const [asunto, setAsunto] = useState('')
  const [contenidoHtml, setContenidoHtml] = useState('')
  const [activo, setActivo] = useState(true)
  const [guardando, setGuardando] = useState(false)

  // Vista previa
  const [vistaPreviaHtml, setVistaPreviaHtml] = useState('')
  const [vistaPreviaAsunto, setVistaPreviaAsunto] = useState('')
  const [dispositivo, setDispositivo] = useState('escritorio') // 'escritorio' | 'movil'
  const [actualizandoPrevia, setActualizandoPrevia] = useState(false)
  const debounceRef = useRef(null)
  // Numero de la ultima vista previa pedida: las respuestas viejas se descartan.
  const ultimaPrevia = useRef(0)

  // Modales
  const [modalPrueba, setModalPrueba] = useState(false)
  const [correoDestinoPrueba, setCorreoDestinoPrueba] = useState(usuario?.email || '')
  const [enviandoPrueba, setEnviandoPrueba] = useState(false)
  const [confirmarRestablecer, setConfirmarRestablecer] = useState(false)
  const [restableciendo, setRestableciendo] = useState(false)
  // Plantilla a la que se quiere cambiar cuando la actual tiene cambios sin guardar.
  const [cambioPendiente, setCambioPendiente] = useState(null)

  // Cargar lista de plantillas
  const cargarLista = useCallback(async () => {
    setErrorCarga(null)
    try {
      const { data } = await api.get('correo/plantillas')
      setPlantillas(data.plantillas || [])
      setCategorias(data.categorias || {})
      setCodigoSeleccionado((actual) => actual ?? data.plantillas?.[0]?.codigo ?? null)
    } catch (e) {
      setErrorCarga(mensajeError(e, 'No se pudieron cargar las plantillas de correo.'))
    } finally {
      setCargandoLista(false)
    }
  }, [])

  useEffect(() => {
    cargarLista()
  }, [cargarLista])

  // Cargar detalle de la plantilla seleccionada
  const cargarPlantilla = useCallback(async (codigo) => {
    if (!codigo) return
    setCargandoDetalle(true)
    try {
      const { data } = await api.get(`correo/plantillas/${codigo}`)
      const p = data.plantilla
      setPlantillaActiva(p)
      setAsunto(p.asunto)
      setContenidoHtml(p.contenido_html)
      setActivo(p.activo)
      setVistaPreviaHtml(data.vista_previa?.html || '')
      setVistaPreviaAsunto(data.vista_previa?.asunto || '')
    } catch (e) {
      notificarError(e, 'No se pudo cargar el detalle de la plantilla.')
    } finally {
      setCargandoDetalle(false)
    }
  }, [])

  useEffect(() => {
    // Al cambiar de plantilla (o salir de la pestana) se cancela la vista previa pendiente.
    clearTimeout(debounceRef.current)
    ultimaPrevia.current += 1
    setActualizandoPrevia(false)
    if (codigoSeleccionado) {
      cargarPlantilla(codigoSeleccionado)
    }
    return () => clearTimeout(debounceRef.current)
  }, [codigoSeleccionado, cargarPlantilla])

  // Actualizar vista previa en tiempo real con debounce
  const dispararVistaPrevia = useCallback((asuntoTexto, htmlTexto) => {
    clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(async () => {
      const numero = ++ultimaPrevia.current
      setActualizandoPrevia(true)
      try {
        const { data } = await api.post('correo/plantillas-vista-previa', {
          codigo: codigoSeleccionado,
          asunto: asuntoTexto || 'Sin asunto',
          contenido_html: htmlTexto || '<p></p>',
        })
        if (numero !== ultimaPrevia.current) return
        setVistaPreviaHtml(data.html || '')
        setVistaPreviaAsunto(data.asunto || '')
      } catch {
        // En vista previa ignorar errores silenciosamente
      } finally {
        if (numero === ultimaPrevia.current) setActualizandoPrevia(false)
      }
    }, 450)
  }, [codigoSeleccionado])

  const hayCambios = !!plantillaActiva
    && (asunto !== plantillaActiva.asunto || contenidoHtml !== plantillaActiva.contenido_html || activo !== plantillaActiva.activo)

  const seleccionar = (codigo) => {
    if (codigo === codigoSeleccionado) return
    if (hayCambios) {
      setCambioPendiente(codigo)
      return
    }
    setCodigoSeleccionado(codigo)
  }

  const manejarCambioAsunto = (nuevoAsunto) => {
    setAsunto(nuevoAsunto)
    dispararVistaPrevia(nuevoAsunto, contenidoHtml)
  }

  const manejarCambioContenido = (nuevoHtml) => {
    setContenidoHtml(nuevoHtml)
    dispararVistaPrevia(asunto, nuevoHtml)
  }

  // Insertar variable en el asunto
  const insertarVariableEnAsunto = (clave) => {
    const nuevo = asunto + ' ' + clave
    manejarCambioAsunto(nuevo)
    toast.success(`Variable ${clave} insertada en el asunto`)
  }

  // Insertar variable en el contenido HTML
  const insertarVariableEnContenido = (clave) => {
    const nuevo = (contenidoHtml || '') + ` <strong>${clave}</strong> `
    manejarCambioContenido(nuevo)
    toast.success(`Variable ${clave} agregada al contenido`)
  }

  // Guardar plantilla
  const guardar = async (e) => {
    if (e) e.preventDefault()
    if (!asunto.trim()) {
      toast.error('Ingrese el asunto del correo.')
      return
    }
    setGuardando(true)
    try {
      const { data } = await api.put(`correo/plantillas/${codigoSeleccionado}`, {
        asunto,
        contenido_html: contenidoHtml,
        activo,
      })
      toast.success(data.message)
      // Lo guardado pasa a ser la base para detectar cambios sin guardar.
      setPlantillaActiva((actual) => ({ ...actual, ...data.plantilla, asunto, contenido_html: contenidoHtml, activo }))
      // Refrescar lista lateral
      setPlantillas((prev) => prev.map((item) => (item.codigo === codigoSeleccionado ? { ...item, asunto, activo } : item)))
    } catch (err) {
      notificarError(err, 'No se pudo guardar la plantilla de correo.')
    } finally {
      setGuardando(false)
    }
  }

  // Enviar prueba
  const enviarPrueba = async () => {
    if (!correoDestinoPrueba) {
      toast.error('Ingrese un correo de destino para la prueba.')
      return
    }
    setEnviandoPrueba(true)
    try {
      const { data } = await api.post(`correo/plantillas/${codigoSeleccionado}/prueba`, {
        destino: correoDestinoPrueba,
        asunto,
        contenido_html: contenidoHtml,
      })
      toast.success(data.message)
      setModalPrueba(false)
    } catch (err) {
      notificarError(err, 'No se pudo enviar la prueba de la plantilla.')
    } finally {
      setEnviandoPrueba(false)
    }
  }

  // Restablecer por defecto
  const restablecerValores = async () => {
    setRestableciendo(true)
    try {
      const { data } = await api.post(`correo/plantillas/${codigoSeleccionado}/restablecer`)
      toast.success(data.message)
      const p = data.plantilla
      setPlantillaActiva(p)
      setAsunto(p.asunto)
      setContenidoHtml(p.contenido_html)
      setActivo(p.activo)
      setVistaPreviaHtml(data.vista_previa?.html || '')
      setVistaPreviaAsunto(data.vista_previa?.asunto || '')
      setPlantillas((prev) => prev.map((item) => (item.codigo === codigoSeleccionado ? { ...item, asunto: p.asunto, activo: p.activo } : item)))
      setConfirmarRestablecer(false)
    } catch (err) {
      notificarError(err, 'No se pudo restablecer la plantilla.')
    } finally {
      setRestableciendo(false)
    }
  }

  const plantillasFiltradas = plantillas.filter((p) => {
    if (categoriaActiva === 'todas') return true
    return p.categoria === categoriaActiva
  })

  if (cargandoLista) return <Cargando />
  if (errorCarga) return <ErrorCarga mensaje={errorCarga} onReintentar={cargarLista} />

  return (
    <div className="space-y-4">
      {/* BARRA DE CATEGORÍAS */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-2 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setCategoriaActiva('todas')}
          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
            categoriaActiva === 'todas'
              ? 'bg-primario text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          Todas ({plantillas.length})
        </button>
        {Object.entries(categorias).map(([catKey, catNombre]) => {
          const count = plantillas.filter((p) => p.categoria === catKey).length
          return (
            <button
              key={catKey}
              type="button"
              onClick={() => setCategoriaActiva(catKey)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                categoriaActiva === catKey
                  ? 'bg-primario text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {catNombre} ({count})
            </button>
          )
        })}
      </div>

      {/* DISPOSICIÓN PRINCIPAL: LISTA LATERAL + ÁREA DE EDICIÓN Y PREVIA */}
      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        {/* LISTA DE PLANTILLAS */}
        <div className="space-y-2">
          {plantillasFiltradas.map((p) => {
            const esActiva = p.codigo === codigoSeleccionado
            return (
              <button
                key={p.codigo}
                type="button"
                onClick={() => seleccionar(p.codigo)}
                className={`w-full rounded-xl border p-3 text-left transition ${
                  esActiva
                    ? 'border-primario bg-primario-suave/40 shadow-xs dark:border-primario dark:bg-primario-suave/10'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <h3 className={`truncate text-xs font-bold ${esActiva ? 'text-primario' : 'text-slate-800 dark:text-slate-100'}`}>
                      {p.nombre}
                    </h3>
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-slate-500">
                      {p.descripcion}
                    </p>
                  </div>
                  <span
                    className={`size-2 shrink-0 rounded-full mt-1 ${
                      p.activo ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                    title={p.activo ? 'Plantilla activa' : 'Plantilla desactivada'}
                  />
                </div>
                <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 text-[10px] text-slate-400 dark:border-slate-800">
                  <span className="capitalize">{p.categoria}</span>
                  <span className="font-mono text-[9px] text-slate-400">{p.codigo}</span>
                </div>
              </button>
            )
          })}
        </div>

        {/* WORKSPACE: FORMULARIO DEL EDITOR + VISTA PREVIA */}
        {cargandoDetalle ? (
          <Tarjeta className="flex h-96 items-center justify-center p-8">
            <Cargando />
          </Tarjeta>
        ) : plantillaActiva ? (
          <div className="space-y-4">
            {/* CABECERA DE LA PLANTILLA ACTIVA */}
            <Tarjeta className="p-4 sm:p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      {plantillaActiva.nombre}
                    </h2>
                    <Insignia tono={activo ? 'exito' : 'neutro'}>
                      {activo ? 'Activa' : 'Desactivada'}
                    </Insignia>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {plantillaActiva.descripcion}
                  </p>
                </div>

                {editable && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Boton
                      variante="secundario"
                      tamano="sm"
                      icono={Send}
                      onClick={() => setModalPrueba(true)}
                    >
                      Enviar prueba
                    </Boton>
                    <Boton
                      variante="fantasma"
                      tamano="sm"
                      icono={RotateCcw}
                      onClick={() => setConfirmarRestablecer(true)}
                      title="Volver al contenido predeterminado"
                    >
                      Restablecer
                    </Boton>
                    <Boton
                      variante="primario"
                      tamano="sm"
                      icono={Save}
                      cargando={guardando}
                      onClick={guardar}
                    >
                      Guardar
                    </Boton>
                  </div>
                )}
              </div>

              {/* ASUNTO Y ESTADO */}
              <div className="mt-4 grid gap-3 pt-3 border-t border-slate-100 sm:grid-cols-3 dark:border-slate-800">
                <div className="sm:col-span-2">
                  <label htmlFor="p-asunto" className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Asunto del correo electrónico:
                  </label>
                  <input
                    id="p-asunto"
                    value={asunto}
                    disabled={!editable}
                    onChange={(e) => manejarCambioAsunto(e.target.value)}
                    placeholder="Asunto del correo..."
                    className={claseControl()}
                  />
                  {/* Chips de variables sugeridas para el asunto */}
                  <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[11px]">
                    <span className="text-slate-400">Insertar en asunto:</span>
                    {(plantillaActiva.variables || []).slice(0, 4).map((v) => (
                      <button
                        key={v.clave}
                        type="button"
                        onClick={() => insertarVariableEnAsunto(v.clave)}
                        title={`Ejemplo: ${v.ejemplo || v.descripcion}`}
                        className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-700 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                      >
                        {v.clave}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center sm:justify-end">
                  <Casilla
                    id="p-activo"
                    etiqueta="Plantilla activa"
                    descripcion={DESCRIPCION_ACTIVA[plantillaActiva.codigo] || 'Si la desactiva, este correo no se envía; el aviso sigue apareciendo dentro del sistema.'}
                    checked={activo}
                    onChange={setActivo}
                    disabled={!editable || plantillaActiva.codigo === 'recuperar_password'}
                  />
                </div>
              </div>
            </Tarjeta>

            {/* VARIABLES DISPONIBLES (PALETA INTERACTIVA) */}
            <Tarjeta className="p-3 bg-slate-50/70 border-dashed dark:bg-slate-800/20">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                <Sparkles className="size-3.5 text-amber-500" />
                Variables disponibles para esta plantilla
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Haga clic en cualquier etiqueta para insertarla directamente en el texto del correo:
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {(plantillaActiva.variables || []).map((v) => (
                  <button
                    key={v.clave}
                    type="button"
                    onClick={() => insertarVariableEnContenido(v.clave)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs transition hover:border-primario hover:bg-primario-suave/30 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-primario"
                    title={`${v.descripcion} (Ejemplo: ${v.ejemplo || ''})`}
                  >
                    <code className="font-mono font-semibold text-primario">{v.clave}</code>
                    <span className="text-[11px] text-slate-500 max-w-[140px] truncate">{v.descripcion}</span>
                  </button>
                ))}
              </div>
            </Tarjeta>

            {/* CONTENEDOR SPLIT: EDITOR VISUAL A LA IZQUIERDA + VISTA PREVIA A LA DERECHA */}
            <div className="grid gap-4 xl:grid-cols-2">
              {/* EDITOR VISUAL */}
              <Tarjeta className="p-4 sm:p-5">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Editor Visual del Mensaje
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    Soporta negrita, listas, enlaces y tablas
                  </span>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                  <EditorTexto
                    valor={contenidoHtml}
                    onChange={manejarCambioContenido}
                    deshabilitado={!editable}
                    placeholder="Redacte el cuerpo del mensaje..."
                    alto="min-h-72"
                  />
                </div>
              </Tarjeta>

              {/* VISTA PREVIA EN TIEMPO REAL */}
              <Tarjeta className="p-4 sm:p-5 flex flex-col">
                <div className="mb-2 flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Eye className="size-4 text-primario" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Vista Previa en Vivo
                    </h3>
                    {actualizandoPrevia && (
                      <span className="text-[10px] text-amber-500 animate-pulse">
                        Actualizando...
                      </span>
                    )}
                  </div>

                  {/* SELECTOR DE DISPOSITIVO */}
                  <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => setDispositivo('escritorio')}
                      title="Vista Escritorio"
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition ${
                        dispositivo === 'escritorio'
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                          : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                      }`}
                    >
                      <Monitor className="size-3.5" />
                      <span className="hidden sm:inline">Escritorio</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDispositivo('movil')}
                      title="Vista Móvil"
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition ${
                        dispositivo === 'movil'
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                          : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                      }`}
                    >
                      <Smartphone className="size-3.5" />
                      <span className="hidden sm:inline">Móvil</span>
                    </button>
                  </div>
                </div>

                {/* SIMULADOR DE CORREO */}
                <div className="rounded-lg border border-slate-200 bg-slate-100/80 p-2 dark:border-slate-800 dark:bg-slate-950/40 flex-1 flex flex-col items-center justify-center overflow-auto">
                  <div
                    className={`transition-all duration-300 w-full overflow-hidden ${
                      dispositivo === 'movil'
                        ? 'max-w-[375px] rounded-2xl border-4 border-slate-700 shadow-xl bg-white'
                        : 'max-w-full rounded-xl shadow-xs bg-white'
                    }`}
                  >
                    {/* Header simulado de cliente de correo */}
                    <div className="border-b border-slate-100 bg-slate-50 px-3 py-2 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                      <div className="truncate">
                        <strong>De:</strong> Sistema &lt;no-responder@institucion.edu.pe&gt;
                      </div>
                      <div className="truncate mt-0.5">
                        <strong>Asunto:</strong> <span className="text-slate-800 font-medium dark:text-slate-200">{vistaPreviaAsunto || asunto}</span>
                      </div>
                    </div>

                    {/* Contenido renderizado del correo */}
                    <div className="p-1 max-h-[500px] overflow-y-auto">
                      <iframe
                        srcDoc={vistaPreviaHtml}
                        title="Vista previa del correo"
                        className="w-full min-h-[460px] border-0"
                        sandbox="allow-same-origin"
                      />
                    </div>
                  </div>
                </div>
              </Tarjeta>
            </div>
          </div>
        ) : (
          <Tarjeta className="flex h-96 items-center justify-center p-8 text-center text-slate-400">
            Seleccione una plantilla de la lista para editarla y ver su vista previa.
          </Tarjeta>
        )}
      </div>

      {/* MODAL DE ENVIAR CORREO DE PRUEBA */}
      {modalPrueba && (
        <Modal
          abierto={modalPrueba}
          onCerrar={() => setModalPrueba(false)}
          titulo={`Enviar prueba de "${plantillaActiva?.nombre}"`}
          icono={Send}
          tamano="sm"
          bloquearCierre={enviandoPrueba}
          pie={
            <>
              <Boton variante="secundario" onClick={() => setModalPrueba(false)} disabled={enviandoPrueba}>
                Cancelar
              </Boton>
              <Boton variante="primario" icono={Send} cargando={enviandoPrueba} onClick={enviarPrueba}>
                Enviar correo
              </Boton>
            </>
          }
        >
          <div className="space-y-4">
            <p className="text-xs text-slate-500">
              Se enviará una copia real de este correo con datos simulados a la dirección que indique:
            </p>
            <Campo etiqueta="Enviar correo de prueba a" htmlFor="correo-prueba-dest">
              <input
                id="correo-prueba-dest"
                type="email"
                value={correoDestinoPrueba}
                onChange={(e) => setCorreoDestinoPrueba(e.target.value)}
                placeholder="su-correo@ejemplo.com"
                className={claseControl()}
              />
            </Campo>
          </div>
        </Modal>
      )}

      {/* MODAL DE CONFIRMACIÓN PARA RESTABLECER */}
      {confirmarRestablecer && (
        <ConfirmDialog
          abierto={confirmarRestablecer}
          onCancelar={() => setConfirmarRestablecer(false)}
          onConfirmar={restablecerValores}
          cargando={restableciendo}
          titulo="¿Restablecer plantilla predeterminada?"
          mensaje="Esta acción reemplazará el asunto y el contenido visual actual con el texto oficial predeterminado del sistema. Los cambios que no haya guardado se perderán."
          textoConfirmar="Sí, restablecer"
          tono="peligro"
        />
      )}

      {/* AVISO DE CAMBIOS SIN GUARDAR AL CAMBIAR DE PLANTILLA */}
      <ConfirmDialog
        abierto={!!cambioPendiente}
        onCancelar={() => setCambioPendiente(null)}
        onConfirmar={() => {
          setCodigoSeleccionado(cambioPendiente)
          setCambioPendiente(null)
        }}
        titulo="¿Descartar los cambios?"
        mensaje={`Hay cambios sin guardar en "${plantillaActiva?.nombre}". Si cambia de plantilla, se perderán.`}
        textoConfirmar="Descartar y cambiar"
        tono="peligro"
      />
    </div>
  )
}
