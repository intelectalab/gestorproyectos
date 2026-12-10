import { useNavigate, useSearchParams } from 'react-router'
import { ClipboardCheck, MessageSquare, Search, Star } from 'lucide-react'
import { claseControl } from '@/components/common/Campo'
import { Cargando, EstadoVacio, Tarjeta } from '@/components/common/Estados'
import Insignia from '@/components/common/Insignia'
import PageHeader from '@/components/common/PageHeader'
import Paginador from '@/components/common/Paginador'
import SelectBuscable from '@/components/common/SelectBuscable'
import { EstadoEntregable, Vencimiento } from '@/components/entregables/Comunes'
import { useSistema } from '@/context/SistemaContext'
import { formatearFecha, tiempoRelativo } from '@/utils/fechas'
import useListado from '@/utils/useListado'

/** Titulo y explicacion de la bandeja segun el rol activo. */
function textos(rol, e) {
  if (rol === 'jefe') return ['Por revisar', `Entregas que esperan su revisión y ${e('termino.consulta', 'plural').toLowerCase()} sin responder de sus proyectos.`]
  if (rol === 'consultor') return ['Mis tareas', `${e('termino.entregable', 'plural')} asignados a usted y ${e('termino.consulta', 'plural').toLowerCase()} de sus proyectos.`]
  return ['Seguimiento de entregables', `${e('termino.entregable', 'plural')} y ${e('termino.consulta', 'plural').toLowerCase()} de todos los proyectos.`]
}

export default function BandejaPage() {
  const navigate = useNavigate()
  const { e } = useSistema()
  const [parametros] = useSearchParams()
  const vistaInicial = ['por_atender', 'vencidos', 'todos'].includes(parametros.get('vista')) ? parametros.get('vista') : 'por_atender'
  const listado = useListado('entregables', { vista: vistaInicial, q: '', proyecto_id: '', tipo: '', estado: '' })
  const r = listado.respuesta
  const [titulo, descripcion] = textos(r?.rol, e)
  const f = listado.filtros
  const contadores = r?.contadores || {}

  const VISTAS = [
    ['por_atender', r?.rol === 'jefe' ? 'Por revisar' : 'Por atender', contadores.por_atender],
    ['vencidos', 'Vencidos', contadores.vencidos],
    ['todos', 'Todos'],
  ]

  return (
    <>
      <PageHeader icono={ClipboardCheck} titulo={r ? titulo : e('menu.entregables')} descripcion={r ? descripcion : undefined} />

      <div className="mb-3 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-slate-200 dark:border-slate-800" role="tablist">
        {VISTAS.map(([clave, nombre, cantidad]) => (
          <button key={clave} type="button" role="tab" aria-selected={f.vista === clave} onClick={() => listado.cambiarFiltro('vista', clave)}
            className={`-mb-px inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-xs font-medium ${f.vista === clave ? 'border-primario text-primario' : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-200'}`}>
            {nombre}
            {cantidad > 0 && (
              <span className={`rounded-full px-1.5 text-[11px] ${clave === 'vencidos' ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300' : 'bg-primario-suave text-primario'}`}>{cantidad}</span>
            )}
          </button>
        ))}
      </div>

      <Tarjeta>
        <div className="grid gap-2 border-b border-slate-100 p-3 sm:grid-cols-2 lg:grid-cols-[1fr_260px_150px_150px] dark:border-slate-800">
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input value={f.q} onChange={(ev) => listado.cambiarFiltro('q', ev.target.value)} placeholder={`Título, código o ${e('termino.proyecto').toLowerCase()}`}
              aria-label="Buscar" className={`${claseControl()} pl-9`} />
          </div>
          <SelectBuscable opciones={(r?.proyectos || []).map((p) => ({ valor: p.id, etiqueta: p.nombre }))} valor={f.proyecto_id}
            onChange={(v) => listado.cambiarFiltro('proyecto_id', v)} placeholder={`Todos los ${e('termino.proyecto', 'plural').toLowerCase()}`} permitirVacio />
          <select value={f.tipo} onChange={(ev) => listado.cambiarFiltro('tipo', ev.target.value)} aria-label="Tipo" className={claseControl()}>
            <option value="">Entregables y consultas</option>
            <option value="entregable">Solo {e('termino.entregable', 'plural').toLowerCase()}</option>
            <option value="consulta">Solo {e('termino.consulta', 'plural').toLowerCase()}</option>
          </select>
          <select value={f.estado} onChange={(ev) => listado.cambiarFiltro('estado', ev.target.value)} aria-label="Estado" className={claseControl()}>
            <option value="">Todos los estados</option>
            {(r?.estados || []).map((x) => <option key={x.valor} value={x.valor}>{x.nombre}</option>)}
          </select>
        </div>

        {listado.cargando && !r ? <Cargando /> : listado.datos.length === 0 ? (
          <EstadoVacio icono={ClipboardCheck} titulo={f.vista === 'por_atender' ? 'Nada pendiente por ahora' : 'No se encontraron registros'}
            descripcion={f.vista === 'por_atender' ? 'Cuando algo requiera su atención aparecerá aquí.' : 'Pruebe con otros filtros.'} />
        ) : (
          <>
            {/* Escritorio: tabla */}
            <div className={`hidden overflow-x-auto md:block ${listado.cargando ? 'opacity-60' : ''}`}>
              <table className="w-full min-w-[900px] text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-800/40">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">{e('termino.entregable')}</th>
                    <th className="px-4 py-2.5 font-medium">{e('termino.proyecto')} y {e('termino.fase').toLowerCase()}</th>
                    <th className="px-4 py-2.5 font-medium">Responsables</th>
                    <th className="px-4 py-2.5 font-medium">Fecha límite</th>
                    <th className="px-4 py-2.5 font-medium">Estado</th>
                    <th className="px-4 py-2.5 font-medium">Actividad</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {listado.datos.map((x) => (
                    <tr key={x.id} onClick={() => navigate(`/entregables/${x.id}`)} className="cursor-pointer hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-100">
                          {x.tipo === 'consulta' && <MessageSquare className="size-3.5 shrink-0 text-primario" aria-label="Consulta" />}
                          {x.titulo}
                          {x.obligatorio && x.tipo === 'entregable' && <Star className="size-3 shrink-0 text-amber-500" aria-label="Obligatorio" />}
                        </div>
                        <div className="text-slate-500">{x.tipo === 'consulta' ? e('termino.consulta') : x.tipo_entregable || e('termino.entregable')}{x.nota !== null && ` · Nota ${Number(x.nota).toFixed(2)}`}</div>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-mono text-slate-600 dark:text-slate-300">{x.proyecto?.codigo}</div>
                        <div className="max-w-xs truncate text-slate-500">{x.fase?.orden}. {x.fase?.nombre}</div>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{x.asignados.join(', ') || '—'}</td>
                      <td className="whitespace-nowrap px-4 py-2.5">
                        <div className="text-slate-600 dark:text-slate-300">{x.fecha_limite ? formatearFecha(x.fecha_limite) : '—'}</div>
                        <Vencimiento item={x} />
                      </td>
                      <td className="px-4 py-2.5"><EstadoEntregable item={x} /></td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-slate-500">
                        {x.mensajes > 0 ? <>{x.mensajes} mensaje{x.mensajes === 1 ? '' : 's'}
                          {x.sin_leer > 0 && <span className="ml-1.5 rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">{x.sin_leer} sin leer</span>}
                          <div className="text-slate-400">{tiempoRelativo(x.ultimo_mensaje_at)}</div></> : 'Sin mensajes'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Movil: tarjetas */}
            <ul className={`divide-y divide-slate-100 md:hidden dark:divide-slate-800 ${listado.cargando ? 'opacity-60' : ''}`}>
              {listado.datos.map((x) => (
                <li key={x.id}>
                  <button type="button" onClick={() => navigate(`/entregables/${x.id}`)} className="w-full px-4 py-3 text-left hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-medium text-slate-800 dark:text-slate-100">
                        {x.tipo === 'consulta' && <MessageSquare className="mr-1 inline size-3.5 text-primario" />}{x.titulo}
                      </span>
                      <EstadoEntregable item={x} />
                    </div>
                    <p className="text-xs text-slate-500">{x.proyecto?.codigo} · {x.fase?.nombre}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      {x.fecha_limite && <span className="text-xs text-slate-500">{formatearFecha(x.fecha_limite)}</span>}
                      <Vencimiento item={x} />
                      {x.mensajes > 0 && <Insignia>{x.mensajes} msj.</Insignia>}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        <Paginador pagina={r} onCambiar={listado.setPagina} onPorPagina={listado.setPorPagina} />
      </Tarjeta>
    </>
  )
}
