import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import toast from 'react-hot-toast'
import { Bell, CheckCheck, Mail, Save, X } from 'lucide-react'
import api from '@/api/axios'
import Boton, { BotonIcono } from '@/components/common/Boton'
import { claseControl } from '@/components/common/Campo'
import { Aviso, Cargando, EstadoVacio, Tarjeta } from '@/components/common/Estados'
import PageHeader from '@/components/common/PageHeader'
import Paginador from '@/components/common/Paginador'
import { ItemNotificacion } from '@/components/notificaciones/Comunes'
import { useSistema } from '@/context/SistemaContext'
import { notificarError } from '@/utils/errores'
import useListado from '@/utils/useListado'

/** Todas las notificaciones de la persona y sus preferencias de correo. */
export default function NotificacionesPage() {
  const { e } = useSistema()
  const [parametros, setParametros] = useSearchParams()
  const pestana = parametros.get('pestana') === 'preferencias' ? 'preferencias' : 'lista'

  return (
    <>
      <PageHeader icono={Bell} titulo={e('menu.notificaciones')} descripcion="Avisos de sus proyectos. Elija cuáles quiere recibir también por correo." />
      <div className="mb-3 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-slate-200 dark:border-slate-800" role="tablist">
        {[['lista', 'Notificaciones'], ['preferencias', 'Preferencias de correo']].map(([clave, nombre]) => (
          <button key={clave} type="button" role="tab" aria-selected={pestana === clave}
            onClick={() => setParametros(clave === 'lista' ? {} : { pestana: clave }, { replace: true })}
            className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-xs font-medium ${pestana === clave ? 'border-primario text-primario' : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-200'}`}>
            {nombre}
          </button>
        ))}
      </div>
      {pestana === 'lista' ? <Lista /> : <Preferencias />}
    </>
  )
}

function Lista() {
  const navigate = useNavigate()
  const listado = useListado('notificaciones', { estado: '', tipo: '' }, 20)
  const f = listado.filtros
  const r = listado.respuesta

  const abrir = async (n) => {
    if (!n.leida) {
      try { await api.post(`notificaciones/${n.id}/leer`) } catch { /* igual se navega */ }
    }
    if (n.url) navigate(n.url)
    else listado.recargar()
  }

  const quitar = async (n) => {
    try {
      await api.delete(`notificaciones/${n.id}`)
      listado.recargar()
    } catch (error) {
      notificarError(error)
    }
  }

  const leerTodas = async () => {
    try {
      const { data } = await api.post('notificaciones/leer-todas')
      toast.success(data.message)
      listado.recargar()
    } catch (error) {
      notificarError(error)
    }
  }

  return (
    <Tarjeta>
      <div className="flex flex-col gap-2 border-b border-slate-100 p-3 sm:flex-row sm:items-center dark:border-slate-800">
        <select value={f.estado} onChange={(ev) => listado.cambiarFiltro('estado', ev.target.value)} aria-label="Estado" className={`${claseControl()} sm:w-48`}>
          <option value="">Todas</option>
          <option value="no_leidas">Sin leer</option>
        </select>
        <select value={f.tipo} onChange={(ev) => listado.cambiarFiltro('tipo', ev.target.value)} aria-label="Tipo" className={`${claseControl()} sm:w-72`}>
          <option value="">Todos los tipos</option>
          {(r?.tipos || []).map((t) => <option key={t.valor} value={t.valor}>{t.nombre}</option>)}
        </select>
        <span className="flex-1" />
        {r?.no_leidas > 0 && <Boton tamano="sm" variante="secundario" icono={CheckCheck} onClick={leerTodas}>Marcar todo como leído ({r.no_leidas})</Boton>}
      </div>
      {listado.cargando && !r ? <Cargando /> : listado.datos.length === 0 ? (
        <EstadoVacio icono={Bell} titulo={f.estado ? 'No tiene notificaciones sin leer' : 'No tiene notificaciones'} />
      ) : (
        <div className={`divide-y divide-slate-100 dark:divide-slate-800 ${listado.cargando ? 'opacity-60' : ''}`}>
          {listado.datos.map((n) => (
            <ItemNotificacion key={n.id} n={n} onAbrir={abrir}
              acciones={<BotonIcono icono={X} titulo="Quitar de la lista" onClick={() => quitar(n)} />} />
          ))}
        </div>
      )}
      <Paginador pagina={r} onCambiar={listado.setPagina} onPorPagina={listado.setPorPagina} opcionesPorPagina={[20, 50, 100]} />
    </Tarjeta>
  )
}

function Preferencias() {
  const [datos, setDatos] = useState(null)
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    api.get('notificaciones/preferencias').then(({ data }) => setDatos(data)).catch((error) => { notificarError(error); setDatos(false) })
  }, [])

  const cambiar = (tipo, valor) => setDatos((d) => ({ ...d, tipos: d.tipos.map((t) => (t.tipo === tipo ? { ...t, por_correo: valor } : t)) }))

  const guardar = async () => {
    setGuardando(true)
    try {
      const { data } = await api.put('notificaciones/preferencias', { preferencias: datos.tipos.map(({ tipo, por_correo }) => ({ tipo, por_correo })) })
      toast.success(data.message)
    } catch (error) {
      notificarError(error, 'No se pudieron guardar las preferencias.')
    } finally {
      setGuardando(false)
    }
  }

  if (datos === null) return <Cargando />
  if (datos === false) return <EstadoVacio titulo="No se pudieron cargar las preferencias" />
  const grupos = [...new Set(datos.tipos.map((t) => t.grupo))]

  return (
    <Tarjeta>
      <div className="flex flex-col gap-2 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
        <p className="text-xs text-slate-500">Dentro del sistema siempre verá todas las notificaciones. Aquí elige cuáles le llegan también por correo.</p>
        <Boton tamano="sm" icono={Save} cargando={guardando} onClick={guardar} className="shrink-0 whitespace-nowrap">Guardar preferencias</Boton>
      </div>
      {!datos.tiene_correo && <Aviso tono="aviso" className="m-4">Su cuenta no tiene correo registrado: no recibirá avisos por correo.</Aviso>}
      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {grupos.map((g) => (
          <section key={g} className="px-4 py-3">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">{g}</h3>
            <ul className="space-y-1">
              {datos.tipos.filter((t) => t.grupo === g).map((t) => (
                <li key={t.tipo}>
                  <label htmlFor={`pref-${t.tipo}`} className="flex cursor-pointer items-center justify-between gap-3 rounded-md px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <span className="text-xs text-slate-700 dark:text-slate-200">{t.nombre}</span>
                    <span className="inline-flex items-center gap-2 text-xs text-slate-500">
                      <Mail className={`size-3.5 ${t.por_correo ? 'text-primario' : 'text-slate-300'}`} />
                      <input id={`pref-${t.tipo}`} type="checkbox" role="switch" checked={t.por_correo} onChange={(ev) => cambiar(t.tipo, ev.target.checked)}
                        className="size-4 accent-[var(--primario)]" aria-label={`Recibir por correo: ${t.nombre}`} />
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Tarjeta>
  )
}
