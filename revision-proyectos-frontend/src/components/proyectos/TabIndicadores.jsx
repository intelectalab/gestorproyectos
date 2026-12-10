import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { ArchiveRestore, ChevronDown, Download, Pencil, Plus, Target, Trash2, TrendingUp } from 'lucide-react'
import api from '@/api/axios'
import Boton, { BotonIcono } from '@/components/common/Boton'
import Campo, { claseControl } from '@/components/common/Campo'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { Aviso, Cargando, EstadoVacio, Tarjeta } from '@/components/common/Estados'
import Insignia from '@/components/common/Insignia'
import Modal from '@/components/common/Modal'
import { BarraAvance } from '@/components/proyectos/Comunes'
import { useSistema } from '@/context/SistemaContext'
import { descargarArchivo, leerErrorBlob, tamanoLegible } from '@/utils/archivos'
import { datosPapelera, erroresDeCampos, notificarError } from '@/utils/errores'
import { ahoraLima, formatearFecha, formatearFechaHora } from '@/utils/fechas'

const numero = (v) => (v === null || v === undefined ? '—' : Number(v).toLocaleString('es-PE', { maximumFractionDigits: 2 }))
const ACEPTA = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.jpg,.jpeg,.png,.csv,.txt'

/** Pestana "Indicadores" del proyecto. */
export default function TabIndicadores({ proyectoId }) {
  const { e } = useSistema()
  const [datos, setDatos] = useState(null)
  const [modal, setModal] = useState(null)
  const [abiertos, setAbiertos] = useState({})
  const [procesando, setProcesando] = useState(false)

  const cargar = useCallback(async () => {
    try {
      const { data } = await api.get(`proyectos/${proyectoId}/indicadores`)
      setDatos(data)
    } catch (error) {
      notificarError(error)
      setDatos(false)
    }
  }, [proyectoId])

  useEffect(() => {
    cargar()
  }, [cargar])

  const alGuardar = () => {
    setModal(null)
    cargar()
  }

  const eliminar = async () => {
    setProcesando(true)
    try {
      const url = modal.tipo === 'eliminar' ? `indicadores/${modal.indicador.id}` : `mediciones/${modal.medicion.id}`
      const { data } = await api.delete(url)
      toast.success(data.message)
      alGuardar()
    } catch (error) {
      notificarError(error)
    } finally {
      setProcesando(false)
    }
  }

  const descargar = async (medicion, archivo) => {
    try {
      await descargarArchivo(`mediciones/${medicion.id}/evidencias/${archivo.id}`, archivo.nombre)
    } catch (error) {
      notificarError(await leerErrorBlob(error), 'No se pudo descargar la evidencia.')
    }
  }

  if (datos === null) return <Cargando />
  if (datos === false) return <EstadoVacio titulo="No se pudieron cargar los indicadores" />
  const { permisos } = datos

  return (
    <Tarjeta>
      <div className="flex flex-col gap-2 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
        <div>
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{e('termino.indicador', 'plural')} del proyecto</h2>
          <p className="text-xs text-slate-500">Cumplimiento = avance desde la línea base hacia la meta, con el último valor medido.</p>
        </div>
        {permisos.gestionar && <Boton tamano="sm" icono={Plus} onClick={() => setModal({ tipo: 'indicador' })}>Agregar {e('termino.indicador').toLowerCase()}</Boton>}
      </div>

      {datos.indicadores.length === 0 ? (
        <EstadoVacio icono={Target} titulo={`Sin ${e('termino.indicador', 'plural').toLowerCase()}`}
          descripcion={permisos.gestionar ? 'Defina los indicadores de resultado con su línea base y meta.' : 'Aún no se definieron indicadores.'} />
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {datos.indicadores.map((i) => (
            <li key={i.id} className="px-4 py-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {i.nombre} {i.fase && <Insignia tono="neutro">{e('termino.informe_hito')} de {i.fase}</Insignia>}
                  </p>
                  <p className="text-xs text-slate-500">
                    Línea base {numero(i.linea_base)} {i.unidad} · Meta {numero(i.meta)} {i.unidad}{i.fecha_meta && ` al ${formatearFecha(i.fecha_meta)}`}
                    {i.medio_verificacion && ` · Verificación: ${i.medio_verificacion}`}
                  </p>
                  <div className="mt-1.5 max-w-md"><BarraAvance valor={i.cumplimiento ?? 0} /></div>
                </div>
                <div className="flex items-start gap-3 sm:text-right">
                  <div>
                    <p className="text-lg font-semibold tabular-nums text-slate-800 dark:text-slate-100">{numero(i.valor_actual)}</p>
                    <p className="text-xs text-slate-500">{i.valor_actual === null ? 'Sin mediciones' : `${i.unidad} al ${formatearFecha(i.fecha_actual)}`}</p>
                  </div>
                  <div className="flex gap-0.5">
                    {permisos.medir && <BotonIcono icono={TrendingUp} titulo="Registrar valor" onClick={() => setModal({ tipo: 'medir', indicador: i })} />}
                    {permisos.gestionar && <BotonIcono icono={Pencil} titulo="Editar" onClick={() => setModal({ tipo: 'indicador', indicador: i })} />}
                    {permisos.gestionar && <BotonIcono icono={Trash2} titulo="Enviar a la Papelera" tono="peligro" onClick={() => setModal({ tipo: 'eliminar', indicador: i })} />}
                  </div>
                </div>
              </div>
              {i.mediciones.length > 0 && (
                <div className="mt-2">
                  <button type="button" onClick={() => setAbiertos((a) => ({ ...a, [i.id]: !a[i.id] }))} aria-expanded={!!abiertos[i.id]}
                    className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-primario">
                    {i.mediciones.length} {i.mediciones.length === 1 ? 'medición' : 'mediciones'}
                    <ChevronDown className={`size-3.5 transition-transform ${abiertos[i.id] ? 'rotate-180' : ''}`} />
                  </button>
                  {abiertos[i.id] && (
                    <ul className="mt-1.5 divide-y divide-slate-100 rounded-lg border border-slate-100 dark:divide-slate-800 dark:border-slate-800">
                      {i.mediciones.map((m) => (
                        <li key={m.id} className="flex flex-col gap-1 px-3 py-2 text-xs sm:flex-row sm:items-center sm:gap-3">
                          <span className="w-24 shrink-0 text-slate-500">{formatearFecha(m.fecha)}</span>
                          <span className="w-28 shrink-0 font-semibold tabular-nums text-slate-800 dark:text-slate-100">{numero(m.valor)} {i.unidad}</span>
                          <span className="min-w-0 flex-1 text-slate-600 dark:text-slate-300">
                            {m.comentario}
                            <span className="block text-slate-400">{m.autor} · {formatearFechaHora(m.registrado_at)}</span>
                            {m.evidencias.map((a) => (
                              <button key={a.id} type="button" onClick={() => descargar(m, a)} className="mr-2 inline-flex items-center gap-1 text-primario hover:underline">
                                <Download className="size-3" />{a.nombre} <span className="text-slate-400">({tamanoLegible(a.tamano)})</span>
                              </button>
                            ))}
                          </span>
                          {m.puede_eliminar && <BotonIcono icono={Trash2} titulo="Enviar medición a la Papelera" tono="peligro" onClick={() => setModal({ tipo: 'eliminar_medicion', medicion: m })} />}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <ModalIndicador abierto={modal?.tipo === 'indicador'} proyectoId={proyectoId} indicador={modal?.indicador} fases={datos.fases || []} onCerrar={() => setModal(null)} onGuardado={alGuardar} />
      <ModalMedicion abierto={modal?.tipo === 'medir'} indicador={modal?.indicador} onCerrar={() => setModal(null)} onGuardado={alGuardar} />
      <ConfirmDialog abierto={modal?.tipo === 'eliminar' || modal?.tipo === 'eliminar_medicion'} tono="peligro" textoConfirmar="Enviar a la Papelera" cargando={procesando}
        titulo={modal?.tipo === 'eliminar' ? 'Enviar indicador a la Papelera' : 'Enviar medición a la Papelera'}
        mensaje={modal?.tipo === 'eliminar' ? `"${modal.indicador.nombre}" y sus mediciones dejarán de verse. Un administrador puede restaurarlo.` : 'La medición dejará de contar para el indicador. Un administrador puede restaurarla.'}
        onConfirmar={eliminar} onCancelar={() => setModal(null)} />
    </Tarjeta>
  )
}

function ModalIndicador({ abierto, proyectoId, indicador, fases, onCerrar, onGuardado }) {
  const { e } = useSistema()
  const [form, setForm] = useState({})
  const [errores, setErrores] = useState({})
  const [papelera, setPapelera] = useState(null)
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (!abierto) return
    setErrores({})
    setPapelera(null)
    setForm(indicador
      ? { nombre: indicador.nombre, unidad: indicador.unidad, linea_base: indicador.linea_base, meta: indicador.meta, fecha_meta: indicador.fecha_meta || '', medio_verificacion: indicador.medio_verificacion || '', proyecto_fase_id: indicador.proyecto_fase_id || '' }
      : { nombre: '', unidad: '', linea_base: 0, meta: '', fecha_meta: '', medio_verificacion: '', proyecto_fase_id: '' })
  }, [abierto, indicador])

  const poner = (campo, valor) => {
    setForm((f) => ({ ...f, [campo]: valor }))
    setErrores((x) => ({ ...x, [campo]: undefined }))
  }

  const guardar = async () => {
    setGuardando(true)
    setPapelera(null)
    try {
      const cuerpo = { ...form, fecha_meta: form.fecha_meta || null, medio_verificacion: form.medio_verificacion || null, proyecto_fase_id: form.proyecto_fase_id || null }
      const { data } = indicador ? await api.put(`indicadores/${indicador.id}`, cuerpo) : await api.post(`proyectos/${proyectoId}/indicadores`, cuerpo)
      toast.success(data.message)
      onGuardado()
    } catch (error) {
      setErrores(erroresDeCampos(error))
      if (datosPapelera(error)) setPapelera(error.response.data.message)
      notificarError(error, 'No se pudo guardar el indicador.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} bloquearCierre={guardando} icono={Target}
      titulo={indicador ? `Editar ${e('termino.indicador').toLowerCase()}` : `Nuevo ${e('termino.indicador').toLowerCase()}`}
      pie={<><Boton variante="secundario" onClick={onCerrar} disabled={guardando}>Cancelar</Boton><Boton cargando={guardando} onClick={guardar}>Guardar</Boton></>}>
      <div className="space-y-3">
        {papelera && <Aviso tono="aviso" icono={ArchiveRestore}>{papelera}</Aviso>}
        <Campo etiqueta="Nombre" requerido error={errores.nombre}>
          <input value={form.nombre ?? ''} onChange={(ev) => poner('nombre', ev.target.value)} maxLength={200} placeholder="Productores capacitados" className={claseControl(errores.nombre)} />
        </Campo>
        <div className="grid gap-3 sm:grid-cols-3">
          <Campo etiqueta="Unidad" requerido error={errores.unidad}>
            <input value={form.unidad ?? ''} onChange={(ev) => poner('unidad', ev.target.value)} maxLength={40} placeholder="%, personas, m3/ha" className={claseControl(errores.unidad)} />
          </Campo>
          <Campo etiqueta="Línea base" requerido error={errores.linea_base}>
            <input type="number" step="any" value={form.linea_base ?? ''} onChange={(ev) => poner('linea_base', ev.target.value)} className={claseControl(errores.linea_base)} />
          </Campo>
          <Campo etiqueta="Meta" requerido error={errores.meta} ayuda="Puede ser menor que la línea base si se busca reducir.">
            <input type="number" step="any" value={form.meta ?? ''} onChange={(ev) => poner('meta', ev.target.value)} className={claseControl(errores.meta)} />
          </Campo>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo etiqueta="Fecha de la meta" error={errores.fecha_meta}>
            <input type="date" value={form.fecha_meta ?? ''} onChange={(ev) => poner('fecha_meta', ev.target.value)} className={claseControl(errores.fecha_meta)} />
          </Campo>
          <Campo etiqueta="Medio de verificación" error={errores.medio_verificacion}>
            <input value={form.medio_verificacion ?? ''} onChange={(ev) => poner('medio_verificacion', ev.target.value)} maxLength={200} placeholder="Lista de asistencia" className={claseControl(errores.medio_verificacion)} />
          </Campo>
        </div>
        <Campo etiqueta={`Lo mide el ${e('termino.informe_hito').toLowerCase()} de la fase`} error={errores.proyecto_fase_id}
          ayuda="Su cumplimiento cuenta para aprobar esa fase. Déjelo vacío si es un indicador general del proyecto.">
          <select value={form.proyecto_fase_id} onChange={(ev) => poner('proyecto_fase_id', ev.target.value)} className={claseControl(errores.proyecto_fase_id)}>
            <option value="">Ninguna (indicador general)</option>
            {fases.map((f) => <option key={f.id} value={f.id}>{f.nombre}</option>)}
          </select>
        </Campo>
      </div>
    </Modal>
  )
}

function ModalMedicion({ abierto, indicador, onCerrar, onGuardado }) {
  const [form, setForm] = useState({ fecha: '', valor: '', comentario: '' })
  const [archivos, setArchivos] = useState([])
  const [errores, setErrores] = useState({})
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (!abierto) return
    setForm({ fecha: ahoraLima().slice(0, 10), valor: '', comentario: '' })
    setArchivos([])
    setErrores({})
  }, [abierto])

  const guardar = async () => {
    const formulario = new FormData()
    Object.entries(form).forEach(([k, v]) => formulario.append(k, v))
    archivos.forEach((a) => formulario.append('evidencias[]', a))
    setGuardando(true)
    try {
      const { data } = await api.post(`indicadores/${indicador.id}/mediciones`, formulario)
      toast.success(data.message)
      onGuardado()
    } catch (error) {
      setErrores(erroresDeCampos(error))
      notificarError(error, 'No se pudo registrar la medición.')
    } finally {
      setGuardando(false)
    }
  }

  if (!indicador) return null
  const errorEvidencia = Object.entries(errores).find(([k]) => k.startsWith('evidencias'))?.[1]
  return (
    <Modal abierto={abierto} onCerrar={onCerrar} bloquearCierre={guardando} icono={TrendingUp} titulo="Registrar valor" descripcion={indicador.nombre}
      pie={<><Boton variante="secundario" onClick={onCerrar} disabled={guardando}>Cancelar</Boton><Boton cargando={guardando} onClick={guardar}>Registrar</Boton></>}>
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo etiqueta="Fecha" requerido error={errores.fecha}>
            <input type="date" value={form.fecha} max={ahoraLima().slice(0, 10)} onChange={(ev) => setForm((f) => ({ ...f, fecha: ev.target.value }))} className={claseControl(errores.fecha)} />
          </Campo>
          <Campo etiqueta={`Valor (${indicador.unidad})`} requerido error={errores.valor} ayuda={`Línea base ${numero(indicador.linea_base)} · Meta ${numero(indicador.meta)}`}>
            <input type="number" step="any" value={form.valor} onChange={(ev) => setForm((f) => ({ ...f, valor: ev.target.value }))} className={claseControl(errores.valor)} />
          </Campo>
        </div>
        <Campo etiqueta="Comentario" error={errores.comentario}>
          <textarea value={form.comentario} onChange={(ev) => setForm((f) => ({ ...f, comentario: ev.target.value }))} rows={2} maxLength={500} className={`${claseControl(errores.comentario)} h-auto py-2`} />
        </Campo>
        <Campo etiqueta="Evidencia" error={errorEvidencia} ayuda={indicador.medio_verificacion ? `Medio de verificación: ${indicador.medio_verificacion}. Hasta 5 archivos de 25 MB.` : 'Hasta 5 archivos de 25 MB.'}>
          <input type="file" multiple accept={ACEPTA} onChange={(ev) => setArchivos(Array.from(ev.target.files || []).slice(0, 5))}
            className="block w-full text-xs file:mr-3 file:rounded-md file:border-0 file:bg-primario-suave file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-primario" />
        </Campo>
      </div>
    </Modal>
  )
}
