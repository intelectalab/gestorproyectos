import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { CalendarRange, CheckCheck, FileDown, ImagePlus, NotebookPen, Pencil, Plus, Save, Trash2, X } from 'lucide-react'
import api from '@/api/axios'
import Boton, { BotonIcono } from '@/components/common/Boton'
import Campo, { Casilla, claseControl } from '@/components/common/Campo'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { Aviso, Cargando } from '@/components/common/Estados'
import ImagenProtegida from '@/components/common/ImagenProtegida'
import Insignia from '@/components/common/Insignia'
import Modal from '@/components/common/Modal'
import SelectBuscable from '@/components/common/SelectBuscable'
import ContenidoHtml from '@/components/editor/ContenidoHtml'
import EditorTexto from '@/components/editor/EditorTexto'
import { useSistema } from '@/context/SistemaContext'
import { descargarArchivo, leerErrorBlob } from '@/utils/archivos'
import { erroresDeCampos, notificarError } from '@/utils/errores'
import { ahoraLima, formatearFecha } from '@/utils/fechas'

// Mismos estados que ProyectoFase::ACTIVAS en el servidor.
const FASES_ACTIVAS = ['en_curso', 'en_revision', 'reabierta']
const ACUERDO_VACIO = { descripcion: '', responsable_id: '', responsable_nombre: '', fecha_compromiso: '', cumplido: false, crear_actividad: false, proyecto_fase_id: '' }

/** Primer error de una lista ("participantes.2.nombre") para mostrarlo junto a su seccion. */
function errorDe(errores, prefijo) {
  const clave = Object.keys(errores).find((k) => k === prefijo || k.startsWith(`${prefijo}.`))
  return clave ? errores[clave] : undefined
}

/**
 * Registrar o editar un acta.
 * opciones: { equipo, contactos, modalidades, fases } del proyecto.
 * tipo: 'reunion' o 'visita' (visita de campo, con el modulo opcional encendido); al editar manda el del acta.
 */
export function ModalActa({ abierto, proyectoId, acta, opciones, tipo = 'reunion', onCerrar, onGuardado }) {
  const { e } = useSistema()
  const [form, setForm] = useState(null)
  const [errores, setErrores] = useState({})
  const [guardando, setGuardando] = useState(false)
  const esVisita = (acta?.tipo || tipo) === 'visita'

  useEffect(() => {
    if (!abierto) return
    setErrores({})
    if (acta) {
      setForm({
        tipo_visita: acta.tipo_visita || '',
        fecha: acta.fecha, hora_inicio: acta.hora_inicio || '', hora_fin: acta.hora_fin || '', modalidad: acta.modalidad, lugar: acta.lugar || '',
        agenda: acta.agenda || '', desarrollo: acta.desarrollo || '',
        equipo: acta.participantes.filter((p) => p.tipo === 'equipo').map((p) => p.user_id),
        contactos: acta.participantes.filter((p) => p.tipo === 'entidad').map((p) => p.entidad_contacto_id),
        externos: acta.participantes.filter((p) => p.tipo === 'externo').map((p) => ({ id: p.id, nombre: p.nombre, cargo: p.cargo || '' })),
        acuerdos: acta.acuerdos.map((a) => ({
          id: a.id, descripcion: a.descripcion, responsable_id: a.responsable_id || '', responsable_nombre: a.responsable_id ? '' : (a.responsable_nombre || ''),
          fecha_compromiso: a.fecha_compromiso || '', cumplido: a.cumplido, crear_actividad: false, proyecto_fase_id: '', actividad: a.actividad,
        })),
      })
    } else {
      setForm({
        tipo_visita: '',
        fecha: ahoraLima().slice(0, 10), hora_inicio: '', hora_fin: '', modalidad: tipo === 'visita' ? 'presencial' : 'virtual', lugar: '', agenda: '', desarrollo: '',
        equipo: [], contactos: [], externos: [], acuerdos: [],
      })
    }
  }, [abierto, acta, tipo])

  const poner = (campo, valor) => {
    setForm((f) => ({ ...f, [campo]: valor }))
    setErrores((x) => ({ ...x, [campo]: undefined }))
  }
  const faseActiva = (opciones?.fases || []).find((f) => FASES_ACTIVAS.includes(f.estado)) || (opciones?.fases || []).at(-1)
  const ponerItem = (lista, i, campo, valor) => setForm((f) => ({ ...f, [lista]: f[lista].map((x, j) => (j === i ? { ...x, [campo]: valor } : x)) }))

  const guardar = async () => {
    // Conserva el id de cada participante que ya estaba para no perder su lectura.
    const previo = acta?.participantes || []
    const idDe = (cond) => previo.find(cond)?.id
    const participantes = [
      ...form.equipo.map((id) => ({ id: idDe((p) => p.user_id === id), user_id: id })),
      ...form.contactos.map((id) => ({ id: idDe((p) => p.tipo === 'entidad' && p.entidad_contacto_id === id), entidad_contacto_id: id })),
      ...form.externos.map((x) => ({ id: x.id, nombre: x.nombre, cargo: x.cargo || null })),
    ]
    const cuerpo = {
      ...form, hora_inicio: form.hora_inicio || null, hora_fin: form.hora_fin || null, participantes,
      ...(acta ? {} : { tipo: esVisita ? 'visita' : 'reunion' }),
      tipo_visita: esVisita ? (form.tipo_visita || null) : undefined,
      modalidad: esVisita ? undefined : form.modalidad,
      acuerdos: form.acuerdos.map((a) => ({
        id: a.id, descripcion: a.descripcion, responsable_id: a.responsable_id || null, responsable_nombre: a.responsable_id ? null : (a.responsable_nombre || null),
        fecha_compromiso: a.fecha_compromiso || null, cumplido: a.cumplido, crear_actividad: a.crear_actividad,
        proyecto_fase_id: a.crear_actividad ? (Number(a.proyecto_fase_id) || null) : null,
      })),
    }
    delete cuerpo.equipo
    delete cuerpo.contactos
    delete cuerpo.externos
    setGuardando(true)
    try {
      const { data } = acta ? await api.put(`actas/${acta.id}`, cuerpo) : await api.post(`proyectos/${proyectoId}/actas`, cuerpo)
      toast.success(data.message)
      onGuardado(data.acta?.id)
    } catch (error) {
      setErrores(erroresDeCampos(error))
      notificarError(error, 'No se pudo guardar el acta.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} bloquearCierre={guardando} tamano="xl" icono={NotebookPen}
      titulo={acta ? `Editar ${acta.codigo}` : esVisita ? `Registrar ${e('modulo.visitas').toLowerCase()}` : `Registrar ${e('termino.acta').toLowerCase()} de reunión`}
      pie={<><Boton variante="secundario" onClick={onCerrar} disabled={guardando}>Cancelar</Boton><Boton icono={Save} cargando={guardando} onClick={guardar}>Guardar acta</Boton></>}>
      {!form || !opciones ? <Cargando /> : (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <Campo etiqueta="Fecha" requerido error={errores.fecha}>
              <input type="date" value={form.fecha} max={ahoraLima().slice(0, 10)} onChange={(ev) => poner('fecha', ev.target.value)} className={claseControl(errores.fecha)} />
            </Campo>
            <Campo etiqueta="Hora de inicio" error={errores.hora_inicio}>
              <input type="time" value={form.hora_inicio} onChange={(ev) => poner('hora_inicio', ev.target.value)} className={claseControl(errores.hora_inicio)} />
            </Campo>
            <Campo etiqueta="Hora de fin" error={errores.hora_fin}>
              <input type="time" value={form.hora_fin} onChange={(ev) => poner('hora_fin', ev.target.value)} className={claseControl(errores.hora_fin)} />
            </Campo>
            {esVisita ? (
              <Campo etiqueta="Tipo de visita" requerido error={errores.tipo_visita}>
                <select value={form.tipo_visita} onChange={(ev) => poner('tipo_visita', ev.target.value)} className={claseControl(errores.tipo_visita)}>
                  <option value="">Elija...</option>
                  <option value="programada">Programada</option>
                  <option value="sin_aviso">Sin aviso</option>
                </select>
              </Campo>
            ) : (
              <Campo etiqueta="Modalidad" requerido error={errores.modalidad}>
                <select value={form.modalidad} onChange={(ev) => poner('modalidad', ev.target.value)} className={claseControl(errores.modalidad)}>
                  {opciones.modalidades.map((m) => <option key={m.valor} value={m.valor}>{m.nombre}</option>)}
                </select>
              </Campo>
            )}
          </div>
          <Campo etiqueta={esVisita ? 'Lugar de la visita' : form.modalidad === 'virtual' ? 'Plataforma o enlace' : 'Lugar'} error={errores.lugar}>
            <input value={form.lugar} onChange={(ev) => poner('lugar', ev.target.value)} maxLength={200}
              placeholder={form.modalidad === 'virtual' && !esVisita ? 'Google Meet, Zoom...' : 'Local comunal, oficina de la entidad...'} className={claseControl(errores.lugar)} />
          </Campo>
          {esVisita && !acta && <p className="text-xs text-slate-500">Las fotos de la visita se agregan después de guardar el acta.</p>}

          <fieldset className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
            <legend className="px-1 text-xs font-semibold text-slate-700 dark:text-slate-200">Participantes</legend>
            {errorDe(errores, 'participantes') && <p className="text-xs text-red-600 dark:text-red-400">{errorDe(errores, 'participantes')}</p>}
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo etiqueta="Equipo del proyecto">
                <SelectBuscable multiple opciones={opciones.equipo.map((x) => ({ valor: x.id, etiqueta: x.nombre, detalle: x.cargo }))} valor={form.equipo}
                  onChange={(v) => poner('equipo', v)} placeholder="Elija integrantes" />
              </Campo>
              <Campo etiqueta={`${e('termino.contacto', 'plural')} de la ${e('termino.entidad').toLowerCase()}`}>
                <SelectBuscable multiple opciones={opciones.contactos.map((x) => ({ valor: x.id, etiqueta: x.nombre, detalle: x.cargo }))} valor={form.contactos}
                  onChange={(v) => poner('contactos', v)} placeholder="Elija contactos" textoVacio="La entidad no tiene contactos" />
              </Campo>
            </div>
            {form.externos.map((x, i) => (
              <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <input value={x.nombre} onChange={(ev) => ponerItem('externos', i, 'nombre', ev.target.value)} maxLength={200} placeholder="Nombre de la persona externa"
                  aria-label="Nombre del participante externo" className={claseControl(errores[`participantes.${form.equipo.length + form.contactos.length + i}.nombre`])} />
                <input value={x.cargo} onChange={(ev) => ponerItem('externos', i, 'cargo', ev.target.value)} maxLength={150} placeholder="Cargo o institución"
                  aria-label="Cargo del participante externo" className={claseControl()} />
                <BotonIcono icono={X} titulo="Quitar participante" tono="peligro" onClick={() => poner('externos', form.externos.filter((_, j) => j !== i))} />
              </div>
            ))}
            <button type="button" onClick={() => poner('externos', [...form.externos, { nombre: '', cargo: '' }])}
              className="inline-flex items-center gap-1 text-xs font-medium text-primario hover:underline">
              <Plus className="size-3.5" /> Agregar persona externa
            </button>
          </fieldset>

          <Campo etiqueta="Agenda" error={errores.agenda}>
            <EditorTexto valor={form.agenda} onChange={(v) => poner('agenda', v)} etiqueta="Agenda" alto="min-h-16" placeholder="Temas a tratar." />
          </Campo>
          <Campo etiqueta="Desarrollo" error={errores.desarrollo}>
            <EditorTexto valor={form.desarrollo} onChange={(v) => poner('desarrollo', v)} etiqueta="Desarrollo" placeholder="Qué se revisó y qué se concluyó." />
          </Campo>

          <fieldset className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
            <legend className="px-1 text-xs font-semibold text-slate-700 dark:text-slate-200">{e('termino.acuerdo', 'plural')}</legend>
            {form.acuerdos.length === 0 && <p className="text-xs text-slate-400">Sin acuerdos.</p>}
            {form.acuerdos.map((a, i) => (
              <div key={a.id || `n${i}`} className="space-y-2 rounded-md bg-slate-50 p-2 dark:bg-slate-800/40">
                <div className="flex gap-2">
                  <input value={a.descripcion} onChange={(ev) => ponerItem('acuerdos', i, 'descripcion', ev.target.value)} maxLength={500} placeholder="Descripción del acuerdo"
                    aria-label={`Acuerdo ${i + 1}`} className={claseControl(errores[`acuerdos.${i}.descripcion`])} />
                  <BotonIcono icono={Trash2} titulo="Quitar acuerdo" tono="peligro" onClick={() => poner('acuerdos', form.acuerdos.filter((_, j) => j !== i))} />
                </div>
                {errores[`acuerdos.${i}.descripcion`] && <p className="text-xs text-red-600 dark:text-red-400">{errores[`acuerdos.${i}.descripcion`]}</p>}
                <div className="grid gap-2 sm:grid-cols-3">
                  <select value={a.responsable_id} onChange={(ev) => ponerItem('acuerdos', i, 'responsable_id', ev.target.value ? Number(ev.target.value) : '')}
                    aria-label="Responsable del acuerdo" className={claseControl(errores[`acuerdos.${i}.responsable_id`])}>
                    <option value="">Otro responsable (escribir)</option>
                    {opciones.equipo.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
                  </select>
                  {!a.responsable_id ? (
                    <input value={a.responsable_nombre} onChange={(ev) => ponerItem('acuerdos', i, 'responsable_nombre', ev.target.value)} maxLength={200}
                      placeholder="Nombre del responsable" aria-label="Nombre del responsable" className={claseControl()} />
                  ) : <span className="hidden sm:block" />}
                  <input type="date" value={a.fecha_compromiso} onChange={(ev) => ponerItem('acuerdos', i, 'fecha_compromiso', ev.target.value)}
                    aria-label="Fecha de compromiso" className={claseControl(errores[`acuerdos.${i}.fecha_compromiso`])} />
                </div>
                {errores[`acuerdos.${i}.fecha_compromiso`] && <p className="text-xs text-red-600 dark:text-red-400">{errores[`acuerdos.${i}.fecha_compromiso`]}</p>}
                <div className="flex flex-wrap gap-4">
                  {a.actividad ? (
                    <span className="inline-flex items-center gap-1 text-xs text-slate-500"><CalendarRange className="size-3.5" /> En el cronograma: {a.actividad.nombre}</span>
                  ) : (
                    <>
                      <Casilla id={`ac-act-${i}`} etiqueta={`Crear ${e('termino.actividad').toLowerCase()} en el ${e('termino.cronograma').toLowerCase()}`}
                        checked={a.crear_actividad} onChange={(v) => {
                          ponerItem('acuerdos', i, 'crear_actividad', v)
                          // Por defecto, la fase activa del proyecto (la misma que usaria el servidor).
                          if (v && !a.proyecto_fase_id) ponerItem('acuerdos', i, 'proyecto_fase_id', String(faseActiva?.id || ''))
                        }} />
                      {a.crear_actividad && (
                        <select value={a.proyecto_fase_id} onChange={(ev) => ponerItem('acuerdos', i, 'proyecto_fase_id', ev.target.value)}
                          aria-label={`${e('termino.fase')} de la ${e('termino.actividad').toLowerCase()}`} className={`${claseControl()} w-auto py-1 text-xs`}>
                          {(opciones.fases || []).map((f) => <option key={f.id} value={f.id}>{f.orden}. {f.nombre}</option>)}
                        </select>
                      )}
                    </>
                  )}
                  {acta && <Casilla id={`ac-cum-${i}`} etiqueta="Cumplido" checked={a.cumplido} onChange={(v) => ponerItem('acuerdos', i, 'cumplido', v)} />}
                </div>
              </div>
            ))}
            <button type="button" onClick={() => poner('acuerdos', [...form.acuerdos, { ...ACUERDO_VACIO }])}
              className="inline-flex items-center gap-1 text-xs font-medium text-primario hover:underline">
              <Plus className="size-3.5" /> Agregar {e('termino.acuerdo').toLowerCase()}
            </button>
          </fieldset>
        </div>
      )}
    </Modal>
  )
}

/** Ver un acta: lectura de participantes, acuerdos, PDF, edicion y eliminacion. */
export function ModalVerActa({ abierto, actaId, onCerrar, onCambio }) {
  const { e } = useSistema()
  const [acta, setActa] = useState(null)
  const [editar, setEditar] = useState(false)
  const [eliminar, setEliminar] = useState(false)
  const [procesando, setProcesando] = useState(null)

  const cargar = async () => {
    try {
      const { data } = await api.get(`actas/${actaId}`)
      setActa(data)
    } catch (error) {
      notificarError(error)
      onCerrar()
    }
  }

  useEffect(() => {
    if (!abierto || !actaId) return
    setActa(null)
    cargar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto, actaId])

  const lectura = async (ids, leido) => {
    setProcesando(`l${ids.join('-')}`)
    try {
      await api.post(`actas/${actaId}/lectura`, { participantes: ids, leido })
      await cargar()
      onCambio?.()
    } catch (error) {
      notificarError(error)
    } finally {
      setProcesando(null)
    }
  }

  const cumplido = async (acuerdo) => {
    setProcesando(`a${acuerdo.id}`)
    try {
      await api.put(`acta-acuerdos/${acuerdo.id}`, { cumplido: !acuerdo.cumplido })
      await cargar()
      onCambio?.()
    } catch (error) {
      notificarError(error)
    } finally {
      setProcesando(null)
    }
  }

  const pdf = async () => {
    setProcesando('pdf')
    try {
      await descargarArchivo(`actas/${actaId}/pdf`, `Acta ${acta.codigo}.pdf`)
    } catch (error) {
      notificarError(await leerErrorBlob(error), 'No se pudo generar el PDF.')
    } finally {
      setProcesando(null)
    }
  }

  const confirmarEliminar = async () => {
    setProcesando('eliminar')
    try {
      const { data } = await api.delete(`actas/${actaId}`)
      toast.success(data.message)
      setEliminar(false)
      onCambio?.()
      onCerrar()
    } catch (error) {
      notificarError(error)
    } finally {
      setProcesando(null)
    }
  }

  const subirFotos = async (archivos) => {
    if (!archivos?.length) return
    const datos = new FormData()
    Array.from(archivos).forEach((f) => datos.append('fotos[]', f))
    setProcesando('fotos')
    try {
      const { data } = await api.post(`actas/${actaId}/fotos`, datos)
      toast.success(data.message)
      await cargar()
      onCambio?.()
    } catch (error) {
      notificarError(error, 'No se pudieron subir las fotos.')
    } finally {
      setProcesando(null)
    }
  }

  const quitarFoto = async (foto) => {
    setProcesando(`f${foto.id}`)
    try {
      const { data } = await api.delete(`actas/${actaId}/fotos/${foto.id}`)
      toast.success(data.message)
      await cargar()
      onCambio?.()
    } catch (error) {
      notificarError(error)
    } finally {
      setProcesando(null)
    }
  }

  const p = acta?.permisos
  const pendientes = acta?.participantes.filter((x) => !x.lectura_at) || []
  const esVisita = acta?.tipo === 'visita'

  return (
    <>
      <Modal abierto={abierto && !editar} onCerrar={onCerrar} tamano="lg" icono={NotebookPen}
        titulo={acta ? `${e('termino.acta')} ${acta.codigo} · ${formatearFecha(acta.fecha)}` : e('termino.acta')}
        descripcion={acta ? `${acta.proyecto.codigo} · ${esVisita ? `${acta.tipo_nombre} ${(acta.tipo_visita_nombre || '').toLowerCase()}` : acta.modalidad_nombre}${acta.hora_inicio ? ` · ${acta.hora_inicio}${acta.hora_fin ? ` a ${acta.hora_fin}` : ''}` : ''}${acta.lugar ? ` · ${acta.lugar}` : ''}` : undefined}
        pie={acta && <>
          {p.eliminar && <Boton variante="fantasma" icono={Trash2} className="mr-auto" onClick={() => setEliminar(true)}>Eliminar</Boton>}
          {p.editar && <Boton variante="secundario" icono={Pencil} onClick={() => setEditar(true)}>Editar</Boton>}
          <Boton variante="secundario" icono={FileDown} cargando={procesando === 'pdf'} onClick={pdf}>Descargar PDF</Boton>
          <Boton onClick={onCerrar}>Cerrar</Boton>
        </>}>
        {!acta ? <Cargando /> : (
          <div className="space-y-4">
            <section>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200">Participantes</h3>
                <span className="text-xs text-slate-500">{acta.lecturas.confirmadas} de {acta.lecturas.total} confirmaron la lectura</span>
              </div>
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
                {acta.participantes.map((x) => (
                  <li key={x.id} className="flex items-center gap-2 px-3 py-2 text-xs">
                    <span className="min-w-0 flex-1">
                      <span className="font-medium text-slate-800 dark:text-slate-100">{x.nombre}</span>
                      {x.cargo && <span className="text-slate-500"> · {x.cargo}</span>}
                      {x.tipo !== 'equipo' && <span className="text-slate-400"> ({x.tipo === 'entidad' ? e('termino.entidad').toLowerCase() : 'externo'})</span>}
                    </span>
                    {x.lectura_at
                      ? <Insignia tono="exito" icono={CheckCheck}>Leído {formatearFecha(x.lectura_at)}</Insignia>
                      : <Insignia>Lectura pendiente</Insignia>}
                    {p.marcar_lectura && (
                      <Casilla id={`lec-${x.id}`} etiqueta={<span className="sr-only">Confirmó la lectura</span>} checked={!!x.lectura_at}
                        disabled={procesando !== null} onChange={(v) => lectura([x.id], v)} />
                    )}
                  </li>
                ))}
              </ul>
              {p.marcar_lectura && pendientes.length > 1 && (
                <button type="button" disabled={procesando !== null} onClick={() => lectura(pendientes.map((x) => x.id), true)}
                  className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-primario hover:underline disabled:opacity-50">
                  <CheckCheck className="size-3.5" /> Marcar lectura de todos
                </button>
              )}
            </section>

            {esVisita && (
              <section>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200">Fotos de la visita ({acta.fotos.length} de 10)</h3>
                  {p.editar && acta.fotos.length < 10 && (
                    <label className={`inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-primario hover:underline ${procesando !== null ? 'pointer-events-none opacity-50' : ''}`}>
                      <ImagePlus className="size-3.5" /> {procesando === 'fotos' ? 'Subiendo...' : 'Agregar fotos'}
                      <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only"
                        onChange={(ev) => { subirFotos(ev.target.files); ev.target.value = '' }} />
                    </label>
                  )}
                </div>
                {acta.fotos.length === 0 ? <p className="text-xs text-slate-400">Sin fotos. JPG, PNG o WEBP de hasta 5 MB cada una.</p> : (
                  <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {acta.fotos.map((f) => (
                      <li key={f.id} className="group relative">
                        <ImagenProtegida ruta={`actas/${actaId}/fotos/${f.id}`} alt={f.nombre}
                          className="aspect-square w-full rounded-md border border-slate-200 object-cover dark:border-slate-700" />
                        {p.editar && (
                          <button type="button" onClick={() => quitarFoto(f)} disabled={procesando !== null} title="Quitar foto" aria-label={`Quitar ${f.nombre}`}
                            className="absolute right-1 top-1 rounded-full bg-white/90 p-1 text-red-600 shadow opacity-0 transition group-hover:opacity-100 focus:opacity-100 dark:bg-slate-900/90">
                            <X className="size-3.5" />
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            <section>
              <h3 className="mb-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">Agenda</h3>
              {acta.agenda ? <ContenidoHtml html={acta.agenda} /> : <p className="text-xs text-slate-400">Sin agenda.</p>}
            </section>
            <section>
              <h3 className="mb-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">Desarrollo</h3>
              {acta.desarrollo ? <ContenidoHtml html={acta.desarrollo} /> : <p className="text-xs text-slate-400">Sin desarrollo.</p>}
            </section>

            <section>
              <h3 className="mb-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">{e('termino.acuerdo', 'plural')}</h3>
              {acta.acuerdos.length === 0 ? <p className="text-xs text-slate-400">No se registraron acuerdos.</p> : (
                <ol className="space-y-1.5">
                  {acta.acuerdos.map((a, i) => (
                    <li key={a.id} className="flex items-start gap-2 rounded-md bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/40">
                      <span className="font-semibold text-slate-400">{i + 1}.</span>
                      <span className="min-w-0 flex-1">
                        <span className={a.cumplido ? 'text-slate-500 line-through' : 'text-slate-800 dark:text-slate-100'}>{a.descripcion}</span>
                        <span className="block text-slate-500">
                          {a.responsable_nombre || 'Sin responsable'}{a.fecha_compromiso && ` · hasta el ${formatearFecha(a.fecha_compromiso)}`}
                          {a.actividad && ` · ${e('termino.actividad')} del cronograma (${a.actividad.avance} %)`}
                        </span>
                      </span>
                      {p.marcar_lectura ? (
                        <Casilla id={`cum-${a.id}`} etiqueta="Cumplido" checked={a.cumplido} disabled={procesando !== null} onChange={() => cumplido(a)} />
                      ) : <Insignia tono={a.cumplido ? 'exito' : 'neutro'}>{a.cumplido ? 'Cumplido' : 'Pendiente'}</Insignia>}
                    </li>
                  ))}
                </ol>
              )}
            </section>
            <p className="text-xs text-slate-400">Registrada por {acta.creado_por || '—'}.</p>
            {!p.editar && <Aviso>La lectura de cada participante la confirma el {e('rol.jefe').toLowerCase()} del proyecto.</Aviso>}
          </div>
        )}
      </Modal>

      <ModalActa abierto={editar} acta={acta} opciones={acta} onCerrar={() => setEditar(false)}
        onGuardado={() => { setEditar(false); cargar(); onCambio?.() }} />
      <ConfirmDialog abierto={eliminar} titulo="Enviar acta a la Papelera" tono="peligro" textoConfirmar="Enviar a la Papelera" cargando={procesando === 'eliminar'}
        mensaje={`${acta?.codigo} dejará de verse. Un administrador puede restaurarla desde la Papelera.`}
        onConfirmar={confirmarEliminar} onCancelar={() => setEliminar(false)} />
    </>
  )
}
