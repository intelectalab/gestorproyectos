import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ArrowLeft, BadgeCheck } from 'lucide-react'
import api from '@/api/axios'
import { Aviso, Cargando, EstadoVacio, Tarjeta } from '@/components/common/Estados'
import Insignia from '@/components/common/Insignia'
import { BarraAvance, faseActiva } from '@/components/proyectos/Comunes'
import { useSistema } from '@/context/SistemaContext'
import { mensajeError } from '@/utils/errores'
import { formatearFecha } from '@/utils/fechas'

function Dato({ titulo, children }) {
  if (!children) return null
  return (
    <div className="grid gap-0.5 sm:grid-cols-[160px_1fr] sm:gap-3">
      <dt className="text-xs text-slate-500">{titulo}</dt>
      <dd className="text-sm text-slate-800 dark:text-slate-100">{children}</dd>
    </div>
  )
}

/** Ficha publica de un proyecto (solo los campos que el administrador hizo visibles). */
export default function PortalProyectoPage() {
  const { codigo } = useParams()
  const { e } = useSistema()
  const [p, setP] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    setP(null)
    setError(null)
    api.get(`publico/portal/proyectos/${encodeURIComponent(codigo)}`).then(({ data }) => setP(data)).catch((err) => setError(mensajeError(err)))
  }, [codigo])


  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <Link to="/portal" className="mb-3 inline-flex items-center gap-1 text-xs text-slate-500 hover:text-primario"><ArrowLeft className="size-3.5" /> {e('termino.proyecto', 'plural')} publicados</Link>
      {error ? <EstadoVacio titulo={error} /> : !p ? <Cargando /> : (
        <>
          <div className="mb-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-slate-500">{p.codigo}</span>
              <Insignia tono={p.estado === 'culminado' ? 'exito' : 'primario'}>{p.estado_nombre}</Insignia>
            </div>
            <h1 className="mt-1 text-xl font-semibold text-slate-800 dark:text-slate-100">{p.titulo}</h1>
            {(p.entidad || p.categoria) && <p className="text-sm text-slate-500">{[p.entidad, p.categoria].filter(Boolean).join(' · ')}</p>}
          </div>

          {p.fases.length > 0 && (
            <div className="mb-4 grid overflow-hidden rounded-xl border border-slate-200 bg-white sm:auto-cols-fr sm:grid-flow-col dark:border-slate-800 dark:bg-slate-900">
              {p.fases.map((f) => (
                <div key={f.orden} className={`border-b border-slate-100 px-3 py-2.5 last:border-b-0 sm:border-b-0 sm:border-r sm:last:border-r-0 dark:border-slate-800 ${faseActiva(f) ? 'bg-primario-suave' : ''}`}>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{e('termino.fase')} {f.orden}</p>
                  <p className={`text-xs font-semibold ${faseActiva(f) ? 'text-primario' : 'text-slate-700 dark:text-slate-200'}`}>{f.nombre}</p>
                  <p className="text-xs text-slate-500">{f.estado === 'aprobada' ? 'Completada' : faseActiva(f) ? 'En curso' : 'Pendiente'}</p>
                </div>
              ))}
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
            <Tarjeta className="p-4">
              <h2 className="mb-3 text-sm font-semibold text-slate-800 dark:text-slate-100">Información pública</h2>
              <dl className="space-y-2.5">
                <Dato titulo={e('campo.resumen')}>{p.resumen}</Dato>
                <Dato titulo={e('termino.entidad')}>{p.entidad && `${p.entidad}${p.tipo_entidad ? ` (${p.tipo_entidad})` : ''}`}</Dato>
                <Dato titulo={e('campo.categoria')}>{p.categoria}</Dato>
                <Dato titulo="Periodo">{p.fecha_inicio && `${formatearFecha(p.fecha_inicio)} al ${formatearFecha(p.fecha_fin)}`}</Dato>
                <Dato titulo={`${e('termino.fase')} actual`}>{p.estado === 'culminado' ? 'Culminado' : p.fase_actual}</Dato>
                <Dato titulo="Equipo">{p.equipo.length > 0 && p.equipo.map((x) => `${x.nombre} (${x.cargo.toLowerCase()})`).join(', ')}</Dato>
              </dl>
              {p.resultados?.length > 0 && (
                <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <h2 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">{e('termino.resultado', 'plural')}</h2>
                  <ul className="space-y-2.5">
                    {p.resultados.map((r, i) => (
                      <li key={i} className="text-xs">
                        <p className="font-medium text-slate-800 dark:text-slate-100">
                          {r.enlace ? <a href={r.enlace} target="_blank" rel="noopener noreferrer" className="text-primario hover:underline">{r.titulo}</a> : r.titulo}
                        </p>
                        <p className="text-slate-500">{r.tipo} · {formatearFecha(r.fecha)}</p>
                        {r.descripcion && <p className="text-slate-600 dark:text-slate-300">{r.descripcion}</p>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Tarjeta>
            <div className="space-y-4">
              {p.avance !== null && (
                <Tarjeta className="p-4">
                  <h2 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">Avance</h2>
                  <BarraAvance valor={p.avance} />
                  <p className="mt-2 text-xs text-slate-400">Actualizado el {formatearFecha(p.actualizado)}</p>
                </Tarjeta>
              )}
              {p.constancia && (
                <Aviso tono="exito" icono={BadgeCheck} titulo="Proyecto culminado">
                  {e('termino.constancia')} <span className="font-mono">{p.constancia}</span>.{' '}
                  <Link to={`/portal/verificar?codigo=${p.constancia}`} className="font-semibold underline underline-offset-2">Verificar</Link>
                </Aviso>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
