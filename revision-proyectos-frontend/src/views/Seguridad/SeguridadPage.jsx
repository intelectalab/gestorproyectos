import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import toast from 'react-hot-toast'
import {
  Ban, Info, KeyRound, ListChecks, Lock, LogOut, MonitorSmartphone, Plus, RefreshCw, Save, Search, ShieldCheck, ShieldX, Unlock, UserCog,
} from 'lucide-react'
import api from '@/api/axios'
import Boton, { BotonIcono } from '@/components/common/Boton'
import Campo, { Casilla, claseControl } from '@/components/common/Campo'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { Aviso, Cargando, ErrorCarga, EstadoVacio, Tarjeta } from '@/components/common/Estados'
import Insignia from '@/components/common/Insignia'
import Modal from '@/components/common/Modal'
import PageHeader from '@/components/common/PageHeader'
import Paginador from '@/components/common/Paginador'
import { useAuth } from '@/context/AuthContext'
import { useSistema } from '@/context/SistemaContext'
import { erroresDeCampos, mensajeError, notificarError } from '@/utils/errores'
import { formatearFechaHora } from '@/utils/fechas'
import useListado from '@/utils/useListado'

const PESTANAS = [
  ['politica', 'Política', ShieldCheck],
  ['sesiones', 'Sesiones abiertas', MonitorSmartphone],
  ['bloqueos', 'Cuentas bloqueadas', Lock],
  ['intentos', 'Intentos de acceso', ListChecks],
  ['ips', 'IP bloqueadas', Ban],
]

const claseTabla = 'w-full text-left text-xs'
const claseCabecera = 'border-b border-slate-100 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-800/40'
const th = 'px-4 py-2.5 font-medium whitespace-nowrap'
const td = 'px-4 py-2.5'

/** Politica de contrasenas, bloqueo, duracion de sesion e inactividad, y perfiles con doble factor. */
function PestanaPolitica() {
  const { puede, refrescar } = useAuth()
  const { recargar } = useSistema()
  const editable = puede('seguridad', 'editar')
  const [datos, setDatos] = useState(null)
  const [errores, setErrores] = useState({})
  const [guardando, setGuardando] = useState(false)
  const [errorCarga, setErrorCarga] = useState(null)

  const cargar = useCallback(async () => {
    setErrorCarga(null)
    try {
      const { data } = await api.get('seguridad/politica')
      setDatos(data)
    } catch (error) {
      setErrorCarga(mensajeError(error, 'No se pudo cargar la política.'))
    }
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  if (errorCarga && !datos) return <ErrorCarga mensaje={errorCarga} onReintentar={cargar} />
  if (!datos) return <Cargando />
  const v = datos.valores

  const poner = (grupo, campo, valor) => {
    setDatos((d) => ({ ...d, valores: { ...d.valores, [grupo]: { ...d.valores[grupo], [campo]: valor } } }))
    setErrores((x) => ({ ...x, [`${grupo}.${campo}`]: undefined }))
  }

  const guardar = async () => {
    setGuardando(true)
    try {
      const { data } = await api.put('seguridad/politica', v)
      toast.success(data.message)
      setErrores({})
      await Promise.all([cargar(), recargar(), refrescar()])
    } catch (error) {
      setErrores(erroresDeCampos(error))
      notificarError(error, 'No se pudo guardar la política.')
    } finally {
      setGuardando(false)
    }
  }

  const numero = (grupo, campo, etiqueta, min, max, ayuda) => (
    <Campo etiqueta={etiqueta} htmlFor={`sg-${campo}`} requerido error={errores[`${grupo}.${campo}`]} ayuda={ayuda}>
      <input id={`sg-${campo}`} type="number" min={min} max={max} value={v[grupo][campo] ?? ''} disabled={!editable}
        onChange={(e) => poner(grupo, campo, e.target.value === '' ? '' : Number(e.target.value))}
        className={claseControl(errores[`${grupo}.${campo}`])} />
    </Campo>
  )

  const roles2fa = v.seguridad['2fa_roles'] || []
  const alternarRol = (slug, activo) => poner('seguridad', '2fa_roles', activo ? [...roles2fa, slug] : roles2fa.filter((r) => r !== slug))

  return (
    <div className="space-y-5">
      <section>
        <h2 className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
          <KeyRound className="size-4 text-acento" /> Contraseñas
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {numero('seguridad', 'password_longitud', 'Longitud mínima', 8, 64, 'Entre 8 y 64 caracteres.')}
          {numero('seguridad', 'password_caducidad_dias', 'Vigencia (días)', 0, 365, '0 = no vence. Al vencer, se pide cambiarla.')}
          {numero('seguridad', 'password_historial', 'Contraseñas anteriores que no se pueden repetir', 0, 24, '0 = sin control.')}
        </div>
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
          <Casilla id="sg-may" etiqueta="Exigir mayúsculas y minúsculas" checked={v.seguridad.password_mayusculas} disabled={!editable}
            onChange={(x) => poner('seguridad', 'password_mayusculas', x)} />
          <Casilla id="sg-num" etiqueta="Exigir números" checked={v.seguridad.password_numeros} disabled={!editable}
            onChange={(x) => poner('seguridad', 'password_numeros', x)} />
          <Casilla id="sg-sim" etiqueta="Exigir símbolos" checked={v.seguridad.password_simbolos} disabled={!editable}
            onChange={(x) => poner('seguridad', 'password_simbolos', x)} />
        </div>
      </section>

      <section className="border-t border-slate-100 pt-4 dark:border-slate-800">
        <h2 className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
          <Lock className="size-4 text-acento" /> Bloqueo y sesiones
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {numero('seguridad', 'intentos_maximos', 'Intentos fallidos antes de bloquear', 3, 10, 'Entre 3 y 10.')}
          {numero('seguridad', 'minutos_bloqueo', 'Minutos de bloqueo', 5, 1440, 'Entre 5 y 1440 (un día).')}
          {numero('seguridad', 'inactividad_minutos', 'Cerrar la sesión tras minutos sin actividad', 0, 480, '0 = no se cierra. No aplica con "Recordarme".')}
          {numero('sesion', 'horas_duracion', 'Duración de la sesión (horas)', 1, 24, 'Sin "Recordarme". Entre 1 y 24.')}
          {numero('sesion', 'dias_recordar', 'Duración con "Recordarme" (días)', 1, 90, 'Entre 1 y 90.')}
        </div>
        <p className="mb-2 mt-4 text-xs font-medium text-slate-600 dark:text-slate-300">Bloqueo automático de IP</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {numero('seguridad', 'ip_intentos_maximos', 'Intentos fallidos desde una IP', 0, 500, '0 = no se bloquea la IP. Recomendado: 20.')}
          {numero('seguridad', 'ip_ventana_minutos', 'En cuántos minutos se cuentan', 1, 1440, 'Entre 1 y 1440.')}
          {numero('seguridad', 'ip_minutos_bloqueo', 'Minutos de bloqueo de la IP', 5, 10080, 'Entre 5 y 10 080 (una semana).')}
        </div>
      </section>

      <section className="border-t border-slate-100 pt-4 dark:border-slate-800">
        <h2 className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
          <ShieldCheck className="size-4 text-acento" /> Verificación en dos pasos obligatoria
        </h2>
        <p className="mb-3 text-xs text-slate-500">Quienes ingresen con estos perfiles deberán activarla en su próximo ingreso para poder continuar.</p>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {datos.roles.map((r) => (
            <Casilla key={r.slug} id={`sg-2fa-${r.slug}`} etiqueta={r.nombre} checked={roles2fa.includes(r.slug)} disabled={!editable}
              onChange={(x) => alternarRol(r.slug, x)} />
          ))}
        </div>
        {errores['seguridad.2fa_roles'] && <p className="mt-1 text-xs text-red-600">{errores['seguridad.2fa_roles']}</p>}
      </section>

      <Aviso icono={Info}>Los cambios se aplican desde la próxima acción de cada usuario; la duración, a las sesiones que se inicien después.</Aviso>
      {editable && (
        <div className="flex justify-end">
          <Boton icono={Save} cargando={guardando} onClick={guardar}>Guardar política</Boton>
        </div>
      )}
    </div>
  )
}

function PestanaSesiones() {
  const { puede } = useAuth()
  const [q, setQ] = useState('')
  const [sesiones, setSesiones] = useState(null)
  const [cerrar, setCerrar] = useState(null)
  const [procesando, setProcesando] = useState(false)
  const [errorCarga, setErrorCarga] = useState(null)

  const cargar = useCallback(async (texto) => {
    setErrorCarga(null)
    try {
      const { data } = await api.get('seguridad/sesiones', { params: texto ? { q: texto } : {} })
      setSesiones(data.data)
    } catch (error) {
      setErrorCarga(mensajeError(error, 'No se pudieron cargar las sesiones.'))
    }
  }, [])

  useEffect(() => {
    const t = setTimeout(() => cargar(q.trim()), 350)
    return () => clearTimeout(t)
  }, [q, cargar])

  const confirmarCierre = async () => {
    setProcesando(true)
    try {
      const { data } = await api.delete(`seguridad/sesiones/${cerrar.id}`)
      toast.success(data.message)
      setCerrar(null)
      cargar(q.trim())
    } catch (error) {
      notificarError(error)
    } finally {
      setProcesando(false)
    }
  }

  return (
    <>
      <div className="relative mb-3 max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre, usuario o IP" aria-label="Buscar sesiones"
          className={`${claseControl()} pl-9`} />
      </div>
      {errorCarga ? <ErrorCarga mensaje={errorCarga} onReintentar={() => cargar(q.trim())} /> : !sesiones ? <Cargando /> : sesiones.length === 0 ? (
        <EstadoVacio titulo="No hay sesiones abiertas" icono={MonitorSmartphone} />
      ) : (
        <div className="-mx-4 overflow-x-auto sm:-mx-5">
          <table className={`${claseTabla} min-w-[860px]`}>
            <thead className={claseCabecera}>
              <tr>
                <th className={th}>Persona</th>
                <th className={th}>Perfil</th>
                <th className={th}>Dispositivo</th>
                <th className={th}>Inicio</th>
                <th className={th}>Última actividad</th>
                <th className={th}>Vence</th>
                <th className={`${th} text-right`}>Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {sesiones.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                  <td className={td}>
                    <div className="font-medium text-slate-800 dark:text-slate-100">{s.usuario}</div>
                    <div className="text-slate-500">{s.username}</div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {s.es_actual && <Insignia tono="exito">Su sesión actual</Insignia>}
                      {s.recordar && <Insignia>Recordarme</Insignia>}
                      {s.soporte_por && <Insignia tono="aviso" icono={UserCog}>Soporte: {s.soporte_por}</Insignia>}
                    </div>
                  </td>
                  <td className={`${td} text-slate-600 dark:text-slate-300`}>{s.rol || '-'}</td>
                  <td className={td}>
                    <div className="text-slate-700 dark:text-slate-200" title={s.user_agent || ''}>{s.navegador || 'Desconocido'}</div>
                    <div className="text-slate-400">{s.ip || '-'}</div>
                  </td>
                  <td className={`${td} whitespace-nowrap text-slate-500`}>{formatearFechaHora(s.inicio)}</td>
                  <td className={`${td} whitespace-nowrap text-slate-500`}>{s.ultimo_uso ? formatearFechaHora(s.ultimo_uso) : '-'}</td>
                  <td className={`${td} whitespace-nowrap text-slate-500`}>{s.expira ? formatearFechaHora(s.expira) : '-'}</td>
                  <td className={`${td} text-right`}>
                    {puede('seguridad', 'editar') && !s.es_actual && (
                      <BotonIcono icono={LogOut} titulo="Cerrar esta sesión" tono="peligro" onClick={() => setCerrar(s)} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ConfirmDialog
        abierto={!!cerrar}
        titulo="Cerrar sesión"
        mensaje={<><p className="mb-1 font-medium">{cerrar?.usuario}</p><p>{cerrar?.navegador} · IP {cerrar?.ip}. La persona deberá iniciar sesión nuevamente en ese dispositivo y recibirá un aviso.</p></>}
        textoConfirmar="Cerrar sesión"
        tono="peligro"
        cargando={procesando}
        onConfirmar={confirmarCierre}
        onCancelar={() => setCerrar(null)}
      />
    </>
  )
}

function PestanaBloqueos() {
  const { puede } = useAuth()
  const [cuentas, setCuentas] = useState(null)
  const [desbloquear, setDesbloquear] = useState(null)
  const [procesando, setProcesando] = useState(false)
  const [errorCarga, setErrorCarga] = useState(null)

  const cargar = useCallback(async () => {
    setErrorCarga(null)
    try {
      const { data } = await api.get('seguridad/bloqueos')
      setCuentas(data.data)
    } catch (error) {
      setErrorCarga(mensajeError(error, 'No se pudieron cargar las cuentas bloqueadas.'))
    }
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  const confirmar = async () => {
    setProcesando(true)
    try {
      const { data } = await api.post(`seguridad/bloqueos/${desbloquear.id}/desbloquear`)
      toast.success(data.message)
      setDesbloquear(null)
      cargar()
    } catch (error) {
      notificarError(error)
      cargar()
    } finally {
      setProcesando(false)
    }
  }

  return (
    <>
      <div className="mb-3 flex justify-end">
        <Boton variante="secundario" tamano="sm" icono={RefreshCw} onClick={cargar}>Actualizar</Boton>
      </div>
      {errorCarga ? <ErrorCarga mensaje={errorCarga} onReintentar={cargar} /> : !cuentas ? <Cargando /> : cuentas.length === 0 ? (
        <EstadoVacio titulo="No hay cuentas bloqueadas" descripcion="Las cuentas se bloquean solas al superar los intentos fallidos permitidos." icono={Unlock} />
      ) : (
        <div className="-mx-4 overflow-x-auto sm:-mx-5">
          <table className={`${claseTabla} min-w-[620px]`}>
            <thead className={claseCabecera}>
              <tr>
                <th className={th}>Persona</th>
                <th className={th}>Bloqueada hasta</th>
                <th className={th}>IP del último intento</th>
                <th className={`${th} text-right`}>Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {cuentas.map((c) => (
                <tr key={c.id}>
                  <td className={td}>
                    <div className="font-medium text-slate-800 dark:text-slate-100">{c.nombre}</div>
                    <div className="text-slate-500">{c.username}{c.email ? ` · ${c.email}` : ''}</div>
                  </td>
                  <td className={`${td} whitespace-nowrap text-slate-600 dark:text-slate-300`}>{formatearFechaHora(c.bloqueado_hasta)}</td>
                  <td className={`${td} text-slate-500`}>{c.ultimo_intento || '-'}</td>
                  <td className={`${td} text-right`}>
                    {puede('seguridad', 'editar') && <Boton variante="secundario" tamano="sm" icono={Unlock} onClick={() => setDesbloquear(c)}>Desbloquear</Boton>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ConfirmDialog
        abierto={!!desbloquear}
        titulo="Desbloquear cuenta"
        mensaje={<><p className="mb-1 font-medium">{desbloquear?.nombre}</p><p>La persona podrá volver a ingresar de inmediato.</p></>}
        textoConfirmar="Desbloquear"
        cargando={procesando}
        onConfirmar={confirmar}
        onCancelar={() => setDesbloquear(null)}
      />
    </>
  )
}

function PestanaIntentos({ onBloquearIp }) {
  const { puede } = useAuth()
  const listado = useListado('seguridad/intentos', { q: '', resultado: '', ip: '' }, 15)
  const porIp = listado.respuesta?.por_ip || []
  const recientes = listado.respuesta?.recientes

  return (
    <div className="space-y-5">
      <section>
        <h2 className="mb-1 text-xs font-semibold text-slate-700 dark:text-slate-200">Intentos fallidos por IP (últimos 7 días)</h2>
        <p className="mb-3 text-xs text-slate-500">Muchos intentos desde una misma IP, con distintos usuarios, suelen indicar que alguien prueba contraseñas.</p>
        {listado.error && !listado.respuesta ? <ErrorCarga mensaje={listado.error} onReintentar={listado.recargar} />
          : !listado.respuesta ? <Cargando /> : porIp.length === 0 ? (
          <EstadoVacio titulo="Sin intentos fallidos en los últimos 7 días" icono={ShieldCheck} />
        ) : (
          <div className="-mx-4 overflow-x-auto sm:-mx-5">
            <table className={`${claseTabla} min-w-[620px]`}>
              <thead className={claseCabecera}>
                <tr>
                  <th className={th}>IP</th>
                  <th className={th}>Intentos fallidos</th>
                  <th className={th}>Usuarios probados</th>
                  <th className={th}>Último</th>
                  <th className={`${th} text-right`}>Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {porIp.map((f) => (
                  <tr key={f.ip}>
                    <td className={td}>
                      <button type="button" onClick={() => listado.cambiarFiltro('ip', f.ip)} className="font-mono text-primario hover:underline">{f.ip}</button>
                      <div className="mt-1 flex gap-1">
                        {f.es_mia && <Insignia>Su conexión</Insignia>}
                        {f.bloqueada && <Insignia tono="peligro" icono={Ban}>Bloqueada</Insignia>}
                      </div>
                    </td>
                    <td className={`${td} font-semibold text-slate-700 dark:text-slate-200`}>{f.total}</td>
                    <td className={`${td} text-slate-600 dark:text-slate-300`}>{f.usuarios}</td>
                    <td className={`${td} whitespace-nowrap text-slate-500`}>{formatearFechaHora(f.ultimo)}</td>
                    <td className={`${td} text-right`}>
                      {puede('seguridad', 'crear') && !f.bloqueada && !f.es_mia && (
                        <Boton variante="secundario" tamano="sm" icono={Ban} onClick={() => onBloquearIp(f.ip)}>Bloquear IP</Boton>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="border-t border-slate-100 pt-4 dark:border-slate-800">
        <h2 className="mb-3 text-xs font-semibold text-slate-700 dark:text-slate-200">Registro de intentos</h2>
        <div className="mb-3 grid gap-2 sm:grid-cols-[1fr_180px_180px]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input value={listado.filtros.q} onChange={(e) => listado.cambiarFiltro('q', e.target.value)} placeholder="Buscar por usuario escrito"
              aria-label="Buscar intentos" className={`${claseControl()} pl-9`} />
          </div>
          <select value={listado.filtros.resultado} onChange={(e) => listado.cambiarFiltro('resultado', e.target.value)} aria-label="Resultado" className={claseControl()}>
            <option value="">Todos</option>
            <option value="fallidos">Fallidos</option>
            <option value="exitosos">Exitosos</option>
          </select>
          {listado.filtros.ip ? (
            <Boton variante="secundario" onClick={() => listado.cambiarFiltro('ip', '')}>Quitar filtro IP {listado.filtros.ip}</Boton>
          ) : <span />}
        </div>
        {recientes && recientes.data.length === 0 ? (
          <EstadoVacio titulo="No hay intentos con esos filtros" />
        ) : recientes && (
          <div className={`-mx-4 overflow-x-auto sm:-mx-5 ${listado.cargando ? 'opacity-60' : ''}`}>
            <table className={`${claseTabla} min-w-[700px]`}>
              <thead className={claseCabecera}>
                <tr>
                  <th className={th}>Fecha</th>
                  <th className={th}>Usuario escrito</th>
                  <th className={th}>Resultado</th>
                  <th className={th}>IP</th>
                  <th className={th}>Dispositivo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {recientes.data.map((i) => (
                  <tr key={i.id}>
                    <td className={`${td} whitespace-nowrap text-slate-500`}>{formatearFechaHora(i.fecha)}</td>
                    <td className={`${td} text-slate-700 dark:text-slate-200`}>{i.usuario}</td>
                    <td className={td}>
                      {i.exitoso ? <Insignia tono="exito">Ingresó</Insignia> : <Insignia tono="peligro">{i.motivo || 'Fallido'}</Insignia>}
                    </td>
                    <td className={`${td} font-mono text-slate-500`}>{i.ip}</td>
                    <td className={`${td} text-slate-500`}>{i.navegador || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {recientes && (
          <div className="-mx-4 sm:-mx-5">
            <Paginador pagina={recientes} onCambiar={listado.setPagina} onPorPagina={listado.setPorPagina} />
          </div>
        )}
      </section>
    </div>
  )
}

/** Alta de un bloqueo de IP. */
function ModalBloquearIp({ abierto, ipInicial, onCerrar, onGuardado }) {
  const [datos, setDatos] = useState({ ip: '', motivo: '', hasta: '' })
  const [errores, setErrores] = useState({})
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (abierto) {
      setDatos({ ip: ipInicial || '', motivo: '', hasta: '' })
      setErrores({})
    }
  }, [abierto, ipInicial])

  const cambiar = (campo) => (e) => {
    setDatos((d) => ({ ...d, [campo]: e.target.value }))
    setErrores((x) => ({ ...x, [campo]: undefined }))
  }

  const enviar = async (e) => {
    e.preventDefault()
    setGuardando(true)
    try {
      const { data } = await api.post('seguridad/ips', { ...datos, hasta: datos.hasta || null })
      toast.success(data.message)
      onGuardado()
    } catch (error) {
      setErrores(erroresDeCampos(error))
      if (!Object.keys(erroresDeCampos(error)).length) notificarError(error, 'No se pudo bloquear la IP.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Bloquear IP"
      descripcion="Desde esa conexión no se podrá usar el sistema, ni siquiera el inicio de sesión."
      icono={Ban}
      bloquearCierre={guardando}
      pie={(
        <>
          <Boton variante="secundario" onClick={onCerrar} disabled={guardando}>Cancelar</Boton>
          <Boton type="submit" form="form-bloquear-ip" variante="peligro" icono={Ban} cargando={guardando}>Bloquear</Boton>
        </>
      )}
    >
      <form id="form-bloquear-ip" onSubmit={enviar} noValidate className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="IP" htmlFor="ip-ip" requerido error={errores.ip}>
          <input id="ip-ip" value={datos.ip} onChange={cambiar('ip')} placeholder="190.12.34.56" className={`${claseControl(errores.ip)} font-mono`} />
        </Campo>
        <Campo etiqueta="Bloquear hasta" htmlFor="ip-hasta" error={errores.hasta} ayuda="Vacío = sin fecha de fin.">
          <input id="ip-hasta" type="datetime-local" value={datos.hasta} onChange={cambiar('hasta')} className={claseControl(errores.hasta)} />
        </Campo>
        <Campo etiqueta="Motivo" htmlFor="ip-motivo" requerido error={errores.motivo} className="sm:col-span-2">
          <textarea id="ip-motivo" rows={2} maxLength={300} value={datos.motivo} onChange={cambiar('motivo')}
            className={`${claseControl(errores.motivo)} h-auto py-2`} />
        </Campo>
      </form>
    </Modal>
  )
}

function PestanaIps({ recarga, onNueva }) {
  const { puede } = useAuth()
  const [historial, setHistorial] = useState(false)
  const [datos, setDatos] = useState(null)
  const [quitar, setQuitar] = useState(null)
  const [procesando, setProcesando] = useState(false)
  const [errorCarga, setErrorCarga] = useState(null)

  const cargar = useCallback(async () => {
    setErrorCarga(null)
    try {
      const { data } = await api.get('seguridad/ips', { params: historial ? { historial: 1 } : {} })
      setDatos(data)
    } catch (error) {
      setErrorCarga(mensajeError(error, 'No se pudieron cargar las IP bloqueadas.'))
    }
  }, [historial])

  useEffect(() => {
    cargar()
  }, [cargar, recarga])

  const confirmar = async () => {
    setProcesando(true)
    try {
      const { data } = await api.delete(`seguridad/ips/${quitar.id}`)
      toast.success(data.message)
      setQuitar(null)
      cargar()
    } catch (error) {
      notificarError(error)
    } finally {
      setProcesando(false)
    }
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Casilla id="ip-historial" etiqueta="Mostrar también los desbloqueos anteriores" checked={historial} onChange={setHistorial} />
        <div className="flex items-center gap-2">
          {datos && <span className="text-xs text-slate-400">Su IP: <span className="font-mono">{datos.mi_ip}</span></span>}
          {puede('seguridad', 'crear') && <Boton icono={Plus} onClick={() => onNueva('')}>Bloquear IP</Boton>}
        </div>
      </div>
      {errorCarga ? <ErrorCarga mensaje={errorCarga} onReintentar={cargar} /> : !datos ? <Cargando /> : datos.data.length === 0 ? (
        <EstadoVacio titulo="No hay IP bloqueadas" descripcion="Puede bloquear una IP desde aquí o desde Intentos de acceso." icono={Ban} />
      ) : (
        <div className="-mx-4 overflow-x-auto sm:-mx-5">
          <table className={`${claseTabla} min-w-[760px]`}>
            <thead className={claseCabecera}>
              <tr>
                <th className={th}>IP</th>
                <th className={th}>Motivo</th>
                <th className={th}>Hasta</th>
                <th className={th}>Bloqueada por</th>
                <th className={th}>Estado</th>
                <th className={`${th} text-right`}>Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {datos.data.map((b) => (
                <tr key={b.id}>
                  <td className={`${td} font-mono text-slate-700 dark:text-slate-200`}>{b.ip}</td>
                  <td className={`${td} max-w-xs text-slate-600 dark:text-slate-300`}>
                    {b.automatico && <Insignia tono="aviso">Automático</Insignia>} {b.motivo}
                  </td>
                  <td className={`${td} whitespace-nowrap text-slate-500`}>{b.hasta ? formatearFechaHora(b.hasta) : 'Sin fecha de fin'}</td>
                  <td className={`${td} text-slate-500`}>
                    {b.creado_por || (b.automatico ? 'Sistema' : '-')}
                    <div className="text-slate-400">{formatearFechaHora(b.creado)}</div>
                  </td>
                  <td className={td}>
                    {b.quitado ? (
                      <span className="text-slate-500">
                        <Insignia>Desbloqueada</Insignia>
                        <span className="mt-1 block text-slate-400">{b.quitado_por} · {formatearFechaHora(b.quitado)}</span>
                      </span>
                    ) : b.vigente ? <Insignia tono="peligro" icono={Ban}>Vigente</Insignia> : <Insignia>Vencida</Insignia>}
                  </td>
                  <td className={`${td} text-right`}>
                    {!b.quitado && puede('seguridad', 'eliminar') && (
                      <BotonIcono icono={ShieldX} titulo="Desbloquear IP" onClick={() => setQuitar(b)} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ConfirmDialog
        abierto={!!quitar}
        titulo="Desbloquear IP"
        mensaje={<><p className="mb-1 font-mono font-medium">{quitar?.ip}</p><p>Se podrá volver a usar el sistema desde esa conexión. El bloqueo queda en el historial.</p></>}
        textoConfirmar="Desbloquear"
        cargando={procesando}
        onConfirmar={confirmar}
        onCancelar={() => setQuitar(null)}
      />
    </>
  )
}

/** Administrador de seguridad (solo perfil administrador). */
export default function SeguridadPage() {
  const { e } = useSistema()
  const [parametros, setParametros] = useSearchParams()
  const pestana = PESTANAS.some(([c]) => c === parametros.get('pestana')) ? parametros.get('pestana') : 'politica'
  const [modalIp, setModalIp] = useState(null)
  const [recargaIps, setRecargaIps] = useState(0)

  const cambiarPestana = (clave) => setParametros(clave === 'politica' ? {} : { pestana: clave }, { replace: true })

  return (
    <>
      <PageHeader icono={ShieldCheck} titulo={e('menu.seguridad')} descripcion="Política de acceso, sesiones abiertas, bloqueos y verificación en dos pasos." />

      <div className="mb-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-slate-200 dark:border-slate-800" role="tablist">
        {PESTANAS.map(([clave, nombre, Icono]) => (
          <button
            key={clave}
            type="button"
            role="tab"
            aria-selected={pestana === clave}
            onClick={() => cambiarPestana(clave)}
            className={`-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-xs font-medium
              ${pestana === clave ? 'border-primario text-primario' : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-200'}`}
          >
            <Icono className="size-3.5" />
            {nombre}
          </button>
        ))}
      </div>

      <Tarjeta className="p-4 sm:p-5">
        {pestana === 'politica' && <PestanaPolitica />}
        {pestana === 'sesiones' && <PestanaSesiones />}
        {pestana === 'bloqueos' && <PestanaBloqueos />}
        {pestana === 'intentos' && <PestanaIntentos onBloquearIp={(ip) => setModalIp({ ip })} />}
        {pestana === 'ips' && <PestanaIps recarga={recargaIps} onNueva={(ip) => setModalIp({ ip })} />}
      </Tarjeta>

      <ModalBloquearIp
        abierto={!!modalIp}
        ipInicial={modalIp?.ip}
        onCerrar={() => setModalIp(null)}
        onGuardado={() => {
          setModalIp(null)
          setRecargaIps((n) => n + 1)
          if (pestana === 'intentos') cambiarPestana('ips')
        }}
      />
    </>
  )
}
