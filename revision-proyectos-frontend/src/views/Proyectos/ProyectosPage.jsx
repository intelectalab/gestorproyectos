import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { FolderKanban, Globe, Plus, Search, ShieldAlert } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import { claseControl } from '@/components/common/Campo'
import { Cargando, EstadoVacio, Tarjeta } from '@/components/common/Estados'
import Insignia from '@/components/common/Insignia'
import PageHeader from '@/components/common/PageHeader'
import Paginador from '@/components/common/Paginador'
import SelectBuscable from '@/components/common/SelectBuscable'
import { BarraAvance, EstadoProyecto } from '@/components/proyectos/Comunes'
import { Semaforo } from '@/components/entregables/Comunes'
import { useAuth } from '@/context/AuthContext'
import { useSistema } from '@/context/SistemaContext'
import { notificarError } from '@/utils/errores'
import { formatearFecha } from '@/utils/fechas'
import useListado from '@/utils/useListado'

export default function ProyectosPage() {
  const navigate = useNavigate()
  const { puede, rolActivo, usuario } = useAuth()
  const { e } = useSistema()
  const veTodos = usuario?.es_superadmin || rolActivo?.slug === 'administrador'
  const listado = useListado('proyectos', { q: '', estado: '', tipo_proyecto_id: '', categoria_id: '', tipo_entidad_id: '', jefe_id: '', fase_orden: '', conflicto: '' })
  const [opciones, setOpciones] = useState(null)

  useEffect(() => {
    api.get('proyectos/opciones').then(({ data }) => setOpciones(data)).catch((err) => notificarError(err))
  }, [])

  const f = listado.filtros
  const opcionesDe = (lista, clave = 'id') => (lista || []).map((x) => ({ valor: x[clave] ?? x.valor, etiqueta: x.nombre }))

  return (
    <>
      <PageHeader
        icono={FolderKanban}
        titulo={veTodos ? e('menu.proyectos') : `Mis ${e('termino.proyecto', 'plural').toLowerCase()}`}
        descripcion={veTodos ? 'Todos los proyectos registrados.' : 'Proyectos en los que usted está asignado.'}
        acciones={puede('proyectos', 'crear') && veTodos && (
          <Boton icono={Plus} onClick={() => navigate('/proyectos/nuevo')}>Nuevo {e('termino.proyecto').toLowerCase()}</Boton>
        )}
      />

      <Tarjeta>
        <div className="grid gap-2 border-b border-slate-100 p-3 sm:grid-cols-2 lg:grid-cols-[1fr_150px_170px_160px_170px_170px] dark:border-slate-800">
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input value={f.q} onChange={(ev) => listado.cambiarFiltro('q', ev.target.value)} placeholder={`Código, título o ${e('termino.entidad').toLowerCase()}`}
              aria-label="Buscar proyectos" className={`${claseControl()} pl-9`} />
          </div>
          <select value={f.estado} onChange={(ev) => listado.cambiarFiltro('estado', ev.target.value)} aria-label="Estado" className={claseControl()}>
            <option value="">Todos los estados</option>
            {(opciones?.estados || []).map((x) => <option key={x.valor} value={x.valor}>{x.nombre}</option>)}
          </select>
          <SelectBuscable opciones={opcionesDe(opciones?.categorias)} valor={f.categoria_id} onChange={(v) => listado.cambiarFiltro('categoria_id', v)}
            placeholder="Todas las categorías" permitirVacio />
          <select value={f.tipo_proyecto_id} aria-label={e('termino.tipo_proyecto')} className={claseControl()}
            onChange={(ev) => { listado.cambiarFiltro('tipo_proyecto_id', ev.target.value); listado.cambiarFiltro('fase_orden', '') }}>
            <option value="">Todos los tipos</option>
            {(opciones?.tipos_proyecto || []).map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
          </select>
          <select value={f.fase_orden} onChange={(ev) => listado.cambiarFiltro('fase_orden', ev.target.value)} aria-label="Fase actual" className={claseControl()}
            disabled={!f.tipo_proyecto_id} title={f.tipo_proyecto_id ? '' : 'Elija primero el tipo de proyecto'}>
            <option value="">Todas las fases</option>
            {((opciones?.tipos_proyecto || []).find((x) => String(x.id) === String(f.tipo_proyecto_id))?.fases || [])
              .map((x) => <option key={x.orden} value={x.orden}>{x.orden}. {x.nombre}</option>)}
          </select>
          {veTodos ? (
            <SelectBuscable opciones={opcionesDe(opciones?.jefes)} valor={f.jefe_id} onChange={(v) => listado.cambiarFiltro('jefe_id', v)}
              placeholder={`Todos los ${e('rol.jefe', 'plural').toLowerCase()}`} permitirVacio />
          ) : <span className="hidden lg:block" />}
          {veTodos && (
            <label className="flex items-center gap-2 text-xs text-slate-600 sm:col-span-2 lg:col-span-6 dark:text-slate-300">
              <input type="checkbox" checked={f.conflicto === 'pendiente'} onChange={(ev) => listado.cambiarFiltro('conflicto', ev.target.checked ? 'pendiente' : '')}
                className="size-4 accent-[var(--primario)]" />
              Solo proyectos con {e('termino.conflicto').toLowerCase()} por atender
            </label>
          )}
        </div>

        {listado.cargando && !listado.respuesta ? (
          <Cargando />
        ) : listado.datos.length === 0 ? (
          <EstadoVacio icono={FolderKanban} titulo="No se encontraron proyectos"
            descripcion={veTodos ? 'Pruebe con otros filtros o registre un proyecto nuevo.' : 'Cuando le asignen un proyecto aparecerá aquí.'} />
        ) : (
          <div className={`overflow-x-auto ${listado.cargando ? 'opacity-60' : ''}`}>
            <table className="w-full min-w-[1040px] text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-800/40">
                <tr>
                  <th className="px-4 py-2.5 font-medium">{e('campo.codigo')}</th>
                  <th className="px-4 py-2.5 font-medium">{e('termino.proyecto')}</th>
                  <th className="px-4 py-2.5 font-medium">{e('termino.fase')}</th>
                  <th className="w-36 px-4 py-2.5 font-medium">Avance</th>
                  <th className="px-4 py-2.5 font-medium">{e('termino.semaforo')}</th>
                  <th className="px-4 py-2.5 font-medium">{e('cargo.jefe_principal')}</th>
                  <th className="px-4 py-2.5 font-medium">Periodo</th>
                  <th className="px-4 py-2.5 font-medium">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {listado.datos.map((p) => (
                  <tr key={p.id} onClick={() => navigate(`/proyectos/${p.id}`)} className="cursor-pointer hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-slate-600 dark:text-slate-300">{p.codigo}</td>
                    <td className="px-4 py-2.5">
                      <div className="max-w-md font-medium text-slate-800 dark:text-slate-100">{p.titulo}</div>
                      <div className="text-slate-500">{p.entidad}{p.categoria && ` · ${p.categoria}`}</div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {p.conflicto_pendiente && <Insignia tono="peligro" icono={ShieldAlert}>Conflicto por atender</Insignia>}
                        {p.declaraciones_pendientes > 0 && <Insignia tono="aviso">Declaración pendiente</Insignia>}
                        {p.publicado && <Insignia icono={Globe}>Público</Insignia>}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{p.fase_actual ? `${p.fase_actual.orden}. ${p.fase_actual.nombre}` : '—'}</td>
                    <td className="px-4 py-2.5"><BarraAvance valor={p.avance} /></td>
                    <td className="whitespace-nowrap px-4 py-2.5"><Semaforo valor={p.semaforo} /></td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{p.jefe_principal || <span className="text-slate-400">Sin asignar</span>}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-slate-500">
                      {p.fecha_inicio ? `${formatearFecha(p.fecha_inicio)} - ${formatearFecha(p.fecha_fin)}` : '—'}
                    </td>
                    <td className="px-4 py-2.5"><EstadoProyecto estado={p.estado} nombre={p.estado_nombre} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Paginador pagina={listado.respuesta} onCambiar={listado.setPagina} onPorPagina={listado.setPorPagina} />
      </Tarjeta>
    </>
  )
}
