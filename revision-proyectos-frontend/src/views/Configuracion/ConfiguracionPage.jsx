import { useCallback, useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { FileText, HelpCircle, ImageOff, ImagePlus, KeyRound, Lock, Palette, Save, SlidersHorizontal, TriangleAlert } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import Campo, { Casilla, claseControl } from '@/components/common/Campo'
import { Aviso, Cargando, ErrorCarga, Tarjeta } from '@/components/common/Estados'
import PageHeader from '@/components/common/PageHeader'
import PestanaModulos from '@/components/configuracion/PestanaModulos'
import { ArchivoPersonalizado, BotonRestablecer, PanelContraste, VistaPreviaApariencia } from '@/components/configuracion/Personalizacion'
import PestanaRespaldos from '@/components/configuracion/PestanaRespaldos'
import VistaPreviaLogin from '@/components/configuracion/VistaPreviaLogin'
import EditorTexto from '@/components/editor/EditorTexto'
import { useAuth } from '@/context/AuthContext'
import { useAyuda } from '@/context/AyudaContext'
import { useSistema } from '@/context/SistemaContext'
import { FONDOS_LOGIN, FUENTES, RADIOS } from '@/utils/apariencia'
import { coloresDelLogo } from '@/utils/coloresLogo'
import { erroresDeCampos, mensajeError, notificarError } from '@/utils/errores'
import { iconoPorNombre } from '@/utils/iconos'

const PESTANAS = [
  ['institucion', 'Institución'],
  ['login', 'Portada y Login'],
  ['apariencia', 'Apariencia'],
  ['consultas', 'Consultas externas'],
  ['proyectos', 'Proyectos'],
  ['semaforo', 'Seguimiento'],
  ['constancias', 'Constancias'],
  ['portal', 'Portal público'],
  ['modulos', 'Módulos'],
  ['mantenimiento', 'Respaldos y Mantenimiento'],
]

/** Archivo de la personalizacion => [grupo, campo] del formulario. */
const CAMPO_ARCHIVO = {
  logo_oscuro: ['apariencia', 'logo_oscuro'],
  favicon: ['apariencia', 'favicon'],
  fondo_login: ['login', 'fondo_imagen'],
  firma: ['constancias', 'firma_imagen'],
}

/** Subtitulo de un bloque de la configuracion. */
function Subtitulo({ children }) {
  return <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{children}</h3>
}

/** Muestra de un color con su codigo. */
function Muestra({ color, texto }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
      <span className="size-5 rounded-md border border-black/10" style={{ background: color }} />
      {texto} <span className="font-mono text-slate-400">{color}</span>
    </span>
  )
}

/** Colores propuestos a partir del logo: vista previa y botones para usarlos o no. */
function AvisoColoresLogo({ propuesta, onUsar, onDescartar }) {
  if (!propuesta) return null
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-800/40">
      <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100"><Palette className="size-4" /> Colores tomados del logo</p>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">
        <Muestra color={propuesta.principal} texto="Principal" />
        <Muestra color={propuesta.acento} texto="Acento" />
      </div>
      {propuesta.ajustado && (
        <p className="mt-1.5 text-xs text-slate-500">
          El color del logo ({propuesta.principalOriginal}) se oscureció un poco para que el texto blanco de los botones se lea bien (contraste AA).
        </p>
      )}
      {propuesta.monocromo && <p className="mt-1.5 text-xs text-slate-500">El logo tiene un solo color: el acento se derivó de él.</p>}
      <div className="mt-3 flex flex-wrap items-center gap-3 rounded-md bg-white p-2.5 dark:bg-slate-900">
        <span className="inline-flex h-8 items-center rounded-lg px-3 text-xs font-medium text-white" style={{ background: propuesta.principal }}>Botón principal</span>
        <span className="text-xs font-medium underline" style={{ color: propuesta.principal }}>Enlace</span>
        <span className="text-xs font-semibold" style={{ color: propuesta.acento }}>Texto de acento</span>
        <span className="inline-flex items-center rounded-md px-2 py-1 text-xs font-medium" style={{ color: propuesta.principal, background: `color-mix(in srgb, ${propuesta.principal} 10%, transparent)` }}>Menú activo</span>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Boton tamano="sm" icono={Palette} onClick={onUsar}>Usar estos colores</Boton>
        <Boton tamano="sm" variante="secundario" onClick={onDescartar}>Mantener los actuales</Boton>
      </div>
    </div>
  )
}

function CampoColor({ id, etiqueta, valor, onChange, error, ayuda }) {
  return (
    <Campo etiqueta={etiqueta} htmlFor={id} requerido error={error} ayuda={ayuda}>
      <div className="flex gap-2">
        <input type="color" value={/^#[0-9a-f]{6}$/i.test(valor || '') ? valor : '#000000'} onChange={(ev) => onChange(ev.target.value.toUpperCase())}
          aria-label={`${etiqueta}: selector`} className="h-9 w-12 cursor-pointer rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900" />
        <input id={id} value={valor || ''} onChange={(ev) => onChange(ev.target.value)} maxLength={7} className={`${claseControl(error)} font-mono`} />
      </div>
    </Campo>
  )
}

export default function ConfiguracionPage() {
  const { puede, usuario } = useAuth()
  const esSuperadmin = !!usuario?.es_superadmin
  const { e, recargar: recargarSistema } = useSistema()
  const { registrarSubarea, abrirAyuda } = useAyuda()
  const [pestana, setPestana] = useState('institucion')
  const [respuesta, setRespuesta] = useState(null)
  const [valores, setValores] = useState(null)
  const [errores, setErrores] = useState({})
  const [guardando, setGuardando] = useState(false)
  const [subiendo, setSubiendo] = useState(false)
  // Colores propuestos a partir del logo (decision L1: solo llenan los campos; se aplican al guardar).
  const [propuesta, setPropuesta] = useState(null)
  const [tomando, setTomando] = useState(false)
  // Archivos recien elegidos (vista previa local, sin guardar): tipo => URL del navegador.
  const [locales, setLocales] = useState({})
  const [generandoPdf, setGenerandoPdf] = useState(false)
  const archivoLogo = useRef(null)
  const editable = puede('configuracion', 'editar')

  useEffect(() => {
    registrarSubarea(pestana)
  }, [pestana, registrarSubarea])

  const [errorCarga, setErrorCarga] = useState(null)

  const cargar = useCallback(async () => {
    setErrorCarga(null)
    try {
      const { data } = await api.get('configuracion')
      setRespuesta(data)
      setValores({ ...data.valores, login: { ...data.valores.login, tarjetas: data.valores.login.tarjetas || [] } })
    } catch (error) {
      setErrorCarga(mensajeError(error, 'No se pudo cargar la configuración.'))
    }
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  const poner = (grupo, campo, valor) => {
    setValores((v) => ({ ...v, [grupo]: { ...v[grupo], [campo]: valor } }))
    setErrores((x) => ({ ...x, [`${grupo}.${campo}`]: undefined }))
  }

  const ponerTarjeta = (indice, campo, valor) => {
    const tarjetas = valores.login.tarjetas.map((t, i) => (i === indice ? { ...t, [campo]: valor } : t))
    poner('login', 'tarjetas', tarjetas)
  }

  const guardar = async () => {
    setGuardando(true)
    try {
      const { data } = await api.put('configuracion', valores)
      toast.success(data.message)
      setErrores({})
      await Promise.all([cargar(), recargarSistema()])
      setLocales({})
    } catch (error) {
      const campos = erroresDeCampos(error)
      setErrores(campos)
      // Lleva a la pestana del primer error.
      const primero = Object.keys(campos)[0]
      if (primero) setPestana(primero.split('.')[0])
      notificarError(error, 'No se pudo guardar la configuración.')
    } finally {
      setGuardando(false)
    }
  }

  /** Ruta de un archivo de la personalizacion recien subido (o null para quitarlo). */
  const ponerArchivo = (tipo, ruta, urlLocal) => {
    const [grupo, campo] = CAMPO_ARCHIVO[tipo]
    poner(grupo, campo, ruta)
    setLocales((l) => ({ ...l, [tipo]: urlLocal }))
  }

  /** Direccion para mostrar un archivo publico: el recien elegido o el guardado. */
  const srcArchivo = (tipo) => {
    const [grupo, campo] = CAMPO_ARCHIVO[tipo]
    const ruta = valores?.[grupo]?.[campo]
    if (!ruta) return null
    if (locales[tipo]) return locales[tipo]
    return ruta === respuesta?.archivos?.[tipo]?.ruta ? respuesta.archivos[tipo].url : null
  }

  /** Llena el formulario de la seccion con los valores originales (se aplican al guardar). */
  const restablecer = (seccion) => {
    const originales = respuesta?.originales?.[seccion] || {}
    setValores((v) => {
      const nuevo = { ...v }
      for (const [clave, valor] of Object.entries(originales)) {
        const [grupo, campo] = clave.split('.')
        nuevo[grupo] = { ...nuevo[grupo], [campo]: clave === 'login.tarjetas' ? (valor || []) : valor }
      }
      return nuevo
    })
    setErrores((x) => Object.fromEntries(Object.entries(x).filter(([k]) => !Object.keys(originales).some((c) => k.startsWith(c)))))
    toast.success('Se restablecieron los valores originales en el formulario. Pulse "Guardar cambios" para aplicarlos.')
  }

  /** PDF de una constancia de ejemplo con los valores del formulario, sin guardarlos. */
  const vistaPreviaPdf = async () => {
    // La ventana se abre antes de esperar al servidor para que el navegador no la bloquee.
    const ventana = window.open('', '_blank')
    setGenerandoPdf(true)
    try {
      const { data } = await api.post('configuracion/vista-previa-constancia', {
        institucion: { nombre: valores.institucion.nombre, sigla: valores.institucion.sigla, pie_pdf: valores.institucion.pie_pdf },
        apariencia: { color_primario: valores.apariencia.color_primario },
        constancias: {
          titulo: valores.constancias.titulo,
          firmante_nombre: valores.constancias.firmante_nombre,
          firmante_cargo: valores.constancias.firmante_cargo,
          firma_imagen: valores.constancias.firma_imagen,
        },
        pdf: { franjas: !!valores.pdf?.franjas },
      }, { responseType: 'blob' })
      const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }))
      if (ventana) {
        ventana.location.href = url
      } else {
        // Ventanas emergentes bloqueadas: se descarga el PDF sin salir de la pagina (no se pierde lo que no se guardo).
        const enlace = document.createElement('a')
        enlace.href = url
        enlace.download = 'vista-previa-constancia.pdf'
        document.body.appendChild(enlace)
        enlace.click()
        enlace.remove()
      }
      setTimeout(() => URL.revokeObjectURL(url), 60000)
    } catch (error) {
      ventana?.close()
      setErrores(erroresDeCampos(error))
      notificarError(error, 'No se pudo generar la vista previa.')
    } finally {
      setGenerandoPdf(false)
    }
  }

  const subirLogo = async (archivo) => {
    if (!archivo) return
    const formulario = new FormData()
    formulario.append('logo', archivo)
    setSubiendo(true)
    try {
      const { data } = await api.post('configuracion/logo', formulario)
      toast.success(data.message)
      setRespuesta((r) => ({ ...r, logo_url: data.logo_url }))
      await recargarSistema()
      await proponerColores(archivo)
    } catch (error) {
      notificarError(error, 'No se pudo subir el logo.')
    } finally {
      setSubiendo(false)
      if (archivoLogo.current) archivoLogo.current.value = ''
    }
  }

  /** Propone los colores del logo (archivo o Blob). Si el logo no tiene colores, lo avisa. */
  const proponerColores = async (archivo) => {
    try {
      const colores = await coloresDelLogo(archivo)
      if (!colores) {
        setPropuesta(null)
        toast('El logo no tiene colores (solo blanco, negro o grises): se mantienen los colores actuales.', { id: 'logo-sin-color' })
        return
      }
      setPropuesta(colores)
    } catch {
      toast.error('No se pudieron leer los colores del logo. Puede elegirlos a mano en Apariencia.')
    }
  }

  /** Vuelve a tomar los colores del logo ya guardado. */
  const tomarDelLogo = async () => {
    setTomando(true)
    try {
      const archivo = await fetch(respuesta.logo_url).then((r) => {
        if (!r.ok) throw new Error()
        return r.blob()
      })
      await proponerColores(archivo)
    } catch {
      toast.error('No se pudo leer el logo guardado. Vuelva a subirlo.')
    } finally {
      setTomando(false)
    }
  }

  const usarColores = () => {
    poner('apariencia', 'color_primario', propuesta.principal)
    poner('apariencia', 'color_acento', propuesta.acento)
    setPropuesta(null)
    toast.success('Colores listos. Pulse "Guardar cambios" para aplicarlos a todos.')
  }

  const quitarLogo = async () => {
    setSubiendo(true)
    try {
      const { data } = await api.delete('configuracion/logo')
      toast.success(data.message)
      setRespuesta((r) => ({ ...r, logo_url: null }))
      await recargarSistema()
    } catch (error) {
      notificarError(error)
    } finally {
      setSubiendo(false)
    }
  }

  if (errorCarga && !valores) return <ErrorCarga mensaje={errorCarga} onReintentar={cargar} />
  if (!valores) return <Cargando />

  const err = (clave) => errores[clave]
  const texto = (grupo, campo, etiqueta, opciones = {}) => {
    const deshabilitado = opciones.disabled !== undefined ? opciones.disabled : !editable
    return (
      <Campo etiqueta={etiqueta} htmlFor={`cf-${grupo}-${campo}`} requerido={opciones.requerido} error={err(`${grupo}.${campo}`)}
        ayuda={opciones.ayuda} className={opciones.className}>
        {opciones.multilinea ? (
          <textarea id={`cf-${grupo}-${campo}`} value={valores[grupo][campo] ?? ''} onChange={(ev) => poner(grupo, campo, ev.target.value)}
            maxLength={opciones.max} rows={3} disabled={deshabilitado}
            className={`${claseControl(err(`${grupo}.${campo}`))} h-auto py-2 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed dark:disabled:bg-slate-800/60 dark:disabled:text-slate-400`} />
        ) : (
          <input id={`cf-${grupo}-${campo}`} type={opciones.tipo || 'text'} value={valores[grupo][campo] ?? ''}
            onChange={(ev) => poner(grupo, campo, opciones.tipo === 'number' ? (ev.target.value === '' ? '' : Number(ev.target.value)) : ev.target.value)}
            maxLength={opciones.max} min={opciones.min} max={opciones.maximo} disabled={deshabilitado}
            className={`${claseControl(err(`${grupo}.${campo}`))} disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed dark:disabled:bg-slate-800/60 dark:disabled:text-slate-400`} />
        )}
      </Campo>
    )
  }

  const select = (grupo, campo, etiqueta, opciones, extra = {}) => (
    <Campo etiqueta={etiqueta} htmlFor={`cf-${grupo}-${campo}`} requerido error={err(`${grupo}.${campo}`)} ayuda={extra.ayuda} className={extra.className}>
      <select id={`cf-${grupo}-${campo}`} value={valores[grupo]?.[campo] ?? ''} onChange={(ev) => poner(grupo, campo, ev.target.value)}
        disabled={!editable} className={claseControl(err(`${grupo}.${campo}`))}>
        {opciones.map(([valor, nombre]) => <option key={valor} value={valor}>{nombre}</option>)}
      </select>
    </Campo>
  )

  return (
    <>
      <PageHeader
        icono={SlidersHorizontal}
        titulo={e('menu.configuracion')}
        descripcion="Datos de la institución, textos del inicio de sesión, colores, consultas externas, proyectos y seguimiento. La seguridad está en el Administrador de seguridad."
        acciones={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => abrirAyuda('configuracion', pestana)}
              aria-label={`Ver ayuda de ${PESTANAS.find(([k]) => k === pestana)?.[1] || 'esta sección'}`}
              title={`Ver ayuda de ${PESTANAS.find(([k]) => k === pestana)?.[1] || 'esta sección'}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 hover:text-primario dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <HelpCircle className="size-3.5 text-amber-500" />
              {/* En celular solo el icono: el texto largo desbordaba la cabecera. */}
              <span className="hidden sm:inline">Ayuda de {PESTANAS.find(([k]) => k === pestana)?.[1] || 'esta pantalla'}</span>
            </button>
            {editable && pestana !== 'modulos' && pestana !== 'mantenimiento' && (
              <Boton icono={Save} cargando={guardando} onClick={guardar}>Guardar cambios</Boton>
            )}
          </div>
        }
      />

      <div className="mb-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-slate-200 dark:border-slate-800" role="tablist">
        {PESTANAS.map(([clave, nombre]) => {
          const conError = Object.keys(errores).some((k) => errores[k] && k.startsWith(`${clave}.`))
          return (
            <button
              key={clave}
              type="button"
              role="tab"
              aria-selected={pestana === clave}
              onClick={() => setPestana(clave)}
              className={`-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-xs font-medium
                ${pestana === clave ? 'border-primario text-primario' : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-200'}`}
            >
              {nombre}
              {conError && <TriangleAlert className="size-3.5 text-red-500" aria-label="Tiene errores" />}
            </button>
          )
        })}
      </div>

      <Tarjeta className="p-4 sm:p-5">
        {pestana === 'institucion' && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_260px]">
            <div className="grid content-start gap-3 sm:grid-cols-2">
              {texto('institucion', 'nombre_sistema', 'Nombre del sistema', { requerido: true, max: 120, className: 'sm:col-span-2' })}
              {texto('institucion', 'nombre', 'Nombre de la institución', { requerido: true, max: 150, className: 'sm:col-span-2' })}
              {texto('institucion', 'sigla', 'Sigla', { requerido: true, max: 10, ayuda: 'Se muestra en lugar del logo si no hay uno.' })}
              {texto('institucion', 'telefono', 'Teléfono', { max: 30 })}
              {texto('institucion', 'correo', 'Correo de contacto', { tipo: 'email', max: 150 })}
              {texto('institucion', 'direccion', 'Dirección', { max: 255 })}
              {esSuperadmin && texto(
                'institucion',
                'desarrollado_por',
                <span className="inline-flex items-center gap-1.5">
                  Pie de página (desarrollador)
                  {!esSuperadmin && (
                    <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      <Lock className="size-2.5 text-amber-500" /> Solo Superadmin
                    </span>
                  )}
                </span>,
                {
                  max: 120,
                  disabled: !esSuperadmin,
                  ayuda: esSuperadmin
                    ? 'Ejemplo: Realizado por INTELECTALAB. Vacío: no se muestra.'
                    : 'Protegido: Solo el superadministrador puede modificar los créditos del desarrollador.',
                }
              )}
              {esSuperadmin && texto(
                'institucion',
                'desarrollado_url',
                <span className="inline-flex items-center gap-1.5">
                  Dirección URL del desarrollador
                  {!esSuperadmin && (
                    <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      <Lock className="size-2.5 text-amber-500" /> Solo Superadmin
                    </span>
                  )}
                </span>,
                {
                  tipo: 'url',
                  max: 255,
                  disabled: !esSuperadmin,
                  ayuda: esSuperadmin
                    ? 'Enlace web. Ejemplo: https://intelectalab.com'
                    : 'Protegido: Solo el superadministrador puede modificar este enlace.',
                }
              )}
              {texto('institucion', 'pie_pdf', 'Pie de página de los documentos PDF', { max: 500, multilinea: true, className: 'sm:col-span-2' })}
              <div className="space-y-2 border-t border-slate-100 pt-3 sm:col-span-2 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">Política de privacidad (Ley N.° 29733)</p>
                <p className="text-xs text-slate-500">
                  Todos deben aceptarla al ingresar. Si la deja vacía, no se pide. Al cambiar la versión, todos deben aceptarla de nuevo.
                </p>
                <Campo etiqueta="Texto de la política" error={errores['institucion.politica_privacidad']}>
                  <EditorTexto valor={valores.institucion.politica_privacidad || ''} onChange={(v) => poner('institucion', 'politica_privacidad', v)}
                    etiqueta="Política de privacidad" deshabilitado={!editable} placeholder="Cómo trata la institución los datos personales..." />
                </Campo>
                <div className="max-w-xs">
                  {texto('institucion', 'politica_version', 'Versión', { requerido: true, max: 20, ayuda: 'Por ejemplo 1, 2 o 2026-11.' })}
                </div>
              </div>
            </div>
            <div>
              <p className="mb-1 text-xs font-medium text-slate-600 dark:text-slate-300">Logo</p>
              <div className="flex h-32 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/40">
                {respuesta.logo_url ? (
                  <img src={respuesta.logo_url} alt="Logo de la institución" className="max-h-full max-w-full object-contain" />
                ) : (
                  <span className="text-center text-xs text-slate-400">Sin logo. Se muestra la sigla &quot;{valores.institucion.sigla}&quot;.</span>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-400">PNG, JPG o WEBP. Máximo 1 MB. Mejor con fondo transparente.</p>
              {editable && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <input ref={archivoLogo} type="file" accept="image/png,image/jpeg,image/webp" className="hidden"
                    onChange={(ev) => subirLogo(ev.target.files?.[0])} aria-label="Archivo del logo" />
                  <Boton variante="secundario" tamano="sm" icono={ImagePlus} cargando={subiendo} onClick={() => archivoLogo.current?.click()}>
                    {respuesta.logo_url ? 'Cambiar logo' : 'Subir logo'}
                  </Boton>
                  {respuesta.logo_url && (
                    <Boton variante="fantasma" tamano="sm" icono={ImageOff} disabled={subiendo} onClick={quitarLogo}>Quitar</Boton>
                  )}
                </div>
              )}
              {editable && propuesta && (
                <div className="mt-3">
                  <AvisoColoresLogo propuesta={propuesta} onUsar={usarColores} onDescartar={() => setPropuesta(null)} />
                </div>
              )}
            </div>
          </div>
        )}

        {pestana === 'login' && (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.1fr_1fr]">
            {/* Columna de controles */}
            <div className="space-y-6">
              {editable && (
                <div className="flex justify-end">
                  <BotonRestablecer onClick={() => restablecer('login')} />
                </div>
              )}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Textos principales de la portada
                </h3>
                <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                  {texto('login', 'titulo', 'Título (primera línea)', { requerido: true, max: 80 })}
                  {texto('login', 'titulo_resaltado', 'Título resaltado (en color de acento)', { max: 80 })}
                  {texto('login', 'descripcion', 'Descripción', { max: 300, multilinea: true, className: 'sm:col-span-2' })}
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Tarjetas informativas (hasta 3)
                </h3>
                <div className="mt-2.5 grid gap-3 sm:grid-cols-3">
                  {valores.login.tarjetas.map((t, i) => {
                    const Icono = iconoPorNombre(t.icono)
                    return (
                      <div key={i} className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                        <div className="flex items-center gap-2">
                          <span className="flex size-8 items-center justify-center rounded-lg bg-acento-suave text-acento"><Icono className="size-4" /></span>
                          <select value={t.icono} onChange={(ev) => ponerTarjeta(i, 'icono', ev.target.value)} disabled={!editable}
                            aria-label={`Icono de la tarjeta ${i + 1}`} className={claseControl(err(`login.tarjetas.${i}.icono`))}>
                            {respuesta.iconos_login.map((n) => <option key={n} value={n}>{n}</option>)}
                          </select>
                        </div>
                        <input value={t.titulo} onChange={(ev) => ponerTarjeta(i, 'titulo', ev.target.value)} maxLength={40} disabled={!editable}
                          placeholder="Título" aria-label={`Título de la tarjeta ${i + 1}`} className={claseControl(err(`login.tarjetas.${i}.titulo`))} />
                        <textarea value={t.texto} onChange={(ev) => ponerTarjeta(i, 'texto', ev.target.value)} maxLength={90} rows={2} disabled={!editable}
                          placeholder="Texto" aria-label={`Texto de la tarjeta ${i + 1}`} className={`${claseControl(err(`login.tarjetas.${i}.texto`))} h-auto py-2`} />
                        {editable && (
                          <button type="button" onClick={() => poner('login', 'tarjetas', valores.login.tarjetas.filter((_, x) => x !== i))}
                            className="text-xs text-red-600 hover:underline">Quitar tarjeta</button>
                        )}
                      </div>
                    )
                  })}
                  {editable && valores.login.tarjetas.length < 3 && (
                    <button type="button" onClick={() => poner('login', 'tarjetas', [...valores.login.tarjetas, { icono: 'Layers', titulo: '', texto: '' }])}
                      className="flex min-h-32 items-center justify-center rounded-lg border border-dashed border-slate-300 text-xs text-slate-500 hover:border-primario hover:text-primario dark:border-slate-700">
                      + Agregar tarjeta
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                <Subtitulo>Fondo y disposición</Subtitulo>
                <div className="grid gap-3 sm:grid-cols-2">
                  {select('login', 'fondo', 'Fondo del panel de presentación', FONDOS_LOGIN,
                    { ayuda: 'Los patrones vienen incluidos. Con imagen, se le pone encima el color principal para que el texto se lea.' })}
                  {select('login', 'panel_posicion', 'Posición del panel', [['izquierda', 'A la izquierda'], ['derecha', 'A la derecha']],
                    { ayuda: 'En el celular el panel no se muestra.' })}
                </div>
                {valores.login.fondo === 'imagen' && (
                  <div className="max-w-sm">
                    <ArchivoPersonalizado tipo="fondo_login" etiqueta="Imagen de fondo" acepta="image/png,image/jpeg,image/webp"
                      ayuda="PNG, JPG o WEBP, hasta 2 MB. Mejor horizontal y sin textos."
                      ruta={valores.login.fondo_imagen} guardado={respuesta.archivos?.fondo_login} local={locales.fondo_login}
                      onCambio={(r, u) => ponerArchivo('fondo_login', r, u)} editable={editable} />
                  </div>
                )}
                {err('login.fondo') && <p className="text-[11px] font-medium text-rose-600">{err('login.fondo')}</p>}
                <Casilla id="cf-login-perfiles" etiqueta="Mostrar la elección de perfil" checked={valores.login.mostrar_perfiles !== false} disabled={!editable}
                  descripcion="Si la oculta, cada persona ingresa con su primer perfil y luego puede cambiarlo desde su menú."
                  onChange={(v) => poner('login', 'mostrar_perfiles', v)} />
              </div>

              <div className="space-y-3">
                <Subtitulo>Aviso temporal</Subtitulo>
                <div className="grid gap-3 sm:grid-cols-[1fr_220px]">
                  {texto('login', 'aviso_texto', 'Mensaje', { max: 300, multilinea: true,
                    ayuda: 'Por ejemplo: Mantenimiento programado el sábado de 8:00 a 12:00. Vacío: no se muestra.' })}
                  <Campo etiqueta="Se muestra hasta" htmlFor="cf-login-aviso-hasta" error={err('login.aviso_hasta')} ayuda="Hora de Lima. Al llegar, deja de mostrarse solo.">
                    <input id="cf-login-aviso-hasta" type="datetime-local" disabled={!editable}
                      value={(valores.login.aviso_hasta || '').replace(' ', 'T').slice(0, 16)}
                      onChange={(ev) => poner('login', 'aviso_hasta', ev.target.value || null)}
                      className={claseControl(err('login.aviso_hasta'))} />
                  </Campo>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Colores de la portada
                </h3>
                <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                  <CampoColor id="cf-primario-login" etiqueta="Color principal (fondo izquierda y botón)" valor={valores.apariencia.color_primario}
                    onChange={(v) => poner('apariencia', 'color_primario', v)} error={err('apariencia.color_primario')}
                    ayuda="Color de fondo del panel de presentación y botón ingresar." />
                  <CampoColor id="cf-acento-login" etiqueta="Color de acento (título e iconos)" valor={valores.apariencia.color_acento}
                    onChange={(v) => poner('apariencia', 'color_acento', v)} error={err('apariencia.color_acento')}
                    ayuda="Color del texto resaltado y detalles de las tarjetas." />
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Identidad y pie de página
                </h3>
                <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                  {texto('institucion', 'nombre_sistema', 'Nombre del sistema', { requerido: true, max: 120 })}
                  {texto('institucion', 'sigla', 'Sigla (se muestra si no hay logo)', { requerido: true, max: 10 })}
                  {esSuperadmin && texto(
                    'institucion',
                    'desarrollado_por',
                    <span className="inline-flex items-center gap-1.5">
                      Pie de página (desarrollador)
                      {!esSuperadmin && (
                        <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                          <Lock className="size-2.5 text-amber-500" /> Solo Superadmin
                        </span>
                      )}
                    </span>,
                    {
                      max: 120,
                      disabled: !esSuperadmin,
                      ayuda: esSuperadmin
                        ? 'Ejemplo: Realizado por INTELECTALAB'
                        : 'Protegido: Solo el superadministrador puede modificar los créditos del desarrollador.',
                    }
                  )}
                  {esSuperadmin && texto(
                    'institucion',
                    'desarrollado_url',
                    <span className="inline-flex items-center gap-1.5">
                      Dirección URL del desarrollador
                      {!esSuperadmin && (
                        <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                          <Lock className="size-2.5 text-amber-500" /> Solo Superadmin
                        </span>
                      )}
                    </span>,
                    {
                      tipo: 'url',
                      max: 255,
                      disabled: !esSuperadmin,
                      ayuda: esSuperadmin
                        ? 'Ejemplo: https://intelectalab.com'
                        : 'Protegido: Solo el superadministrador puede modificar este enlace.',
                    }
                  )}
                </div>
              </div>
            </div>

            {/* Columna de vista previa en tiempo real */}
            <div className="xl:sticky xl:top-4 xl:self-start">
              <VistaPreviaLogin valores={valores} logoUrl={respuesta.logo_url} logoOscuroUrl={srcArchivo('logo_oscuro')} fondoUrl={srcArchivo('fondo_login')} />
            </div>
          </div>
        )}

        {pestana === 'apariencia' && (
          <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
            <div className="space-y-5">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Subtitulo>Colores</Subtitulo>
                  {editable && <BotonRestablecer onClick={() => restablecer('apariencia')} />}
                </div>
                {editable && respuesta.logo_url && !propuesta && (
                  <Boton tamano="sm" variante="secundario" icono={Palette} cargando={tomando} onClick={tomarDelLogo}>Tomar colores del logo</Boton>
                )}
                {editable && <AvisoColoresLogo propuesta={propuesta} onUsar={usarColores} onDescartar={() => setPropuesta(null)} />}
                <div className="grid gap-3 sm:grid-cols-2">
                  <CampoColor id="cf-primario" etiqueta="Color principal" valor={valores.apariencia.color_primario}
                    onChange={(v) => poner('apariencia', 'color_primario', v)} error={err('apariencia.color_primario')}
                    ayuda="Botones, enlaces y menú activo. En modo oscuro se aclara solo." />
                  <CampoColor id="cf-acento" etiqueta="Color de acento" valor={valores.apariencia.color_acento}
                    onChange={(v) => poner('apariencia', 'color_acento', v)} error={err('apariencia.color_acento')}
                    ayuda="Detalles y textos destacados (por defecto ámbar)." />
                </div>
                <PanelContraste primario={valores.apariencia.color_primario} acento={valores.apariencia.color_acento} editable={editable}
                  onPrimario={(c) => poner('apariencia', 'color_primario', c)} onAcento={(c) => poner('apariencia', 'color_acento', c)} />
              </div>

              <div className="space-y-3">
                <Subtitulo>Tipografía y esquinas</Subtitulo>
                <div className="grid gap-3 sm:grid-cols-2">
                  {select('apariencia', 'tipografia', 'Tipografía', Object.entries(FUENTES).map(([k, f]) => [k, f.nombre]),
                    { ayuda: 'Las fuentes vienen incluidas en el sistema: no se descargan de internet.' })}
                  {select('apariencia', 'radio', 'Esquinas', Object.entries(RADIOS).map(([k, r]) => [k, r.nombre]),
                    { ayuda: 'Suave es el diseño de siempre.' })}
                </div>
              </div>

              <div className="space-y-3">
                <Subtitulo>Logo para fondo oscuro e ícono de la pestaña</Subtitulo>
                <div className="grid gap-4 sm:grid-cols-2">
                  <ArchivoPersonalizado tipo="logo_oscuro" etiqueta="Logo para fondo oscuro (opcional)" acepta="image/png,image/jpeg,image/webp"
                    ayuda="Se usa en modo oscuro y sobre el panel de color del login. Si falta, se muestra el logo normal sobre una placa clara. PNG, JPG o WEBP, hasta 1 MB."
                    ruta={valores.apariencia.logo_oscuro} guardado={respuesta.archivos?.logo_oscuro} local={locales.logo_oscuro}
                    onCambio={(r, u) => ponerArchivo('logo_oscuro', r, u)} editable={editable} fondoOscuro />
                  <ArchivoPersonalizado tipo="favicon" etiqueta="Ícono de la pestaña (favicon)" acepta="image/png,image/x-icon,image/vnd.microsoft.icon,.ico"
                    ayuda="PNG o ICO cuadrado (por ejemplo 64 x 64), hasta 256 KB. Si no sube uno, se usa el logo. El título de la pestaña es el nombre del sistema."
                    ruta={valores.apariencia.favicon} guardado={respuesta.archivos?.favicon} local={locales.favicon}
                    onCambio={(r, u) => ponerArchivo('favicon', r, u)} editable={editable} alto="h-16" />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Los correos y los PDF usan el logo, el color principal y los datos de la institución de forma automática.
                </p>
              </div>
            </div>

            <div className="lg:sticky lg:top-4 lg:self-start">
              <VistaPreviaApariencia valores={valores} logoUrl={respuesta.logo_url} logoOscuroUrl={srcArchivo('logo_oscuro')} />
            </div>
          </div>
        )}

        {pestana === 'consultas' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Aviso className="sm:col-span-2">
              Permite completar los datos de una entidad con su RUC, o de una persona con su DNI, desde un proveedor externo.
              Requiere un token del proveedor. Mientras esté desactivado, los datos se llenan a mano.
            </Aviso>
            <div className="space-y-2 sm:col-span-2">
              <Casilla id="cf-ruc" etiqueta="Activar consulta de RUC" checked={!!valores.consultas.ruc_activa} disabled={!editable}
                onChange={(v) => poner('consultas', 'ruc_activa', v)} />
              <Casilla id="cf-dni" etiqueta="Activar consulta de DNI" descripcion="Completa los nombres en el formulario de usuarios a partir del DNI." checked={!!valores.consultas.dni_activa} disabled={!editable}
                onChange={(v) => poner('consultas', 'dni_activa', v)} />
            </div>
            <Campo etiqueta="Proveedor" htmlFor="cf-proveedor" requerido error={err('consultas.proveedor')}>
              <select id="cf-proveedor" value={valores.consultas.proveedor} onChange={(ev) => poner('consultas', 'proveedor', ev.target.value)}
                disabled={!editable} className={claseControl(err('consultas.proveedor'))}>
                {respuesta.proveedores.map((p) => <option key={p.valor} value={p.valor}>{p.nombre}</option>)}
              </select>
            </Campo>
            <Campo etiqueta="Token del proveedor" htmlFor="cf-token" error={err('consultas.token')}
              ayuda={respuesta.tiene_token ? 'Hay un token guardado. Déjelo vacío para conservarlo.' : 'Se guarda cifrado y nunca se vuelve a mostrar.'}>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                <input id="cf-token" type="password" autoComplete="off" value={valores.consultas.token ?? ''} disabled={!editable}
                  onChange={(ev) => poner('consultas', 'token', ev.target.value)} placeholder={respuesta.tiene_token ? 'Token guardado' : ''}
                  className={`${claseControl(err('consultas.token'))} pl-9`} />
              </div>
            </Campo>
          </div>
        )}
        {pestana === 'proyectos' && (
          <div className="grid gap-3 sm:grid-cols-2">
            {texto('proyectos', 'prefijo_codigo', 'Prefijo del código de proyecto', { requerido: true, max: 10,
              ayuda: `Los códigos se generan como ${valores.proyectos?.prefijo_codigo || 'PIA'}-AAAA-0001 y la numeración se reinicia cada año.` })}
            <Aviso className="sm:col-span-2">Cambiar el prefijo solo afecta a los proyectos que se creen desde ahora; los existentes conservan su código.</Aviso>
            <div className="sm:col-span-2">
              <Casilla id="cf-docs-oblig" etiqueta='Exigir documentos obligatorios para pasar a "En ejecución"'
                descripcion="Acuerdo de confidencialidad y acta de propiedad intelectual; también la constancia del comité de ética si el módulo de ética está activo y el proyecto involucra personas."
                checked={!!valores.proyectos.exigir_documentos_ejecucion} disabled={!editable}
                onChange={(v) => poner('proyectos', 'exigir_documentos_ejecucion', v)} />
            </div>
            <div className="sm:col-span-2">
              <Casilla id="cf-hito-exigir" etiqueta={`Exigir el ${e('termino.informe_hito').toLowerCase()} para aprobar una fase`}
                descripcion="El equipo presenta el informe con el análisis y el cumplimiento de los indicadores de la fase; sin él, la fase no se aprueba."
                checked={!!valores.hitos?.exigir_informe} disabled={!editable} onChange={(v) => poner('hitos', 'exigir_informe', v)} />
            </div>
            {texto('hitos', 'umbral_cumplimiento', 'Cumplimiento mínimo del informe (%)', { requerido: true, tipo: 'number', min: 0, maximo: 100,
              ayuda: 'Por debajo de este porcentaje la fase no se puede aprobar. Solo cuenta si la fase tiene indicadores.' })}
          </div>
        )}

        {pestana === 'constancias' && (
          <div className="grid gap-3 sm:grid-cols-2">
            {texto('constancias', 'prefijo_codigo', 'Prefijo del código', { requerido: true, max: 10,
              ayuda: `Las constancias se numeran ${valores.constancias?.prefijo_codigo || 'CST'}-AAAA-0001 y la numeración se reinicia cada año.` })}
            {texto('constancias', 'titulo', 'Título impreso', { requerido: true, max: 150 })}
            {texto('constancias', 'firmante_nombre', 'Nombre de quien firma', { max: 150 })}
            {texto('constancias', 'firmante_cargo', 'Cargo de quien firma', { max: 150 })}
            <div className="max-w-sm">
              <ArchivoPersonalizado tipo="firma" etiqueta="Firma escaneada (opcional)" acepta="image/png,image/jpeg"
                ayuda="Se imprime sobre la línea de firma. PNG con fondo transparente o JPG, hasta 512 KB. No es pública: solo aparece en el PDF."
                ruta={valores.constancias.firma_imagen} guardado={respuesta.archivos?.firma} local={locales.firma}
                onCambio={(r, u) => ponerArchivo('firma', r, u)} editable={editable} privado />
              {err('constancias.firma_imagen') && <p className="mt-1 text-[11px] font-medium text-rose-600">{err('constancias.firma_imagen')}</p>}
            </div>
            <div className="space-y-2">
              <Casilla id="cf-pdf-franjas" etiqueta="Franjas con el color principal en los PDF" checked={!!valores.pdf?.franjas} disabled={!editable}
                descripcion="Una franja arriba y otra abajo de cada página de las actas, constancias y reportes."
                onChange={(v) => poner('pdf', 'franjas', v)} />
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                El encabezado de los PDF lleva el logo y el nombre de la institución; el pie es el de la pestaña Institución.
              </p>
              <div className="flex flex-wrap gap-2">
                <Boton tamano="sm" variante="secundario" icono={FileText} cargando={generandoPdf} onClick={vistaPreviaPdf}>Vista previa en PDF</Boton>
                {editable && <BotonRestablecer onClick={() => restablecer('constancias')} />}
              </div>
              <p className="text-[11px] text-slate-400">La vista previa usa los valores del formulario sin guardarlos.</p>
            </div>
            <Aviso className="sm:col-span-2">Los cambios se aplican a las constancias que se emitan desde ahora; las ya emitidas conservan lo que se imprimió (también la firma).</Aviso>
          </div>
        )}

        {pestana === 'modulos' && <PestanaModulos editable={editable} />}

        {pestana === 'mantenimiento' && <PestanaRespaldos editable={editable} />}

        {pestana === 'portal' && (
          <div className="grid gap-3">
            <Casilla id="cf-portal" etiqueta="Mostrar el portal público" checked={!!valores.portal.activo} disabled={!editable}
              descripcion="Si lo desactiva, el portal muestra un aviso. La verificación de constancias por código sigue funcionando." onChange={(v) => poner('portal', 'activo', v)} />
            {texto('portal', 'titulo', 'Título del portal', { requerido: true, max: 150 })}
            {texto('portal', 'descripcion', 'Texto de presentación', { max: 400, multilinea: true })}
            <div className="space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
              <Subtitulo>Encabezado</Subtitulo>
              <Casilla id="cf-portal-encabezado" etiqueta="Usar un encabezado propio" checked={!!valores.portal.encabezado_propio} disabled={!editable}
                descripcion="Barra con el color principal, el logo y su propio título. Si no, se usa el logo y el nombre del sistema."
                onChange={(v) => poner('portal', 'encabezado_propio', v)} />
              {valores.portal.encabezado_propio && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {texto('portal', 'encabezado_titulo', 'Título del encabezado', { requerido: true, max: 120 })}
                  {texto('portal', 'encabezado_subtitulo', 'Subtítulo', { max: 200 })}
                </div>
              )}
            </div>
            <div className="space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
              <Subtitulo>Enlaces del pie</Subtitulo>
              <div className="grid gap-3 sm:grid-cols-2">
                {texto('portal', 'sitio_web', 'Sitio web de la institución', { tipo: 'url', max: 255, ayuda: 'Por ejemplo https://www.institucion.edu.pe. Vacío: no se muestra.' })}
                {texto('portal', 'contacto', 'Contacto', { max: 255, ayuda: 'Un correo o una dirección web. Vacío: se usa el correo de la institución.' })}
              </div>
              <Casilla id="cf-portal-politica" etiqueta="Mostrar el enlace a la política de privacidad" checked={valores.portal.mostrar_politica !== false} disabled={!editable}
                descripcion="Abre una página del portal con la política de la pestaña Institución (Ley N.° 29733). Si la política está vacía, no se muestra."
                onChange={(v) => poner('portal', 'mostrar_politica', v)} />
            </div>
            {editable && <div><BotonRestablecer onClick={() => restablecer('portal')} /></div>}
            <Aviso>Cada proyecto decide qué se publica desde su botón "Visibilidad". Nunca se muestran DNI, correos ni teléfonos.</Aviso>
          </div>
        )}

        {pestana === 'semaforo' && (
          <div className="grid gap-3 sm:grid-cols-3">
            {texto('semaforo', 'rojo_puntos', 'Rojo: puntos de retraso', { requerido: true, tipo: 'number', min: 2, maximo: 50,
              ayuda: 'Rojo si el avance real está más de estos puntos por debajo del planificado.' })}
            {texto('semaforo', 'ambar_puntos', 'Ámbar: puntos de retraso', { requerido: true, tipo: 'number', min: 1, maximo: 49,
              ayuda: 'Ámbar desde estos puntos de diferencia. Debe ser menor que el rojo.' })}
            {texto('semaforo', 'ambar_dias', 'Ámbar: días antes del vencimiento', { requerido: true, tipo: 'number', min: 1, maximo: 30,
              ayuda: `Ámbar si un ${e('termino.entregable').toLowerCase()} obligatorio sin entregar vence en estos días o menos.` })}
            <Aviso className="sm:col-span-3">
              También es rojo si hay un {e('termino.entregable').toLowerCase()} obligatorio vencido. El semáforo se recalcula con cada cambio,
              cada madrugada y al guardar estos valores. Solo aplica a proyectos en ejecución.
            </Aviso>
          </div>
        )}
      </Tarjeta>
    </>
  )
}
