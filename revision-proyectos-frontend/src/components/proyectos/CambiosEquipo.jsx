import { useCallback, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { Check, History, Send, UserCog, X } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import Campo, { claseControl } from '@/components/common/Campo'
import { Aviso, Cargando, EstadoVacio, Tarjeta } from '@/components/common/Estados'
import Insignia from '@/components/common/Insignia'
import Modal from '@/components/common/Modal'
import SelectBuscable from '@/components/common/SelectBuscable'
import { useSistema } from '@/context/SistemaContext'
import { erroresDeCampos, notificarError } from '@/utils/errores'
import { ahoraLima, formatearFecha, formatearFechaHora } from '@/utils/fechas'

const TONO_ESTADO = { pendiente: 'aviso', aprobado: 'exito', rechazado: 'peligro', anulado: 'neutro' }

/**
 * Cambios de equipo con solicitud y aprobacion (pestana Equipo): el jefe principal
 * los pide, el administrador los aprueba o rechaza. Incluye el historial de participacion.
 */
export default function CambiosEquipo({ proyecto, onCambio }) {
  const { e } = useSistema()
  const [datos, setDatos] = useState(null)
  const [solicitar, setSolicitar] = useState(false)
  const [resolver, setResolver] = useState(null)
  const [anulando, setAnulando] = useState(null)

  const cargar = useCallback(async () => {
    try {
      const { data } = await api.get(`proyectos/${proyecto.id}/cambios-equipo`)
      setDatos(data)
    } catch (error) {
      notificarError(error)
      setDatos({ cambios: [], participacion: [], tipos: [], cargos: [], permisos: {} })
    }
  }, [proyecto.id])

  useEffect(() => {
    cargar()
  }, [cargar])

  const alGuardar = () => {
    setSolicitar(false)
    setResolver(null)
    cargar()
    onCambio?.()
  }

  const anular = async (cambio) => {
    setAnulando(cambio.id)
    try {
      const { data } = await api.post(`cambios-equipo/${cambio.id}/anular`)
      toast.success(data.message)
      cargar()
    } catch (error) {
      notificarError(error)
    } finally {
      setAnulando(null)
    }
  }

  if (!datos) return <Tarjeta><Cargando /></Tarjeta>
  const { cambios, participacion, permisos } = datos
  const pendientes = cambios.filter((c) => c.estado === 'pendiente').length

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Tarjeta>
        <div className="flex flex-col gap-2 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Cambios de equipo</h2>
            {pendientes > 0 && <Insignia tono="aviso">{pendientes} pendiente{pendientes === 1 ? '' : 's'}</Insignia>}
          </div>
          {permisos.solicitar && <Boton tamano="sm" variante="secundario" icono={UserCog} onClick={() => setSolicitar(true)}>Solicitar cambio</Boton>}
        </div>
        {cambios.length === 0 ? (
          <EstadoVacio icono={UserCog} titulo="Sin cambios de equipo"
            descripcion={permisos.solicitar ? 'Si necesita sumar, retirar o reemplazar a alguien, pídalo aquí. Un administrador lo aprobará.' : 'Aquí se verán las altas, bajas y reemplazos del equipo.'} />
        ) : (
          <ul className="max-h-[480px] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
            {cambios.map((c) => (
              <li key={c.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 text-xs">
                  <p className="font-medium text-slate-800 dark:text-slate-100">{c.descripcion}</p>
                  <p className="text-slate-600 dark:text-slate-300">Fecha efectiva: {formatearFecha(c.fecha_efectiva)} · Motivo: {c.motivo}</p>
                  <p className="text-slate-400">{c.solicitante} · {formatearFechaHora(c.solicitado_at)}</p>
                  {c.resolutor && c.estado !== 'anulado' && (
                    <p className="text-slate-400">{c.estado_nombre} por {c.resolutor} · {formatearFechaHora(c.resuelto_at)}{c.comentario && ` · ${c.comentario}`}</p>
                  )}
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {c.estado === 'pendiente' && permisos.resolver ? (
                    <>
                      <Boton tamano="sm" icono={Check} onClick={() => setResolver({ cambio: c, estado: 'aprobado' })}>Aprobar</Boton>
                      <Boton tamano="sm" variante="secundario" icono={X} onClick={() => setResolver({ cambio: c, estado: 'rechazado' })}>Rechazar</Boton>
                    </>
                  ) : (
                    <Insignia tono={TONO_ESTADO[c.estado] || 'neutro'}>{c.estado_nombre}</Insignia>
                  )}
                  {c.puede_anular && <Boton tamano="sm" variante="fantasma" cargando={anulando === c.id} onClick={() => anular(c)}>Anular</Boton>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Tarjeta>

      <Tarjeta>
        <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
          <History className="size-4 text-slate-400" />
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Historial de participación</h2>
        </div>
        {participacion.length === 0 ? <EstadoVacio titulo="Sin integrantes" /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-800/40">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Persona</th>
                  <th className="px-4 py-2.5 font-medium">Cargo</th>
                  <th className="px-4 py-2.5 font-medium">Desde</th>
                  <th className="px-4 py-2.5 font-medium">Hasta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {participacion.map((i) => (
                  <tr key={i.id} className={i.vigente ? '' : 'text-slate-400'}>
                    <td className="px-4 py-2.5 font-medium">{i.nombre}</td>
                    <td className="px-4 py-2.5">{i.cargo_nombre}</td>
                    <td className="whitespace-nowrap px-4 py-2.5">{formatearFecha(i.desde)}</td>
                    <td className="whitespace-nowrap px-4 py-2.5">{i.vigente ? <Insignia tono="exito">Vigente</Insignia> : formatearFecha(i.hasta)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Tarjeta>

      <ModalSolicitar abierto={solicitar} proyecto={proyecto} candidatos={datos.candidatos} tipos={datos.tipos} cargos={datos.cargos}
        onCerrar={() => setSolicitar(false)} onGuardado={alGuardar} />
      <ModalResolver abierto={!!resolver} cambio={resolver?.cambio} estado={resolver?.estado} onCerrar={() => setResolver(null)} onGuardado={alGuardar}
        avisoJefe={`Si entra un nuevo ${e('rol.jefe').toLowerCase()}, deberá declarar si tiene conflicto de interés.`} />
    </div>
  )
}

const VACIO = { tipo: 'alta', user_id: '', reemplaza_user_id: '', cargo: '', fecha_efectiva: '', motivo: '' }

/** El jefe principal pide un alta, baja, reemplazo o cambio de cargo. */
function ModalSolicitar({ abierto, proyecto, candidatos: personas, tipos, cargos, onCerrar, onGuardado }) {
  const { e } = useSistema()
  const [form, setForm] = useState(VACIO)
  const [errores, setErrores] = useState({})
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (abierto) {
      setForm({ ...VACIO, fecha_efectiva: ahoraLima().slice(0, 10) })
      setErrores({})
    }
  }, [abierto])

  const poner = (campo, valor) => {
    setForm((f) => ({ ...f, [campo]: valor }))
    setErrores((x) => ({ ...x, [campo]: undefined }))
  }

  const equipo = proyecto.integrantes
  const enEquipo = useMemo(() => new Set(equipo.map((i) => i.user_id)), [equipo])
  const tipoDeCargo = (cargo) => cargos.find((c) => c.valor === cargo)?.tipo
  // Personas que pueden entrar: con el perfil que corresponde al cargo y fuera del equipo.
  const candidatos = (tipo) => ((tipo === 'jefe' ? personas?.jefes : personas?.consultores) || [])
    .filter((p) => !enEquipo.has(p.id)).map((p) => ({ valor: p.id, etiqueta: p.nombre }))
  const miembros = (filtro = () => true) => equipo.filter(filtro).map((i) => ({ valor: i.user_id, etiqueta: i.nombre, detalle: i.cargo_nombre }))

  const sale = equipo.find((i) => i.user_id === Number(form.reemplaza_user_id))
  const persona = equipo.find((i) => i.user_id === Number(form.user_id))
  let opcionesPersona = []
  let opcionesCargo = cargos
  if (form.tipo === 'alta') {
    opcionesPersona = form.cargo ? candidatos(tipoDeCargo(form.cargo)) : []
  } else if (form.tipo === 'baja') {
    opcionesPersona = miembros((i) => i.cargo !== 'jefe_principal')
  } else if (form.tipo === 'reemplazo') {
    opcionesPersona = sale ? candidatos(sale.tipo) : []
  } else if (form.tipo === 'cambio_cargo') {
    opcionesPersona = miembros()
    opcionesCargo = persona ? cargos.filter((c) => c.tipo === persona.tipo && c.valor !== persona.cargo) : []
  }

  const guardar = async () => {
    setGuardando(true)
    try {
      const { data } = await api.post(`proyectos/${proyecto.id}/cambios-equipo`, {
        tipo: form.tipo,
        user_id: form.user_id || null,
        reemplaza_user_id: form.tipo === 'reemplazo' ? form.reemplaza_user_id || null : null,
        cargo: ['alta', 'cambio_cargo'].includes(form.tipo) ? form.cargo || null : null,
        fecha_efectiva: form.fecha_efectiva || null,
        motivo: form.motivo,
      })
      toast.success(data.message)
      onGuardado()
    } catch (error) {
      setErrores(erroresDeCampos(error))
      notificarError(error, 'No se pudo enviar la solicitud.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} bloquearCierre={guardando} icono={UserCog} titulo="Solicitar cambio de equipo" descripcion={proyecto.codigo}
      pie={<><Boton variante="secundario" onClick={onCerrar} disabled={guardando}>Cancelar</Boton><Boton icono={Send} cargando={guardando} onClick={guardar}>Enviar solicitud</Boton></>}>
      <div className="space-y-3">
        <Campo etiqueta="Tipo de cambio" requerido error={errores.tipo}>
          <select value={form.tipo} onChange={(ev) => setForm({ ...VACIO, tipo: ev.target.value, fecha_efectiva: form.fecha_efectiva, motivo: form.motivo })}
            className={claseControl(errores.tipo)}>
            {tipos.map((t) => <option key={t.valor} value={t.valor}>{t.nombre}</option>)}
          </select>
        </Campo>

        {form.tipo === 'reemplazo' && (
          <Campo etiqueta="Persona que sale" requerido error={errores.reemplaza_user_id}>
            <SelectBuscable opciones={miembros()} valor={form.reemplaza_user_id} error={!!errores.reemplaza_user_id}
              onChange={(v) => { poner('reemplaza_user_id', v); poner('user_id', '') }} />
          </Campo>
        )}
        {form.tipo === 'alta' && (
          <Campo etiqueta="Cargo" requerido error={errores.cargo}>
            <select value={form.cargo} onChange={(ev) => { poner('cargo', ev.target.value); poner('user_id', '') }} className={claseControl(errores.cargo)}>
              <option value="">Seleccione</option>
              {cargos.map((c) => <option key={c.valor} value={c.valor}>{c.nombre}</option>)}
            </select>
          </Campo>
        )}

        <Campo etiqueta={form.tipo === 'reemplazo' ? 'Persona que entra' : 'Persona'} requerido error={errores.user_id}
          ayuda={form.tipo === 'baja' ? `El ${e('cargo.jefe_principal').toLowerCase()} no se da de baja: pida un reemplazo.`
            : form.tipo === 'alta' && !form.cargo ? 'Primero elija el cargo.'
              : form.tipo === 'reemplazo' && !sale ? 'Primero elija a la persona que sale; entra con su mismo cargo.' : undefined}>
          <SelectBuscable opciones={opcionesPersona} valor={form.user_id} error={!!errores.user_id}
            deshabilitado={opcionesPersona.length === 0} onChange={(v) => { poner('user_id', v); if (form.tipo === 'cambio_cargo') poner('cargo', '') }} />
        </Campo>

        {form.tipo === 'cambio_cargo' && (
          <Campo etiqueta="Nuevo cargo" requerido error={errores.cargo}>
            <select value={form.cargo} onChange={(ev) => poner('cargo', ev.target.value)} disabled={!persona} className={claseControl(errores.cargo)}>
              <option value="">Seleccione</option>
              {opcionesCargo.map((c) => <option key={c.valor} value={c.valor}>{c.nombre}</option>)}
            </select>
          </Campo>
        )}

        <Campo etiqueta="Fecha efectiva" requerido error={errores.fecha_efectiva} ayuda="Si es futura, el cambio se aplica al aprobarse.">
          <input type="date" value={form.fecha_efectiva} onChange={(ev) => poner('fecha_efectiva', ev.target.value)} className={claseControl(errores.fecha_efectiva)} />
        </Campo>
        <Campo etiqueta="Motivo" requerido error={errores.motivo}>
          <textarea value={form.motivo} onChange={(ev) => poner('motivo', ev.target.value)} rows={3} maxLength={1000}
            className={`${claseControl(errores.motivo)} h-auto py-2`} />
        </Campo>
      </div>
    </Modal>
  )
}

/** El administrador aprueba (se aplica al equipo) o rechaza con un comentario. */
function ModalResolver({ abierto, cambio, estado, avisoJefe, onCerrar, onGuardado }) {
  const [comentario, setComentario] = useState('')
  const [error, setError] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const aprobar = estado === 'aprobado'

  useEffect(() => {
    if (abierto) {
      setComentario('')
      setError(null)
    }
  }, [abierto])

  const guardar = async () => {
    setGuardando(true)
    try {
      const { data } = await api.post(`cambios-equipo/${cambio.id}/resolver`, { estado, comentario: comentario || null })
      toast.success(data.message)
      onGuardado()
    } catch (err) {
      setError(erroresDeCampos(err).comentario || null)
      notificarError(err, 'No se pudo resolver la solicitud.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} bloquearCierre={guardando} icono={aprobar ? Check : X}
      titulo={aprobar ? 'Aprobar cambio de equipo' : 'Rechazar cambio de equipo'} descripcion={cambio?.descripcion}
      pie={<><Boton variante="secundario" onClick={onCerrar} disabled={guardando}>Cancelar</Boton>
        <Boton icono={aprobar ? Check : X} variante={aprobar ? 'primario' : 'peligro'} cargando={guardando} onClick={guardar}>{aprobar ? 'Aprobar y aplicar' : 'Rechazar'}</Boton></>}>
      <div className="space-y-3">
        {aprobar && <Aviso icono={UserCog}>El equipo se actualizará al aprobar. {avisoJefe}</Aviso>}
        <p className="text-xs text-slate-600 dark:text-slate-300">Motivo: {cambio?.motivo}</p>
        <Campo etiqueta={aprobar ? 'Comentario (opcional)' : 'Motivo del rechazo'} requerido={!aprobar} error={error}>
          <textarea value={comentario} onChange={(ev) => { setComentario(ev.target.value); setError(null) }} rows={3} maxLength={500}
            className={`${claseControl(error)} h-auto py-2`} />
        </Campo>
      </div>
    </Modal>
  )
}
