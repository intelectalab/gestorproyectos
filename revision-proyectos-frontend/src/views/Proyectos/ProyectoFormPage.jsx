import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import toast from 'react-hot-toast'
import { ArrowLeft, ArrowRight, Building2, CalendarRange, Check, FolderKanban, Info, Plus, Save, TriangleAlert } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import Campo, { Casilla, claseControl } from '@/components/common/Campo'
import { Aviso, Cargando, ErrorCarga, Tarjeta } from '@/components/common/Estados'
import PageHeader from '@/components/common/PageHeader'
import SelectBuscable from '@/components/common/SelectBuscable'
import ModalEntidad from '@/components/entidades/ModalEntidad'
import { repartirFechas } from '@/components/proyectos/Comunes'
import EquipoEditor, { EQUIPO_VACIO } from '@/components/proyectos/EquipoEditor'
import { useAuth } from '@/context/AuthContext'
import { useSistema } from '@/context/SistemaContext'
import { erroresDeCampos, mensajeError, notificarError } from '@/utils/errores'

const PASOS = ['Entidad y contacto', 'Datos del proyecto', 'Fases y cronograma', 'Equipo', 'Publicación']

/** A que paso pertenece cada campo (para llevar al usuario al primer error). */
function pasoDe(campo) {
  if (/^(entidad_id|contacto_principal_id)/.test(campo)) return 0
  if (/^fases/.test(campo)) return 2
  if (/^equipo/.test(campo)) return 3
  if (/^(publicado|visibilidad_publica|documentos)/.test(campo)) return 4
  return 1
}

const VACIO = {
  entidad_id: '', contacto_principal_id: '', tipo_proyecto_id: '', titulo: '', categoria_id: '', area_id: '', linea_investigacion: '', rubrica_id: '',
  involucra_personas: false, trl_inicial: '', trl_meta: '', trl_actual: '',
  fecha_inicio: '', fecha_fin: '', resumen: '', descripcion: '', objetivo_general: '', objetivos_especificos: '',
  publicado: false, visibilidad_publica: ['codigo_titulo', 'resumen', 'categoria', 'fase_avance', 'fechas'],
}

/** Asistente para crear o editar un proyecto. */
export default function ProyectoFormPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { e, modulo } = useSistema()
  const { puede } = useAuth()
  const [opciones, setOpciones] = useState(null)
  const [proyecto, setProyecto] = useState(null)
  const [datos, setDatos] = useState(VACIO)
  const [fases, setFases] = useState([])
  const [equipo, setEquipo] = useState(EQUIPO_VACIO)
  const [paso, setPaso] = useState(0)
  const [errores, setErrores] = useState({})
  const [guardando, setGuardando] = useState(null)
  const [modalEntidad, setModalEntidad] = useState(false)
  const cerrarModalEntidad = useCallback(() => setModalEntidad(false), [])
  const editando = !!id

  const cargarOpciones = useCallback(() => api.get('proyectos/opciones').then(({ data }) => {
    setOpciones(data)
    return data
  }), [])

  const [errorCarga, setErrorCarga] = useState(null)
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    setErrorCarga(null)
    Promise.all([cargarOpciones(), editando ? api.get(`proyectos/${id}`) : null])
      .then(([op, respuesta]) => {
        if (respuesta) {
          const p = respuesta.data
          setProyecto(p)
          setDatos(Object.fromEntries(Object.keys(VACIO).map((k) => [k, p[k] ?? VACIO[k]])))
          setFases(p.fases.map((f) => ({ orden: f.orden, nombre: f.nombre, peso: f.peso, fecha_inicio: f.fecha_inicio || '', fecha_fin: f.fecha_fin || '' })))
          setEquipo({
            jefe_principal_id: p.equipo.jefe_principal_id || '',
            co_jefe_id: p.equipo.co_jefe_id || '',
            consultores: p.equipo.consultores,
          })
        } else {
          // Por defecto, el primer tipo activo con su plantilla de fases.
          const tipo = op.tipos_proyecto[0]
          setFases((tipo?.fases || []).map((f) => ({ orden: f.orden, nombre: f.nombre, peso: f.peso, fecha_inicio: '', fecha_fin: '' })))
          setDatos((d) => ({ ...d, tipo_proyecto_id: tipo?.id || '', rubrica_id: op.rubricas.find((r) => r.es_predeterminada)?.id || '' }))
        }
      })
      .catch((err) => setErrorCarga(mensajeError(err, 'No se pudo cargar el formulario.')))
  }, [id, editando, cargarOpciones, intento])

  const poner = (campo, valor) => {
    setDatos((d) => ({ ...d, [campo]: valor }))
    setErrores((x) => ({ ...x, [campo]: undefined }))
  }

  const entidad = useMemo(() => opciones?.entidades.find((en) => String(en.id) === String(datos.entidad_id)), [opciones, datos.entidad_id])
  const tipoElegido = useMemo(() => opciones?.tipos_proyecto.find((t) => String(t.id) === String(datos.tipo_proyecto_id)), [opciones, datos.tipo_proyecto_id])

  // Cambiar el tipo (solo al crear) cambia las fases: se toman de su plantilla.
  const elegirTipo = (valor) => {
    const tipo = opciones.tipos_proyecto.find((t) => String(t.id) === String(valor))
    setDatos((d) => ({ ...d, tipo_proyecto_id: valor }))
    setFases((tipo?.fases || []).map((f) => ({ orden: f.orden, nombre: f.nombre, peso: f.peso, fecha_inicio: '', fecha_fin: '' })))
    setErrores((x) => ({ ...x, tipo_proyecto_id: undefined, fases: undefined }))
  }
  const conEtica = modulo('etica') && datos.involucra_personas
  const esBorrador = !editando || proyecto?.estado === 'borrador'
  // F8: con la exigencia activa, un proyecto nuevo se crea como borrador (aun no tiene documentos).
  const exigeDocumentos = !!opciones?.exigir_documentos
  const faltanDocumentos = (proyecto?.documentos_obligatorios?.lista || []).filter((d) => !d.documento_id)

  const elegirEntidad = (valor) => {
    const elegida = opciones.entidades.find((en) => String(en.id) === String(valor))
    setDatos((d) => ({ ...d, entidad_id: valor, contacto_principal_id: elegida?.contactos.find((c) => c.es_principal)?.id || '' }))
    setErrores((x) => ({ ...x, entidad_id: undefined }))
  }

  const repartir = () => {
    const resultado = repartirFechas(datos.fecha_inicio, datos.fecha_fin, fases)
    if (!resultado) {
      toast.error('Primero indique las fechas de inicio y fin del proyecto (en el paso 2).')
      return
    }
    setFases((fs) => fs.map((f) => ({ ...f, ...resultado.find((r) => r.orden === f.orden) })))
    setErrores((x) => ({ ...x, fases: undefined }))
  }

  const guardar = async (accion) => {
    setGuardando(accion)
    setErrores({})
    const vacioANull = (v) => (v === '' ? null : v)
    const cuerpo = {
      ...Object.fromEntries(Object.entries(datos).map(([k, v]) => [k, vacioANull(v)])),
      accion,
      fases: fases.map((f) => ({ orden: f.orden, fecha_inicio: vacioANull(f.fecha_inicio), fecha_fin: vacioANull(f.fecha_fin) })),
      equipo: {
        jefe_principal_id: vacioANull(equipo.jefe_principal_id),
        co_jefe_id: vacioANull(equipo.co_jefe_id),
        consultores: equipo.consultores.filter((c) => c.user_id).map((c) => ({ user_id: c.user_id, principal: !!c.principal })),
      },
    }
    try {
      const { data } = editando ? await api.put(`proyectos/${id}`, cuerpo) : await api.post('proyectos', cuerpo)
      toast.success(data.message)
      navigate(`/proyectos/${data.proyecto.id}`)
    } catch (error) {
      const campos = erroresDeCampos(error)
      setErrores(campos)
      const primero = Object.keys(campos)[0]
      if (primero) setPaso(pasoDe(primero))
      notificarError(error, 'No se pudo guardar el proyecto.')
    } finally {
      setGuardando(null)
    }
  }

  if (errorCarga) return <ErrorCarga mensaje={errorCarga} onReintentar={() => setIntento((n) => n + 1)} />
  if (!opciones || (editando && !proyecto)) return <Cargando />

  const opcionesDe = (lista) => (lista || []).map((x) => ({ valor: x.id, etiqueta: x.nombre }))
  const erroresEnPaso = (i) => Object.keys(errores).some((k) => errores[k] && pasoDe(k) === i)
  const texto = (campo, etiqueta, opc = {}) => (
    <Campo etiqueta={etiqueta} htmlFor={`pf-${campo}`} requerido={opc.requerido} error={errores[campo]} ayuda={opc.ayuda} className={opc.className}>
      {opc.multilinea ? (
        <textarea id={`pf-${campo}`} value={datos[campo] ?? ''} onChange={(ev) => poner(campo, ev.target.value)} maxLength={opc.max} rows={opc.filas || 3}
          className={`${claseControl(errores[campo])} h-auto py-2`} />
      ) : (
        <input id={`pf-${campo}`} type={opc.tipo || 'text'} value={datos[campo] ?? ''} onChange={(ev) => poner(campo, ev.target.value)} maxLength={opc.max}
          className={claseControl(errores[campo])} />
      )}
    </Campo>
  )

  return (
    <>
      <PageHeader
        icono={FolderKanban}
        titulo={editando ? `Editar ${proyecto.codigo}` : `Nuevo ${e('termino.proyecto').toLowerCase()}`}
        descripcion={esBorrador ? 'Puede guardarlo como borrador y completarlo después. Los campos con * se piden al activarlo.' : 'Los campos con * son obligatorios.'}
        acciones={
          <>
            <Boton variante="fantasma" icono={ArrowLeft} onClick={() => navigate(editando ? `/proyectos/${id}` : '/proyectos')}>Volver</Boton>
            {esBorrador && <Boton variante="secundario" icono={Save} cargando={guardando === 'borrador'} disabled={!!guardando} onClick={() => guardar('borrador')}>Guardar borrador</Boton>}
          </>
        }
      />

      <div className="mb-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-slate-200 dark:border-slate-800" role="tablist">
        {PASOS.map((nombre, i) => (
          <button key={nombre} type="button" role="tab" aria-selected={paso === i} onClick={() => setPaso(i)}
            className={`-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-xs font-medium
              ${paso === i ? 'border-primario text-primario' : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-200'}`}>
            <span className={`flex size-5 items-center justify-center rounded-full text-[11px] ${paso === i ? 'bg-primario text-white dark:text-slate-950' : 'bg-slate-100 dark:bg-slate-800'}`}>{i + 1}</span>
            {nombre}
            {erroresEnPaso(i) && <TriangleAlert className="size-3.5 text-red-500" aria-label="Tiene errores" />}
          </button>
        ))}
      </div>

      <Tarjeta className="p-4 sm:p-5">
        {paso === 0 && (
          <div className="grid gap-3 md:grid-cols-2">
            <Campo etiqueta={e('termino.entidad')} requerido error={errores.entidad_id} className="md:col-span-2"
              ayuda="Solo aparecen las entidades activas.">
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="min-w-0 flex-1">
                  <SelectBuscable
                    opciones={opciones.entidades.map((en) => ({ valor: en.id, etiqueta: en.nombre, detalle: `RUC ${en.ruc}` }))}
                    valor={datos.entidad_id} onChange={elegirEntidad} placeholder="Busque por razón social o RUC" error={!!errores.entidad_id}
                  />
                </div>
                {puede('entidades', 'crear') && (
                  <Boton variante="secundario" icono={Plus} onClick={() => setModalEntidad(true)}>Nueva {e('termino.entidad').toLowerCase()}</Boton>
                )}
              </div>
            </Campo>
            {entidad && (
              <Campo etiqueta="Contacto principal para este proyecto" error={errores.contacto_principal_id} className="md:col-span-2">
                {entidad.contactos.length ? (
                  <SelectBuscable
                    opciones={entidad.contactos.map((c) => ({ valor: c.id, etiqueta: c.nombre, detalle: c.cargo }))}
                    valor={datos.contacto_principal_id} onChange={(v) => poner('contacto_principal_id', v)} permitirVacio
                  />
                ) : (
                  <Aviso icono={Building2}>Esta entidad no tiene contactos registrados. Puede agregarlos desde Entidades y contactos.</Aviso>
                )}
              </Campo>
            )}
          </div>
        )}

        {paso === 1 && (
          <div className="grid gap-3 md:grid-cols-4">
            <Campo etiqueta={e('termino.tipo_proyecto')} requerido error={errores.tipo_proyecto_id} className="md:col-span-2"
              ayuda={editando ? 'El tipo se elige al crear el proyecto y no cambia.' : tipoElegido?.descripcion || 'Define las fases y entregables del proyecto.'}>
              {editando ? (
                <input value={proyecto.tipo_proyecto || ''} disabled className={claseControl()} />
              ) : (
                <SelectBuscable opciones={opcionesDe(opciones.tipos_proyecto)} valor={datos.tipo_proyecto_id} onChange={elegirTipo} error={!!errores.tipo_proyecto_id} />
              )}
            </Campo>
            {texto('linea_investigacion', e('campo.linea_investigacion'), { max: 200, className: 'md:col-span-2' })}
            {editando && (
              <Campo etiqueta={e('campo.codigo')}>
                <input value={proyecto.codigo} disabled className={`${claseControl()} font-mono`} />
              </Campo>
            )}
            {texto('titulo', e('campo.titulo'), { requerido: true, max: 300, className: editando ? 'md:col-span-3' : 'md:col-span-4' })}
            <Campo etiqueta={e('campo.categoria')} requerido error={errores.categoria_id}>
              <SelectBuscable opciones={opcionesDe(opciones.categorias)} valor={datos.categoria_id} onChange={(v) => poner('categoria_id', v)} permitirVacio error={!!errores.categoria_id} />
            </Campo>
            <Campo etiqueta={e('campo.area')} error={errores.area_id} ayuda="Sirve para sugerir jefes del área.">
              <SelectBuscable opciones={opcionesDe(opciones.areas)} valor={datos.area_id} onChange={(v) => poner('area_id', v)} permitirVacio />
            </Campo>
            {texto('fecha_inicio', e('campo.fecha_inicio'), { requerido: true, tipo: 'date' })}
            {texto('fecha_fin', e('campo.fecha_fin'), { requerido: true, tipo: 'date' })}
            <Campo etiqueta={e('termino.rubrica')} requerido error={errores.rubrica_id} className="md:col-span-2">
              <SelectBuscable opciones={opcionesDe(opciones.rubricas)} valor={datos.rubrica_id} onChange={(v) => poner('rubrica_id', v)} error={!!errores.rubrica_id} />
            </Campo>
            {texto('resumen', `${e('campo.resumen')} (se muestra en el portal público)`, { requerido: true, max: 400, multilinea: true, className: 'md:col-span-4',
              ayuda: `${(datos.resumen || '').length} de 400 caracteres` })}
            {texto('descripcion', 'Descripción detallada', { max: 20000, multilinea: true, filas: 5, className: 'md:col-span-4', ayuda: 'Antecedentes, problema y metodología.' })}
            {texto('objetivo_general', e('campo.objetivo_general'), { requerido: true, max: 2000, multilinea: true, className: 'md:col-span-2' })}
            {texto('objetivos_especificos', e('campo.objetivos_especificos'), { max: 5000, multilinea: true, className: 'md:col-span-2' })}
            {modulo('etica') && (
              <div className="md:col-span-4">
                <Casilla id="pf-etica" etiqueta="El proyecto involucra personas"
                  descripcion="Se agregan los entregables de ética de la plantilla (por ejemplo, la aprobación del comité de ética)."
                  checked={datos.involucra_personas} onChange={(v) => poner('involucra_personas', v)} />
              </div>
            )}
            {modulo('trl') && (
              <>
                {texto('trl_inicial', 'TRL inicial', { tipo: 'number', ayuda: 'Nivel de madurez tecnológica, de 1 a 9.' })}
                {texto('trl_meta', 'TRL meta', { tipo: 'number' })}
                {texto('trl_actual', 'TRL actual', { tipo: 'number' })}
              </>
            )}
          </div>
        )}

        {paso === 2 && (
          <div className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-slate-500">
                Las fases y sus pesos vienen de la plantilla de "{editando ? proyecto.tipo_proyecto : tipoElegido?.nombre}". {editando ? '' : 'Indique las fechas de este proyecto.'}
              </p>
              <Boton variante="secundario" tamano="sm" icono={CalendarRange} onClick={repartir}>Repartir fechas según pesos</Boton>
            </div>
            {errores.fases && <Aviso tono="peligro" icono={TriangleAlert}>{errores.fases}</Aviso>}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-800/40">
                  <tr>
                    <th className="px-3 py-2 font-medium">{e('termino.fase')}</th>
                    <th className="px-3 py-2 text-right font-medium">Peso</th>
                    <th className="px-3 py-2 font-medium">Inicio</th>
                    <th className="px-3 py-2 font-medium">Fin</th>
                    <th className="px-3 py-2 font-medium">{e('termino.entregable', 'plural')} obligatorios</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {fases.map((f, i) => {
                    const base = tipoElegido?.fases.find((x) => x.orden === f.orden)
                    const ponerFecha = (campo, valor) => setFases((fs) => fs.map((x, j) => (j === i ? { ...x, [campo]: valor } : x)))
                    return (
                      <tr key={f.orden}>
                        <td className="px-3 py-2 font-medium text-slate-700 dark:text-slate-200">{f.orden}. {f.nombre}</td>
                        <td className="px-3 py-2 text-right text-slate-500">{Number(f.peso)} %</td>
                        <td className="px-3 py-2"><input type="date" value={f.fecha_inicio} onChange={(ev) => ponerFecha('fecha_inicio', ev.target.value)}
                          aria-label={`Inicio de ${f.nombre}`} className={claseControl(errores[`fases.${i}.fecha_inicio`])} /></td>
                        <td className="px-3 py-2"><input type="date" value={f.fecha_fin} onChange={(ev) => ponerFecha('fecha_fin', ev.target.value)}
                          aria-label={`Fin de ${f.nombre}`} className={claseControl(errores[`fases.${i}.fecha_fin`])} /></td>
                        <td className="px-3 py-2 text-slate-500">
                          {(base?.entregables || []).filter((x) => x.obligatorio && (!x.solo_si_etica || conEtica)).map((x) => x.nombre).join(', ') || '—'}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {paso === 3 && (
          <EquipoEditor equipo={equipo} onChange={(v) => { setEquipo(v); setErrores((x) => ({ ...x, 'equipo.jefe_principal_id': undefined, 'equipo.consultores': undefined })) }}
            jefes={opciones.jefes} consultores={opciones.consultores} areaId={datos.area_id} errores={errores} />
        )}

        {paso === 4 && (
          <div className="space-y-3">
            <Casilla id="pf-publicado" etiqueta="Publicar este proyecto en el portal público" checked={datos.publicado} onChange={(v) => poner('publicado', v)} />
            <div className="grid gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-2 dark:border-slate-700">
              <p className="text-xs font-semibold text-slate-600 sm:col-span-2 dark:text-slate-300">Campos visibles</p>
              {opciones.campos_publicos.map((c) => (
                <Casilla key={c.valor} id={`pf-vis-${c.valor}`} etiqueta={c.nombre} disabled={!datos.publicado}
                  checked={datos.visibilidad_publica.includes(c.valor)}
                  onChange={(v) => poner('visibilidad_publica', v ? [...datos.visibilidad_publica, c.valor] : datos.visibilidad_publica.filter((x) => x !== c.valor))} />
              ))}
            </div>
            <Aviso icono={Info}>Nunca se publican documentos de identidad, correos, teléfonos ni documentos internos.</Aviso>
            {!editando && !exigeDocumentos && <Aviso icono={Info}>Los documentos del proyecto se suben en su pestaña Documentos, después de crearlo.</Aviso>}
            {!editando && exigeDocumentos && (
              <Aviso tono="aviso" icono={Info} titulo="Se creará como borrador">
                Para pasar a "En ejecución" se necesitan los documentos obligatorios (acuerdo de confidencialidad y acta de propiedad intelectual
                {modulo('etica') ? '; y la constancia del comité de ética si involucra personas' : ''}). Súbalos en la pestaña Documentos y luego active el proyecto.
              </Aviso>
            )}
            {editando && esBorrador && exigeDocumentos && faltanDocumentos.length > 0 && (
              <Aviso tono="aviso" icono={Info} titulo="Faltan documentos obligatorios">
                Antes de activarlo, suba en la pestaña Documentos: {faltanDocumentos.map((d) => d.nombre).join(', ')}.
              </Aviso>
            )}
          </div>
        )}

        <div className="mt-5 flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
          <Boton variante="secundario" icono={ArrowLeft} disabled={paso === 0} onClick={() => setPaso((p) => p - 1)}>Anterior</Boton>
          {paso < PASOS.length - 1 ? (
            <Boton icono={ArrowRight} onClick={() => setPaso((p) => p + 1)}>Siguiente</Boton>
          ) : esBorrador ? (
            <Boton icono={Check} cargando={guardando === 'activar' || guardando === 'borrador'} disabled={!!guardando}
              onClick={() => guardar(!editando && exigeDocumentos ? 'borrador' : 'activar')}>
              {editando ? 'Activar proyecto' : exigeDocumentos ? 'Crear como borrador' : 'Crear proyecto'}
            </Boton>
          ) : (
            <Boton icono={Save} cargando={guardando === 'guardar'} disabled={!!guardando} onClick={() => guardar('guardar')}>Guardar cambios</Boton>
          )}
        </div>
      </Tarjeta>

      <ModalEntidad
        abierto={modalEntidad}
        entidadId={null}
        onCerrar={cerrarModalEntidad}
        onGuardado={async (nueva) => {
          setModalEntidad(false)
          await cargarOpciones()
          elegirEntidadTrasCrear(nueva)
        }}
      />
    </>
  )

  function elegirEntidadTrasCrear(nueva) {
    setDatos((d) => ({ ...d, entidad_id: nueva.id, contacto_principal_id: nueva.contactos?.find((c) => c.es_principal)?.id || '' }))
  }
}
