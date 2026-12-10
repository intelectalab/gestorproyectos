import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { FolderSearch, Search } from 'lucide-react'
import api from '@/api/axios'
import { claseControl } from '@/components/common/Campo'
import { Cargando, EstadoVacio } from '@/components/common/Estados'
import Insignia from '@/components/common/Insignia'
import Paginador from '@/components/common/Paginador'
import { BarraAvance } from '@/components/proyectos/Comunes'
import { useSistema } from '@/context/SistemaContext'
import { formatearFecha } from '@/utils/fechas'
import useListado from '@/utils/useListado'

/** Portada del portal: buscador y tarjetas de proyectos publicados. */
export default function PortalInicioPage() {
  const { e } = useSistema()
  const listado = useListado('publico/portal/proyectos', { q: '', categoria_id: '', estado: '', anio: '' }, 12)
  const [opciones, setOpciones] = useState(null)
  const f = listado.filtros

  useEffect(() => {
    api.get('publico/portal/opciones').then(({ data }) => setOpciones(data)).catch(() => setOpciones({ categorias: [], anios: [] }))
  }, [])

  return (
    <>
      <section className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto max-w-6xl px-4 py-8">
          <h1 className="max-w-3xl text-xl font-semibold text-slate-800 sm:text-2xl dark:text-slate-100">{opciones?.titulo || ' '}</h1>
          {opciones?.descripcion && <p className="mt-2 max-w-3xl text-sm text-slate-600 dark:text-slate-300">{opciones.descripcion}</p>}
          <div className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_200px_170px_140px]">
            <div className="relative sm:col-span-2 lg:col-span-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <input value={f.q} onChange={(ev) => listado.cambiarFiltro('q', ev.target.value)} placeholder={`Código, título o ${e('termino.entidad').toLowerCase()}`}
                aria-label="Buscar proyectos" className={`${claseControl()} pl-9`} />
            </div>
            <select value={f.categoria_id} onChange={(ev) => listado.cambiarFiltro('categoria_id', ev.target.value)} aria-label="Categoría" className={claseControl()}>
              <option value="">Todas las categorías</option>
              {(opciones?.categorias || []).map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
            <select value={f.estado} onChange={(ev) => listado.cambiarFiltro('estado', ev.target.value)} aria-label="Estado" className={claseControl()}>
              <option value="">Todos los estados</option>
              <option value="en_ejecucion">En ejecución</option>
              <option value="culminado">Culminado</option>
            </select>
            <select value={f.anio} onChange={(ev) => listado.cambiarFiltro('anio', ev.target.value)} aria-label="Año de inicio" className={claseControl()}>
              <option value="">Todos los años</option>
              {(opciones?.anios || []).map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-6">
        <p className="mb-3 text-xs text-slate-500">{listado.respuesta ? `${listado.respuesta.total} proyecto(s) publicados` : ' '}</p>
        {listado.cargando && !listado.respuesta ? <Cargando /> : listado.datos.length === 0 ? (
          <EstadoVacio icono={FolderSearch} titulo="No hay proyectos que coincidan con la búsqueda" />
        ) : (
          <div className={`grid gap-4 sm:grid-cols-2 lg:grid-cols-3 ${listado.cargando ? 'opacity-60' : ''}`}>
            {listado.datos.map((p) => (
              <Link key={p.codigo} to={`/portal/proyectos/${p.codigo}`}
                className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-primario-borde dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-slate-500">{p.codigo}</span>
                  <Insignia tono={p.estado === 'culminado' ? 'exito' : 'primario'}>{p.estado_nombre}</Insignia>
                </div>
                <h2 className="text-sm font-semibold leading-snug text-slate-800 dark:text-slate-100">{p.titulo}</h2>
                {(p.entidad || p.categoria) && <p className="text-xs text-slate-500">{[p.entidad, p.categoria].filter(Boolean).join(' · ')}</p>}
                {p.resumen && <p className="line-clamp-3 text-xs text-slate-600 dark:text-slate-300">{p.resumen}</p>}
                <div className="mt-auto space-y-1.5 pt-1">
                  {(p.fase_actual || p.fecha_inicio) && (
                    <p className="flex flex-wrap justify-between gap-2 text-xs text-slate-500">
                      {p.fase_actual && <span>{e('termino.fase')}: <b className="font-medium text-slate-700 dark:text-slate-200">{p.fase_actual}</b></span>}
                      {p.fecha_inicio && <span>{formatearFecha(p.fecha_inicio)} - {formatearFecha(p.fecha_fin)}</span>}
                    </p>
                  )}
                  {p.avance !== null && <BarraAvance valor={p.avance} />}
                </div>
              </Link>
            ))}
          </div>
        )}
        <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <Paginador pagina={listado.respuesta} onCambiar={listado.setPagina} />
        </div>
      </div>
    </>
  )
}
