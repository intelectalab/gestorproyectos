import { useNavigate } from 'react-router'
import {
  AlertTriangle, ArrowRight, BadgeCheck, Building2, CalendarClock, CheckCircle2, ClipboardCheck, Diamond, FileBarChart, FolderKanban,
  Handshake, Info, ListChecks, NotebookPen, QrCode, ShieldAlert, UserRound, XCircle,
} from 'lucide-react'
import Insignia from '@/components/common/Insignia'
import { EstadoEntregable, Semaforo, Vencimiento } from '@/components/entregables/Comunes'
import { BarraAvance, EstadoProyecto } from '@/components/proyectos/Comunes'
import { useAuth } from '@/context/AuthContext'
import { useSistema } from '@/context/SistemaContext'
import { COMO_HACER, resolverMarcadores } from '@/utils/asistenteIntenciones'
import { puedeIr, rutaAsistente } from '@/utils/rutasAsistente'
import { formatearFecha } from '@/utils/fechas'

const TONO_ACT = { completada: 'exito', atrasada: 'peligro', en_riesgo: 'aviso', en_curso: 'primario', por_iniciar: 'neutro' }

/** Contenedor de cada respuesta. */
function Caja({ icono: Icono, titulo, children, pie }) {
  return (
    <div className="w-full rounded-xl border border-slate-200 bg-white text-xs shadow-2xs dark:border-slate-700 dark:bg-slate-900">
      {titulo && (
        <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2 font-semibold text-slate-800 dark:border-slate-800 dark:text-slate-100">
          {Icono && <Icono className="size-3.5 shrink-0 text-primario" />}
          <span className="min-w-0">{titulo}</span>
        </div>
      )}
      <div className="px-3 py-2">{children}</div>
      {pie && <div className="flex flex-wrap gap-1.5 border-t border-slate-100 px-3 py-2 dark:border-slate-800">{pie}</div>}
    </div>
  )
}

/** Boton de accion que lleva a un modulo (solo se muestra si el perfil puede verlo). */
export function Accion({ destino, parametros, consulta, pestana, icono: Icono = ArrowRight, children, alNavegar }) {
  const navigate = useNavigate()
  const { puede, rolActivo } = useAuth()
  const { modulo } = useSistema()
  if (!puedeIr(destino, puede, { pestana, contraparte: rolActivo?.slug === 'contraparte', modulo })) return null
  return (
    <button type="button" onClick={() => { navigate(rutaAsistente(destino, parametros, consulta)); alNavegar?.() }}
      className="inline-flex h-7 items-center gap-1 rounded-lg border border-primario-borde bg-primario-suave px-2.5 font-medium text-primario hover:brightness-95">
      <Icono className="size-3.5" />{children}
    </button>
  )
}

function Vacio({ children }) {
  return <p className="py-2 text-slate-500">{children}</p>
}

function Total({ mostrados, total }) {
  if (!total || total <= mostrados) return null
  return <p className="pt-1 text-[11px] text-slate-400">Se muestran {mostrados} de {total}.</p>
}

function Kpi({ titulo, valor, tono = 'normal' }) {
  const color = { normal: 'text-slate-800 dark:text-slate-100', peligro: 'text-red-600 dark:text-red-400', aviso: 'text-amber-600 dark:text-amber-400', exito: 'text-emerald-600 dark:text-emerald-400' }[tono]
  return (
    <div className="rounded-lg bg-slate-50 px-2 py-1.5 dark:bg-slate-800/60">
      <p className="text-[11px] text-slate-500">{titulo}</p>
      <p className={`text-base font-semibold tabular-nums ${color}`}>{valor ?? '—'}</p>
    </div>
  )
}

// ---------------------------------------------------------------------------

function ListaEntregables({ lista, alNavegar, revision = false }) {
  return (
    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
      {lista.map((x) => (
        <li key={x.id} className="py-2">
          <div className="flex items-start justify-between gap-2">
            <span className="min-w-0">
              <span className="block font-medium text-slate-800 dark:text-slate-100">{x.titulo}</span>
              <span className="block text-slate-500">{x.proyecto}{x.fase && ` · ${x.fase}`}{x.fecha_limite && ` · ${formatearFecha(x.fecha_limite)}`}</span>
              {revision
                ? <span className="block text-slate-500">{x.asignados?.join(', ')}{x.dias_espera !== null && ` · espera ${x.dias_espera === 0 ? 'desde hoy' : `${x.dias_espera} día${x.dias_espera === 1 ? '' : 's'}`}`}</span>
                : <Vencimiento item={{ ...x, tipo: 'entregable' }} />}
              {x.conflicto && (
                <span className="mt-0.5 flex items-center gap-1 text-amber-700 dark:text-amber-300">
                  <ShieldAlert className="size-3" />{x.conflicto === 'pendiente' ? 'Declare el conflicto de interés antes de calificar.' : 'Tiene un conflicto de interés sin atender.'}
                </span>
              )}
            </span>
            <EstadoEntregable item={{ ...x, tipo: 'entregable' }} />
          </div>
          <div className="mt-1"><Accion destino="entregable" parametros={{ id: x.id }} icono={ClipboardCheck} alNavegar={alNavegar}>Abrir entregable</Accion></div>
        </li>
      ))}
    </ul>
  )
}

function ListaActividades({ lista, alNavegar }) {
  return (
    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
      {lista.map((a) => (
        <li key={a.id} className="flex items-start justify-between gap-2 py-2">
          <span className="min-w-0">
            <span className="flex items-center gap-1 font-medium text-slate-800 dark:text-slate-100">
              {a.es_hito && <Diamond className="size-3 shrink-0 fill-amber-500 text-amber-500" aria-label="Hito" />}{a.nombre}
            </span>
            <span className="block text-slate-500">{a.proyecto} · {formatearFecha(a.fecha_inicio)} - {formatearFecha(a.fecha_fin)} · {a.avance} %{a.responsable && ` · ${a.responsable}`}</span>
            <span className="mt-1 inline-block"><Accion destino="proyecto" parametros={{ id: a.proyecto_id }} pestana="cronograma" consulta={{ pestana: 'cronograma' }} icono={CalendarClock} alNavegar={alNavegar}>Ver cronograma</Accion></span>
          </span>
          <Insignia tono={TONO_ACT[a.estado]}>{a.estado_nombre}</Insignia>
        </li>
      ))}
    </ul>
  )
}

function ListaAcuerdos({ lista, alNavegar }) {
  return (
    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
      {lista.map((a) => (
        <li key={a.id} className="py-2">
          <p className="text-slate-800 dark:text-slate-100">{a.descripcion}</p>
          <p className="text-slate-500">
            {a.proyecto} · {a.acta} del {formatearFecha(a.acta_fecha)} · {a.responsable || 'Sin responsable'}
            {a.fecha_compromiso && <> · compromiso {formatearFecha(a.fecha_compromiso)}</>}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {a.cumplido ? <Insignia tono="exito">Cumplido</Insignia> : a.vencido ? <Insignia tono="peligro">Vencido</Insignia> : <Insignia tono="aviso">Pendiente</Insignia>}
            <Accion destino="proyecto" parametros={{ id: a.proyecto_id }} pestana="actas" consulta={{ pestana: 'actas' }} icono={NotebookPen} alNavegar={alNavegar}>Ver acta</Accion>
          </div>
        </li>
      ))}
    </ul>
  )
}

// ---------------------------------------------------------------------------

function TarjetaResumen({ datos, alNavegar }) {
  const { e } = useSistema()
  const p = datos.proyectos
  return (
    <Caja icono={FileBarChart} titulo="Resumen de sus proyectos" pie={<>
      <Accion destino="proyectos" icono={FolderKanban} alNavegar={alNavegar}>Ver proyectos</Accion>
      <Accion destino="reportes" icono={FileBarChart} alNavegar={alNavegar}>Ver reportes</Accion>
    </>}>
      <div className="grid grid-cols-3 gap-1.5">
        <Kpi titulo="Verde" valor={p.por_semaforo.verde} tono="exito" />
        <Kpi titulo="Ámbar" valor={p.por_semaforo.ambar} tono={p.por_semaforo.ambar ? 'aviso' : 'normal'} />
        <Kpi titulo="Rojo" valor={p.por_semaforo.rojo} tono={p.por_semaforo.rojo ? 'peligro' : 'normal'} />
      </div>
      <p className="mt-2 text-slate-600 dark:text-slate-300">
        {p.total} {e('termino.proyecto', p.total === 1 ? 'singular' : 'plural').toLowerCase()}: {p.por_estado.filter((x) => x.total > 0).map((x) => `${x.total} ${x.nombre.toLowerCase()}`).join(', ') || 'ninguno'}.
      </p>
      {p.avance_real !== null && (
        <div className="mt-2">
          <p className="text-slate-500">Avance promedio en ejecución: real {Math.round(p.avance_real)} % frente a {Math.round(p.avance_planificado)} % planificado</p>
          <BarraAvance valor={p.avance_real} />
        </div>
      )}
      {p.en_rojo.length > 0 && (
        <div className="mt-2">
          <p className="font-semibold text-red-600 dark:text-red-400">En rojo</p>
          <ul className="mt-1 space-y-1.5">
            {p.en_rojo.map((x) => (
              <li key={x.id}>
                <span className="font-mono text-slate-500">{x.codigo}</span> <span className="text-slate-800 dark:text-slate-100">{x.titulo}</span>
                <span className="block text-slate-500">{x.motivo}</span>
                <Accion destino="proyecto" parametros={{ id: x.id }} icono={FolderKanban} alNavegar={alNavegar}>Ver proyecto</Accion>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        {datos.entregables && <Kpi titulo={`${e('termino.entregable', 'plural')} vencidos`} valor={datos.entregables.vencidos} tono={datos.entregables.vencidos ? 'peligro' : 'normal'} />}
        {datos.entregables && <Kpi titulo={`Por vencer (${datos.dias_aviso} días)`} valor={datos.entregables.por_vencer} tono={datos.entregables.por_vencer ? 'aviso' : 'normal'} />}
        {datos.revision && <Kpi titulo="Por revisar" valor={datos.revision.total} tono={datos.revision.total ? 'aviso' : 'normal'} />}
        {datos.actividades && <Kpi titulo="Actividades atrasadas" valor={datos.actividades.atrasadas} tono={datos.actividades.atrasadas ? 'peligro' : 'normal'} />}
        {datos.acuerdos && <Kpi titulo="Acuerdos pendientes" valor={datos.acuerdos.pendientes} tono={datos.acuerdos.vencidos ? 'peligro' : 'normal'} />}
      </div>
    </Caja>
  )
}

function TarjetaFicha({ datos, alNavegar }) {
  const { e } = useSistema()
  const p = datos.proyecto
  const f = datos.fase_actual
  const jefe = datos.equipo.find((i) => i.cargo === 'jefe_principal')
  const consultores = datos.equipo.filter((i) => i.tipo === 'consultor')
  return (
    <Caja icono={FolderKanban} titulo={`${p.codigo} · ${p.titulo}`} pie={<>
      <Accion destino="proyecto" parametros={{ id: p.id }} icono={FolderKanban} alNavegar={alNavegar}>Ver proyecto</Accion>
      <Accion destino="proyecto" parametros={{ id: p.id }} pestana="cronograma" consulta={{ pestana: 'cronograma' }} icono={CalendarClock} alNavegar={alNavegar}>Ver cronograma</Accion>
      {datos.ultima_acta && <Accion destino="proyecto" parametros={{ id: p.id }} pestana="actas" consulta={{ pestana: 'actas' }} icono={NotebookPen} alNavegar={alNavegar}>Ver acta</Accion>}
      {datos.constancia && <Accion destino="verificar" consulta={{ codigo: datos.constancia.codigo }} icono={QrCode} alNavegar={alNavegar}>Verificar constancia</Accion>}
    </>}>
      <div className="flex flex-wrap items-center gap-2">
        <EstadoProyecto estado={p.estado} nombre={p.estado_nombre} />
        <Semaforo valor={p.semaforo} />
        {p.tipo && <span className="text-slate-500">{p.tipo}</span>}
      </div>
      {p.entidad && <p className="mt-1 text-slate-500">{p.entidad}</p>}
      <div className="mt-2">
        <p className="text-slate-500">Avance real {Math.round(p.avance || 0)} % · planificado {Math.round(p.avance_planificado || 0)} %{p.nota_parcial !== null && ` · nota parcial ${p.nota_parcial}`}</p>
        <BarraAvance valor={p.avance} />
        {p.motivo_semaforo && <p className="mt-1 text-slate-600 dark:text-slate-300">{p.motivo_semaforo}</p>}
      </div>
      <p className="mt-2 text-slate-700 dark:text-slate-200">
        {f ? <>{e('termino.fase')} actual: <strong>{f.orden}. {f.nombre}</strong> ({f.estado_nombre.toLowerCase()}{f.ciclo > 1 && `, ciclo ${f.ciclo}`})</> : `Sin ${e('termino.fase').toLowerCase()} en curso`}
        {' · '}{datos.fases_aprobadas.length} de {datos.total_fases} aprobadas
      </p>
      {datos.fases_aprobadas.some((x) => x.nota !== null) && (
        <p className="text-slate-500">{datos.fases_aprobadas.map((x) => `${x.orden}. ${x.nombre}${x.nota !== null ? `: ${x.nota}` : ''}`).join(' · ')}</p>
      )}
      {datos.entregables && (
        <p className="mt-1 text-slate-500">{e('termino.entregable', 'plural')} de la fase: {datos.entregables.filter((x) => x.total).map((x) => `${x.total} ${x.nombre.toLowerCase()}`).join(', ') || 'ninguno'}</p>
      )}
      {datos.vencimientos?.length > 0 && (
        <div className="mt-2"><p className="font-semibold text-slate-700 dark:text-slate-200">Próximos vencimientos</p><ListaEntregables lista={datos.vencimientos} alNavegar={alNavegar} /></div>
      )}
      {datos.actividades_atrasadas.length > 0 && (
        <div className="mt-2"><p className="font-semibold text-red-600 dark:text-red-400">Actividades atrasadas</p><ListaActividades lista={datos.actividades_atrasadas} alNavegar={alNavegar} /></div>
      )}
      {datos.ultima_acta && <p className="mt-2 text-slate-500">Última {e('termino.acta').toLowerCase()}: {datos.ultima_acta.codigo} del {formatearFecha(datos.ultima_acta.fecha)}</p>}
      {datos.acuerdos_pendientes?.length > 0 && (
        <div className="mt-1"><p className="font-semibold text-slate-700 dark:text-slate-200">Acuerdos pendientes</p><ListaAcuerdos lista={datos.acuerdos_pendientes} alNavegar={alNavegar} /></div>
      )}
      {datos.indicadores?.length > 0 && (
        <div className="mt-2">
          <p className="font-semibold text-slate-700 dark:text-slate-200">{e('termino.indicador', 'plural')}</p>
          <ul className="space-y-0.5 text-slate-600 dark:text-slate-300">
            {datos.indicadores.map((i) => (
              <li key={i.id}>{i.nombre}: {i.ultimo_valor !== null ? `${i.ultimo_valor} ${i.unidad}` : 'sin mediciones'} (meta {i.meta}){i.cumplimiento !== null && ` · ${i.cumplimiento} %`}</li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-2 text-slate-600 dark:text-slate-300">
        {e('cargo.jefe_principal')}: {jefe?.nombre || 'sin asignar'}{consultores.length > 0 && ` · ${e('rol.consultor', 'plural')}: ${consultores.map((c) => c.nombre).join(', ')}`}
      </p>
      {datos.constancia && <p className="mt-1 text-emerald-700 dark:text-emerald-300">{e('termino.constancia')} {datos.constancia.codigo} emitida el {formatearFecha(datos.constancia.emitida_at)}</p>}
    </Caja>
  )
}

function TarjetaPersona({ datos, alNavegar }) {
  const esEntidad = datos.tipo === 'entidad'
  return (
    <Caja icono={esEntidad ? Building2 : UserRound} titulo={datos.nombre}>
      {esEntidad
        ? <p className="text-slate-500">{[datos.sigla, datos.ruc && `RUC ${datos.ruc}`, datos.email, datos.telefono].filter(Boolean).join(' · ') || 'Sin datos adicionales'}</p>
        : <p className="text-slate-500">{[datos.roles?.join(', '), datos.email, datos.celular].filter(Boolean).join(' · ')}</p>}
      {datos.datos_ocultos && <p className="mt-1 text-slate-400">Los datos de contacto no se muestran con su perfil.</p>}
      {esEntidad && datos.contactos?.length > 0 && (
        <ul className="mt-2 space-y-1">
          {datos.contactos.map((c, i) => (
            <li key={i} className="text-slate-700 dark:text-slate-200">
              {c.nombre}{c.es_principal && <Insignia className="ml-1">Principal</Insignia>}
              <span className="block text-slate-500">{[c.cargo, c.email, c.celular].filter(Boolean).join(' · ')}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 font-semibold text-slate-700 dark:text-slate-200">Proyectos que usted puede ver ({datos.proyectos.length})</p>
      {datos.proyectos.length === 0 ? <Vacio>Ninguno.</Vacio> : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {datos.proyectos.map((p) => (
            <li key={`${p.id}-${p.cargo || ''}`} className="flex items-center justify-between gap-2 py-1.5">
              <span className="min-w-0">
                <span className="font-mono text-slate-500">{p.codigo}</span> <span className="text-slate-800 dark:text-slate-100">{p.titulo}</span>
                <span className="block text-slate-500">{p.estado_nombre}{p.cargo && ` · ${p.cargo}`}</span>
              </span>
              <Accion destino="proyecto" parametros={{ id: p.id }} icono={FolderKanban} alNavegar={alNavegar}>Ver</Accion>
            </li>
          ))}
        </ul>
      )}
    </Caja>
  )
}

function TarjetaConstancia({ datos, alNavegar }) {
  const { e } = useSistema()
  if (!datos.encontrada) {
    return <Caja icono={XCircle} titulo={`${datos.codigo}: no encontrada`}><p className="text-slate-600 dark:text-slate-300">No existe una {e('termino.constancia').toLowerCase()} con ese código. Revise que esté escrito igual que en el documento.</p></Caja>
  }
  const c = datos.constancia
  const valida = c.estado === 'vigente'
  return (
    <Caja icono={valida ? BadgeCheck : AlertTriangle} titulo={`${c.codigo}: ${valida ? 'válida' : 'anulada'}`} pie={<>
      <Accion destino="verificar" consulta={{ codigo: c.codigo }} icono={QrCode} alNavegar={alNavegar}>Verificar constancia</Accion>
      {c.proyecto_id && <Accion destino="proyecto" parametros={{ id: c.proyecto_id }} icono={FolderKanban} alNavegar={alNavegar}>Ver proyecto</Accion>}
    </>}>
      <p className="text-slate-800 dark:text-slate-100">{c.proyecto_codigo} · {c.titulo}</p>
      <p className="text-slate-500">{c.entidad} · emitida el {formatearFecha(c.emitida_at)}{c.nota_final !== null && ` · nota final ${c.nota_final}`}</p>
      {c.integrante && <p className="text-slate-500">Integrante: {c.integrante.nombre}{c.integrante.cargo && ` (${c.integrante.cargo})`}</p>}
      {!valida && <p className="mt-1 text-red-600 dark:text-red-400">Anulada el {formatearFecha(c.anulada_at)}{c.motivo_anulacion && `: ${c.motivo_anulacion}`}</p>}
    </Caja>
  )
}

function TarjetaGuia({ id, alNavegar }) {
  const { e } = useSistema()
  const guia = COMO_HACER.find((g) => g.id === id)
  if (!guia) return null
  return (
    <Caja icono={ListChecks} titulo={guia.titulo(e)} pie={guia.ruta && (
      <Accion destino={guia.ruta} icono={ArrowRight} alNavegar={alNavegar}>Ir a la pantalla</Accion>
    )}>
      <ol className="list-inside list-decimal space-y-1 text-slate-700 dark:text-slate-200">
        {guia.pasos(e).map((paso, i) => <li key={i}>{paso}</li>)}
      </ol>
      {guia.nota && <p className="mt-2 flex gap-1.5 text-slate-500"><Info className="mt-0.5 size-3 shrink-0" />{resolverMarcadores(guia.nota, e)}</p>}
    </Caja>
  )
}

/** Dibuja una respuesta del asistente segun su tipo. */
export default function Respuesta({ m, onPreguntar, onElegir, onIr, onGuia, alNavegar }) {
  switch (m.tipo) {
    case 'texto': {
      const estilos = { info: 'text-slate-700 dark:text-slate-200', aviso: 'text-amber-800 dark:text-amber-200', error: 'text-red-700 dark:text-red-300' }
      const Icono = m.tono === 'error' ? XCircle : m.tono === 'aviso' ? AlertTriangle : Info
      return <Caja><p className={`flex gap-1.5 ${estilos[m.tono] || estilos.info}`}><Icono className="mt-0.5 size-3.5 shrink-0" />{m.texto}</p></Caja>
    }
    case 'ayuda':
      return (
        <Caja icono={Info} titulo="Puedo ayudarle con">
          <p className="text-slate-600 dark:text-slate-300">Vencimientos, entregas por revisar, actividades atrasadas, acuerdos de actas, la ficha de un proyecto (escriba su código), constancias, personas y entidades, guías "cómo..." y llevarle a una pantalla ("ir a reportes").</p>
          <p className="mt-2 font-semibold text-slate-700 dark:text-slate-200">Pruebe con</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {m.atajos.map((a) => <button key={a} type="button" onClick={() => onPreguntar(a)} className="rounded-full border border-slate-200 px-2.5 py-1 text-slate-700 hover:border-primario hover:text-primario dark:border-slate-700 dark:text-slate-200">{a}</button>)}
          </div>
        </Caja>
      )
    case 'guias':
      return (
        <Caja icono={ListChecks} titulo={m.texto}>
          <div className="flex flex-wrap gap-1.5">
            {m.guias.map((g) => <button key={g.id} type="button" onClick={() => onGuia(g)} className="rounded-full border border-slate-200 px-2.5 py-1 text-left text-slate-700 hover:border-primario hover:text-primario dark:border-slate-700 dark:text-slate-200">{g.titulo}</button>)}
          </div>
        </Caja>
      )
    case 'guia':
      return <TarjetaGuia id={m.guia} alNavegar={alNavegar} />
    case 'resumen':
      return <TarjetaResumen datos={m.datos} alNavegar={alNavegar} />
    case 'ficha':
      return <TarjetaFicha datos={m.datos} alNavegar={alNavegar} />
    case 'entregables':
      return (
        <Caja icono={ClipboardCheck} titulo={`${m.titulo} (${m.datos.total})`}>
          {m.datos.lista.length === 0 ? <Vacio>{m.vacio}</Vacio> : <ListaEntregables lista={m.datos.lista} revision={m.revision} alNavegar={alNavegar} />}
          {!m.revision && m.datos.vencidos > 0 && <p className="pt-1 text-red-600 dark:text-red-400">{m.datos.vencidos} ya vencido(s).</p>}
          <Total mostrados={m.datos.lista.length} total={m.datos.total} />
        </Caja>
      )
    case 'actividades':
      return (
        <Caja icono={CalendarClock} titulo={`${m.titulo} (${m.datos.total})`}>
          {m.datos.lista.length === 0 ? <Vacio>{m.vacio}</Vacio> : <ListaActividades lista={m.datos.lista} alNavegar={alNavegar} />}
          <Total mostrados={m.datos.lista.length} total={m.datos.total} />
        </Caja>
      )
    case 'acuerdos':
      return (
        <Caja icono={Handshake} titulo={`${m.titulo} (${m.datos.total})`}>
          {m.datos.lista.length === 0 ? <Vacio>{m.vacio}</Vacio> : <ListaAcuerdos lista={m.datos.lista} alNavegar={alNavegar} />}
          <Total mostrados={m.datos.lista.length} total={m.datos.total} />
        </Caja>
      )
    case 'constancia':
      return <TarjetaConstancia datos={m.datos} alNavegar={alNavegar} />
    case 'constancias':
      return (
        <Caja icono={BadgeCheck} titulo={`${m.titulo} (${m.datos.total})`}>
          {m.datos.lista.length === 0 ? <Vacio>No hay constancias emitidas en ese periodo.</Vacio> : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {m.datos.lista.map((c) => (
                <li key={c.id} className="py-1.5">
                  <span className="font-mono text-slate-700 dark:text-slate-200">{c.codigo}</span> · {c.proyecto}{c.integrante && ` · ${c.integrante}`}
                  <span className="block text-slate-500">{formatearFecha(c.emitida_at)} · {c.estado === 'vigente' ? 'vigente' : 'anulada'}{c.nota_final !== null && ` · nota ${c.nota_final}`}</span>
                  <Accion destino="verificar" consulta={{ codigo: c.codigo }} icono={QrCode} alNavegar={alNavegar}>Verificar constancia</Accion>
                </li>
              ))}
            </ul>
          )}
          <Total mostrados={m.datos.lista.length} total={m.datos.total} />
        </Caja>
      )
    case 'persona':
      return <TarjetaPersona datos={m.datos} alNavegar={alNavegar} />
    case 'equipo':
      return (
        <Caja icono={UserRound} titulo={m.titulo} pie={<Accion destino="proyecto" parametros={{ id: m.proyecto.id }} icono={FolderKanban} alNavegar={alNavegar}>Ver proyecto</Accion>}>
          {m.lista.length === 0 ? <Vacio>{m.vacio}</Vacio> : (
            <ul className="space-y-1">{m.lista.map((i) => <li key={`${i.user_id}-${i.cargo}`} className="text-slate-800 dark:text-slate-100">{i.nombre} <span className="text-slate-500">· {i.cargo_nombre}</span></li>)}</ul>
          )}
        </Caja>
      )
    case 'elegir':
      return (
        <Caja icono={ListChecks} titulo={m.titulo}>
          <ul className="space-y-1">
            {m.opciones.map((o) => (
              <li key={`${o.tipo}-${o.id}`}>
                <button type="button" onClick={() => onElegir(m, o)}
                  className="flex w-full items-start gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-left hover:border-primario hover:bg-primario-suave dark:border-slate-700">
                  {o.tipo === 'entidad' ? <Building2 className="mt-0.5 size-3.5 shrink-0 text-slate-400" /> : o.tipo === 'usuario' ? <UserRound className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
                    : o.tipo === 'entregable' ? <ClipboardCheck className="mt-0.5 size-3.5 shrink-0 text-slate-400" /> : <FolderKanban className="mt-0.5 size-3.5 shrink-0 text-slate-400" />}
                  <span className="min-w-0">
                    <span className="block font-medium text-slate-800 dark:text-slate-100">{o.nombre}</span>
                    {o.detalle && <span className="block text-slate-500">{o.detalle}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Caja>
      )
    case 'confirmar':
      return (
        <Caja icono={ArrowRight} titulo={m.texto} pie={m.respondido ? <span className="text-slate-500">{m.respondido === 'si' ? 'Abriendo la pantalla.' : 'Entendido, seguimos aquí.'}</span> : <>
          <button type="button" onClick={() => onIr(m, true)} className="inline-flex h-7 items-center gap-1 rounded-lg bg-primario px-3 font-semibold text-white hover:bg-primario-hover dark:text-slate-950"><CheckCircle2 className="size-3.5" />Sí, ir</button>
          <button type="button" onClick={() => onIr(m, false)} className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 px-3 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">No</button>
        </>}>
          <p className="text-slate-500">El chat sigue abierto con su historial.</p>
        </Caja>
      )
    default:
      return null
  }
}
