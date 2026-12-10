import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { AlertTriangle, ArrowRight, BadgeCheck, ClipboardCheck, Diamond, Handshake, LayoutDashboard, Plus, ShieldCheck } from 'lucide-react'
import api from '@/api/axios'
import AlertasPanel from '@/components/asistente/AlertasPanel'
import Boton from '@/components/common/Boton'
import { Aviso, Cargando, EstadoVacio, Tarjeta } from '@/components/common/Estados'
import Insignia from '@/components/common/Insignia'
import PageHeader from '@/components/common/PageHeader'
import { EstadoEntregable, Semaforo, Vencimiento } from '@/components/entregables/Comunes'
import { BarraAvance, InsigniaConformidad } from '@/components/proyectos/Comunes'
import { useAuth } from '@/context/AuthContext'
import { useSistema } from '@/context/SistemaContext'
import { notificarError } from '@/utils/errores'
import { formatearFecha, saludo, tiempoRelativo } from '@/utils/fechas'

const TONO_KPI = { normal: 'text-slate-800 dark:text-slate-100', peligro: 'text-red-600 dark:text-red-400', aviso: 'text-amber-600 dark:text-amber-400', info: 'text-primario', exito: 'text-emerald-600 dark:text-emerald-400' }
const TONO_ACT = { completada: 'exito', atrasada: 'peligro', en_riesgo: 'aviso', en_curso: 'primario', por_iniciar: 'neutro' }

function Kpi({ titulo, valor, nota, tono = 'normal', a }) {
  const contenido = (
    <>
      <p className="text-xs text-slate-500">{titulo}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${TONO_KPI[tono]}`}>{valor}</p>
      {nota && <p className="text-xs text-slate-400">{nota}</p>}
    </>
  )
  return a
    ? <Link to={a} className="block rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-primario-borde dark:border-slate-800 dark:bg-slate-900">{contenido}</Link>
    : <Tarjeta className="p-4">{contenido}</Tarjeta>
}

function Seccion({ titulo, enlace, textoEnlace = 'Ver todo', children, className = '' }) {
  return (
    <Tarjeta className={className}>
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
        <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{titulo}</h2>
        {enlace && <Link to={enlace} className="inline-flex items-center gap-1 text-xs text-primario hover:underline">{textoEnlace} <ArrowRight className="size-3" /></Link>}
      </div>
      {children}
    </Tarjeta>
  )
}

/** Barras horizontales simples (cantidades enteras). */
function Barras({ datos }) {
  const max = Math.max(1, ...datos.map((d) => d.total))
  if (datos.length === 0) return <p className="px-4 py-6 text-center text-xs text-slate-400">Sin datos.</p>
  return (
    <ul className="space-y-2 px-4 py-3">
      {datos.map((d) => (
        <li key={d.nombre} className="grid grid-cols-[minmax(0,9rem)_1fr_2rem] items-center gap-2 text-xs">
          <span className="truncate text-slate-600 dark:text-slate-300" title={d.nombre}>{d.nombre}</span>
          <span className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <span className="block h-full rounded-full bg-primario" style={{ width: `${(d.total / max) * 100}%` }} />
          </span>
          <span className="text-right font-semibold tabular-nums text-slate-700 dark:text-slate-200">{d.total}</span>
        </li>
      ))}
    </ul>
  )
}

function ListaProyectos({ proyectos, vacio }) {
  const { e } = useSistema()
  if (proyectos.length === 0) return <EstadoVacio titulo={vacio} />
  return (
    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
      {proyectos.map((p) => (
        <li key={p.id}>
          <Link to={`/proyectos/${p.id}`} className="flex gap-3 px-4 py-3 hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
            <span className="pt-0.5"><Semaforo valor={p.semaforo} conTexto={false} /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-mono text-xs text-slate-500">{p.codigo}</span>
              <span className="block truncate text-xs font-medium text-slate-800 dark:text-slate-100">{p.titulo}</span>
              <span className="block text-xs text-slate-500">{p.fase ? `${e('termino.fase')}: ${p.fase}` : p.estado_nombre}{p.jefe && ` · ${p.jefe}`}</span>
              <span className="mt-1 block max-w-xs"><BarraAvance valor={p.avance} /></span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

function ProximasActividades({ actividades }) {
  if (actividades.length === 0) return <p className="px-4 py-6 text-center text-xs text-slate-400">Sin actividades en los próximos días.</p>
  return (
    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
      {actividades.map((a) => (
        <li key={a.id}>
          <Link to={`/proyectos/${a.proyecto_id}?pestana=cronograma`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1 text-xs font-medium text-slate-800 dark:text-slate-100">
                {a.es_hito && <Diamond className="size-3 shrink-0 fill-amber-500 text-amber-500" aria-label="Hito" />}
                <span className="truncate">{a.nombre}</span>
              </span>
              <span className="block text-xs text-slate-500">{a.proyecto} · {a.es_hito ? formatearFecha(a.fecha_inicio) : `${formatearFecha(a.fecha_inicio)} - ${formatearFecha(a.fecha_fin)}`} · {a.avance} %</span>
            </span>
            <Insignia tono={TONO_ACT[a.estado]}>{a.estado_nombre}</Insignia>
          </Link>
        </li>
      ))}
    </ul>
  )
}

function PanelAdministrador({ d }) {
  const navigate = useNavigate()
  const { puede } = useAuth()
  const { e } = useSistema()
  const k = d.kpis
  return (
    <>
      {puede('proyectos', 'crear') && (
        <div className="-mt-2 mb-4 flex justify-end"><Boton icono={Plus} onClick={() => navigate('/proyectos/nuevo')}>Nuevo {e('termino.proyecto').toLowerCase()}</Boton></div>
      )}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi titulo="Proyectos en ejecución" valor={k.en_ejecucion} nota={`de ${k.total} registrados`} a="/proyectos" />
        <Kpi titulo="Proyectos atrasados" valor={k.rojo} tono={k.rojo ? 'peligro' : 'normal'} nota={`${k.ambar} en riesgo (ámbar)`} />
        <Kpi titulo={`${e('termino.entregable', 'plural')} vencidos`} valor={k.vencidos} tono={k.vencidos ? 'aviso' : 'normal'} nota="obligatorios sin completar" a="/entregables" />
        <Kpi titulo="Usuarios activos" valor={k.usuarios_activos} nota={k.bloqueados ? `${k.bloqueados} cuenta(s) bloqueada(s)` : 'ninguna bloqueada'} a="/usuarios" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] [&>*]:min-w-0">
        <Seccion titulo="Proyectos que requieren atención" enlace="/proyectos">
          <ListaProyectos proyectos={d.proyectos_riesgo} vacio="Ningún proyecto en riesgo: todos están en verde." />
        </Seccion>
        <div className="space-y-4">
          <Seccion titulo={`Proyectos en curso por ${e('termino.fase').toLowerCase()}`}><Barras datos={d.por_fase} /></Seccion>
          <Seccion titulo={`Carga por ${e('rol.jefe').toLowerCase()}`}><Barras datos={d.carga_jefes} /></Seccion>
        </div>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <Seccion titulo="Alertas">
          {d.alertas.length === 0 ? <p className="px-4 py-6 text-center text-xs text-slate-400">Sin alertas.</p> : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {d.alertas.map((a, i) => (
                <li key={i} className="flex items-start gap-2 px-4 py-2.5 text-xs">
                  <AlertTriangle className={`mt-0.5 size-3.5 shrink-0 ${a.tono === 'peligro' ? 'text-red-500' : 'text-amber-500'}`} />
                  {a.url ? <Link to={a.url} className="text-slate-700 hover:text-primario hover:underline dark:text-slate-200">{a.texto}</Link> : <span className="text-slate-700 dark:text-slate-200">{a.texto}</span>}
                </li>
              ))}
            </ul>
          )}
        </Seccion>
        <Seccion titulo="Actividad reciente" enlace={puede('actividad') ? '/historial-actividad' : undefined} textoEnlace="Historial completo">
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {d.actividad.map((r, i) => (
              <li key={i} className="flex gap-3 px-4 py-2.5 text-xs">
                <span className="min-w-0 flex-1 text-slate-700 dark:text-slate-200"><span className="font-medium">{r.usuario}</span> · {r.descripcion}</span>
                <span className="shrink-0 text-slate-400">{tiempoRelativo(r.fecha)}</span>
              </li>
            ))}
          </ul>
        </Seccion>
      </div>
    </>
  )
}

function PanelJefe({ d }) {
  const { e } = useSistema()
  const k = d.kpis
  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi titulo={`Mis ${e('termino.proyecto', 'plural').toLowerCase()}`} valor={k.proyectos} nota="en ejecución" a="/proyectos" />
        <Kpi titulo="Por revisar" valor={k.por_revisar} tono={k.por_revisar ? 'info' : 'normal'} nota={`entregas de ${e('rol.consultor', 'plural').toLowerCase()}`} a="/entregables" />
        <Kpi titulo="Observados" valor={k.observados} tono={k.observados ? 'aviso' : 'normal'} nota="esperando corrección" />
        <Kpi titulo="Vencidos" valor={k.vencidos} tono={k.vencidos ? 'peligro' : 'normal'} nota="sin entregar" a="/entregables?vista=vencidos" />
      </div>
      {(k.consultas > 0 || k.reprogramaciones > 0 || k.lecturas > 0) && (
        <Aviso className="mb-4" icono={ClipboardCheck} titulo="También tiene pendiente">
          <ul className="mt-0.5 list-inside list-disc">
            {k.consultas > 0 && <li>{k.consultas} {e('termino.consulta', k.consultas === 1 ? 'singular' : 'plural').toLowerCase()} sin responder</li>}
            {k.reprogramaciones > 0 && <li>{k.reprogramaciones} pedido(s) de reprogramación del cronograma</li>}
            {k.lecturas > 0 && <li>{k.lecturas} lectura(s) de acta por confirmar</li>}
          </ul>
        </Aviso>
      )}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] [&>*]:min-w-0">
        <Seccion titulo="Bandeja de revisión" enlace="/entregables" textoEnlace="Ver bandeja">
          {d.por_revisar.length === 0 ? <EstadoVacio icono={ClipboardCheck} titulo="Nada por revisar" descripcion="Cuando un consultor entregue, aparecerá aquí." /> : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {d.por_revisar.map((x) => (
                <li key={x.id}>
                  <Link to={`/entregables/${x.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium text-slate-800 dark:text-slate-100">{x.titulo}</span>
                      <span className="block text-xs text-slate-500">{x.proyecto} · {x.asignados.join(', ')}</span>
                    </span>
                    <span className="shrink-0 text-xs text-slate-400">{tiempoRelativo(x.desde)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Seccion>
        <div className="space-y-4">
          <Seccion titulo={`Mis ${e('termino.proyecto', 'plural').toLowerCase()}`} enlace="/proyectos">
            <ListaProyectos proyectos={d.proyectos} vacio="No tiene proyectos en ejecución." />
          </Seccion>
          <Seccion titulo="Próximas actividades"><ProximasActividades actividades={d.proximas} /></Seccion>
        </div>
      </div>
    </>
  )
}

function PanelConsultor({ d }) {
  const { e } = useSistema()
  const k = d.kpis
  // Solo lo que el consultor aun debe entregar (como los avisos automaticos): lo que esta en revision ya lo entrego.
  const vencidas = d.tareas.filter((t) => ['pendiente', 'observado'].includes(t.estado) && t.dias_restantes !== null && t.dias_restantes < 0)
  return (
    <>
      {vencidas.length > 0 && (
        <Aviso tono="peligro" icono={AlertTriangle} className="mb-4" titulo={`Tiene ${vencidas.length} entregable(s) vencido(s)`}>
          {vencidas.map((t) => <span key={t.id} className="block">"{t.titulo}" venció el {formatearFecha(t.fecha_limite)}. Entréguelo o pida una nueva fecha a su {e('rol.jefe').toLowerCase()}.</span>)}
        </Aviso>
      )}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi titulo="Pendientes" valor={k.pendientes} nota="por entregar" a="/entregables" />
        <Kpi titulo="Observados" valor={k.observados} tono={k.observados ? 'aviso' : 'normal'} nota="requieren corrección" a="/entregables" />
        <Kpi titulo="En revisión" valor={k.revision} tono={k.revision ? 'info' : 'normal'} nota={`con el ${e('rol.jefe').toLowerCase()}`} />
        <Kpi titulo="Completados" valor={k.completados} tono="exito" nota="aprobados" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] [&>*]:min-w-0">
        <Seccion titulo="Mis tareas" enlace="/entregables">
          {d.tareas.length === 0 ? <EstadoVacio icono={ClipboardCheck} titulo="No tiene tareas pendientes" /> : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {d.tareas.map((t) => (
                <li key={t.id}>
                  <Link to={`/entregables/${t.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium text-slate-800 dark:text-slate-100">{t.titulo}</span>
                      <span className="block text-xs text-slate-500">{t.proyecto}{t.fecha_limite && ` · ${formatearFecha(t.fecha_limite)}`} <Vencimiento item={{ ...t, tipo: 'entregable' }} /></span>
                    </span>
                    <EstadoEntregable item={{ ...t, tipo: 'entregable' }} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Seccion>
        <div className="space-y-4">
          <Seccion titulo={`Avance de mis ${e('termino.proyecto', 'plural').toLowerCase()}`} enlace="/proyectos">
            <ListaProyectos proyectos={d.proyectos} vacio="No tiene proyectos en ejecución." />
          </Seccion>
          <Seccion titulo="Mis próximas actividades"><ProximasActividades actividades={d.proximas} /></Seccion>
        </div>
      </div>
    </>
  )
}

/** Contraparte: lo que espera su conformidad y los proyectos de su entidad. */
function PanelContraparte({ d }) {
  const { e } = useSistema()
  const k = d.kpis
  const conformidades = e('termino.conformidad', 'plural').toLowerCase()
  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi titulo={`${e('termino.proyecto', 'plural')} en ejecución`} valor={k.proyectos} a="/proyectos" />
        <Kpi titulo="Esperan su respuesta" valor={k.pendientes} tono={k.pendientes ? 'aviso' : 'normal'} nota={`${conformidades} pendientes`} />
        <Kpi titulo="Otorgadas" valor={k.otorgadas} tono="exito" nota={conformidades} />
        <Kpi titulo="Observadas" valor={k.observadas} tono={k.observadas ? 'peligro' : 'normal'} nota={conformidades} />
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] [&>*]:min-w-0">
        <Seccion titulo={`Esperan su ${e('termino.conformidad').toLowerCase()}`}>
          {d.pendientes.length === 0 ? <EstadoVacio icono={Handshake} titulo="No tiene pedidos pendientes" /> : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {d.pendientes.map((c) => (
                <li key={c.id}>
                  <Link to={`/proyectos/${c.proyecto_id}?pestana=conformidades`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium text-slate-800 first-letter:uppercase dark:text-slate-100">{c.descripcion}</span>
                      <span className="block text-xs text-slate-500">{c.proyecto} · pedida por {c.solicitada_por} · {tiempoRelativo(c.solicitada_at)}</span>
                    </span>
                    <ArrowRight className="size-3.5 shrink-0 text-slate-400" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Seccion>
        <div className="space-y-4">
          <Seccion titulo={`${e('termino.proyecto', 'plural')} de su ${e('termino.entidad').toLowerCase()}`} enlace="/proyectos">
            <ListaProyectos proyectos={d.proyectos} vacio="No hay proyectos en ejecución." />
          </Seccion>
          <Seccion titulo="Últimas respuestas">
            {d.recientes.length === 0 ? <EstadoVacio icono={BadgeCheck} titulo="Aún no respondió ninguna" /> : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {d.recientes.map((c) => (
                  <li key={c.id}>
                    <Link to={`/proyectos/${c.proyecto_id}?pestana=conformidades`} className="block px-4 py-2.5 hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="min-w-0 truncate text-xs font-medium text-slate-800 first-letter:uppercase dark:text-slate-100">{c.descripcion}</span>
                        <InsigniaConformidad estado={c.estado} />
                      </span>
                      <span className="block text-xs text-slate-500">{c.proyecto} · {c.respondida_por} · {tiempoRelativo(c.respondida_at)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Seccion>
        </div>
      </div>
    </>
  )
}

/** Pantalla de inicio: resumen segun el perfil activo. */
export default function PanelPage() {
  const { usuario, rolActivo, puede } = useAuth()
  const { e } = useSistema()
  const [datos, setDatos] = useState(null)
  const [declaraciones, setDeclaraciones] = useState([])

  useEffect(() => {
    setDatos(null)
    api.get('panel').then(({ data }) => setDatos(data)).catch((error) => { notificarError(error); setDatos(false) })
  }, [rolActivo?.id])

  // El jefe ve aqui los proyectos donde debe declarar conflicto de interes.
  useEffect(() => {
    if (rolActivo?.slug !== 'jefe' || !puede('proyectos')) {
      setDeclaraciones([])
      return
    }
    api.get('proyectos/mis-declaraciones').then(({ data }) => setDeclaraciones(data)).catch(() => {})
  }, [rolActivo?.slug, puede])

  const subtitulo = datos?.rol === 'jefe' && datos.kpis.por_revisar > 0
    ? `Tiene ${datos.kpis.por_revisar} entrega(s) por revisar.`
    : datos?.rol === 'consultor' ? 'Esto es lo que tiene pendiente.'
      : datos?.rol === 'contraparte' && datos.kpis.pendientes > 0 ? `Tiene ${datos.kpis.pendientes} ${e('termino.conformidad', 'plural').toLowerCase()} por responder.`
        : `${e('menu.panel')} de ${rolActivo?.nombre?.toLowerCase() || ''}`

  return (
    <>
      <PageHeader icono={LayoutDashboard} titulo={`${saludo()}, ${usuario?.nombres}`} descripcion={subtitulo} />

      {declaraciones.length > 0 && (
        <Aviso tono="aviso" icono={ShieldCheck} titulo={`Tiene ${declaraciones.length} declaración(es) de ${e('termino.conflicto').toLowerCase()} pendiente(s)`} className="mb-4">
          <ul className="mt-1 space-y-0.5">
            {declaraciones.map((d) => (
              <li key={d.proyecto_id}>
                <Link to={`/proyectos/${d.proyecto_id}`} className="font-medium underline underline-offset-2">{d.codigo}</Link> · {d.titulo}
              </li>
            ))}
          </ul>
        </Aviso>
      )}

      {/* Pendientes del asistente que el panel de cada perfil no muestra (sin duplicar avisos) */}
      {datos && <AlertasPanel rol={datos.rol} />}

      {datos === null ? <Cargando /> : datos === false ? <EstadoVacio titulo="No se pudo cargar el panel" /> : (
        datos.rol === 'administrador' ? <PanelAdministrador d={datos} />
          : datos.rol === 'jefe' ? <PanelJefe d={datos} />
            : datos.rol === 'contraparte' ? <PanelContraparte d={datos} /> : <PanelConsultor d={datos} />
      )}
    </>
  )
}
