import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { CheckCircle2, ChevronDown, ClipboardList, FileText, History, Lock, MessageSquare, MessageSquarePlus, Plus, RotateCcw, Star } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import { Aviso, Cargando, EstadoVacio, Tarjeta } from '@/components/common/Estados'
import Insignia from '@/components/common/Insignia'
import { EstadoEntregable, Semaforo, Vencimiento } from '@/components/entregables/Comunes'
import { ModalCalificar, ModalConsulta, ModalEntregable, ModalMotivo } from '@/components/entregables/Modales'
import { BarraAvance, faseActiva, InsigniaConformidad, TONO_FASE } from '@/components/proyectos/Comunes'
import InformeHito from '@/components/proyectos/InformeHito'
import { useSistema } from '@/context/SistemaContext'
import { notificarError } from '@/utils/errores'
import { formatearFecha, formatearFechaHora, tiempoRelativo } from '@/utils/fechas'


/** Carga los entregables del proyecto (compartido por las pestanas de fases y consultas). */
function useEntregablesProyecto(proyectoId) {
  const [datos, setDatos] = useState(null)
  const cargar = useCallback(async () => {
    try {
      const { data } = await api.get(`proyectos/${proyectoId}/entregables`)
      setDatos(data)
    } catch (error) {
      notificarError(error)
      setDatos(false)
    }
  }, [proyectoId])
  useEffect(() => {
    cargar()
  }, [cargar])
  return [datos, cargar]
}

function FilaEntregable({ x, onAbrir, historico = false }) {
  return (
    <li>
      <button type="button" onClick={() => onAbrir(x)} className="grid w-full gap-1 px-4 py-2.5 text-left hover:bg-slate-50/60 sm:grid-cols-[1fr_170px_120px_90px] sm:items-center sm:gap-3 dark:hover:bg-slate-800/30">
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 text-xs font-medium text-slate-800 dark:text-slate-100">
            <FileText className="size-3.5 shrink-0 text-slate-400" />
            <span className="truncate">{x.titulo}</span>
            {x.obligatorio && <Star className="size-3 shrink-0 text-amber-500" aria-label="Obligatorio" />}
          </span>
          <span className="block truncate pl-5 text-xs text-slate-500">{x.asignados.join(', ') || 'Sin responsables'}</span>
          {x.requiere_conformidad && <span className="mt-0.5 block pl-5"><InsigniaConformidad estado={x.conformidad_estado} /></span>}
        </span>
        <span className="pl-5 text-xs sm:pl-0">
          <span className="text-slate-600 dark:text-slate-300">{x.fecha_limite ? formatearFecha(x.fecha_limite) : '—'}</span>{' '}
          {!historico && <Vencimiento item={x} />}
        </span>
        <span className="pl-5 sm:pl-0"><EstadoEntregable item={x} /></span>
        <span className="pl-5 text-xs text-slate-500 sm:pl-0 sm:text-right">{x.sin_leer > 0 && <span className="mr-1.5 rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">{x.sin_leer} sin leer</span>}
          {x.nota !== null ? `Nota ${Number(x.nota).toFixed(2)}` : x.mensajes ? `${x.mensajes} msj.` : ''}</span>
      </button>
    </li>
  )
}

/** Pestana "Fases y entregables": avance, cada fase con sus entregables y la aprobacion o reapertura. */
export default function TabEntregables({ proyectoId, onCambio }) {
  const navigate = useNavigate()
  const { e } = useSistema()
  const [datos, recargar] = useEntregablesProyecto(proyectoId)
  const [modal, setModal] = useState(null)
  const [anteriores, setAnteriores] = useState({})

  if (datos === null) return <Cargando />
  if (datos === false) return <EstadoVacio titulo="No se pudieron cargar los entregables" />

  const { avance, fases, permisos } = datos
  const abrir = (x) => navigate(`/entregables/${x.id}`)
  const alGuardar = () => {
    setModal(null)
    recargar()
    onCambio?.()
  }
  const faseModal = modal?.fase

  return (
    <div className="space-y-4">
      <Tarjeta className="grid gap-4 p-4 sm:grid-cols-3">
        <div>
          <p className="mb-1 text-xs text-slate-500">Avance real</p>
          <BarraAvance valor={avance.real} />
        </div>
        <div>
          <p className="mb-1 text-xs text-slate-500">Avance planificado a hoy</p>
          <BarraAvance valor={avance.planificado} />
        </div>
        <div>
          <p className="mb-1 text-xs text-slate-500">{e('termino.semaforo')}</p>
          <Semaforo valor={avance.semaforo} />
          {!avance.semaforo && <p className="text-xs text-slate-400">Solo se calcula con el proyecto en ejecución.</p>}
        </div>
      </Tarjeta>

      {permisos.gestionar && (
        <div className="flex justify-end">
          <Boton icono={Plus} onClick={() => setModal({ tipo: 'nuevo' })}>Nuevo {e('termino.entregable').toLowerCase()}</Boton>
        </div>
      )}

      {fases.map((f) => {
        const vigentes = f.entregables.filter((x) => x.ciclo === f.ciclo)
        const viejos = f.entregables.filter((x) => x.ciclo !== f.ciclo)
        const cicloAprobado = f.ciclos.find((c) => c.ciclo === f.ciclo && !c.reabierto_at)
        return (
          <Tarjeta key={f.id}>
            <div className="flex flex-col gap-2 border-b border-slate-100 px-4 py-3 lg:flex-row lg:items-center lg:justify-between dark:border-slate-800">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{f.orden}. {f.nombre}</h3>
                  <Insignia tono={TONO_FASE[f.estado]}>{f.estado_nombre}</Insignia>
                  {f.ciclo > 1 && <Insignia tono="aviso" icono={RotateCcw}>Ciclo {f.ciclo}</Insignia>}
                  {cicloAprobado?.nota !== null && cicloAprobado?.nota !== undefined && <Insignia tono="exito">Nota {Number(cicloAprobado.nota).toFixed(2)}</Insignia>}
                </div>
                <p className="text-xs text-slate-500">
                  Peso {Number(f.peso)} % · {f.fecha_inicio ? `${formatearFecha(f.fecha_inicio)} - ${formatearFecha(f.fecha_fin)}` : 'Sin fechas'}
                  {cicloAprobado && ` · Aprobada por ${cicloAprobado.aprobado_por} el ${formatearFechaHora(cicloAprobado.aprobado_at)}`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-36"><BarraAvance valor={f.avance} /></div>
                {f.puede_aprobar && (
                  <Boton tamano="sm" icono={CheckCircle2} disabled={f.obligatorios_pendientes.length > 0}
                    title={f.obligatorios_pendientes.length > 0 ? 'Complete primero los entregables obligatorios' : undefined}
                    onClick={() => setModal({ tipo: 'aprobar', fase: f })}>Aprobar fase</Boton>
                )}
                {f.puede_reabrir && <Boton tamano="sm" variante="secundario" icono={RotateCcw} onClick={() => setModal({ tipo: 'reabrir', fase: f })}>Reabrir</Boton>}
                {permisos.gestionar && f.estado !== 'aprobada' && (
                  <Boton tamano="sm" variante="fantasma" icono={Plus} onClick={() => setModal({ tipo: 'nuevo', fase: f })}>Agregar</Boton>
                )}
              </div>
            </div>

            {faseActiva(f) && f.obligatorios_pendientes.length > 0 && f.puede_aprobar && (
              <p className="flex items-center gap-1.5 border-b border-slate-100 bg-amber-50/60 px-4 py-2 text-xs text-amber-800 dark:border-slate-800 dark:bg-amber-950/30 dark:text-amber-200">
                <Lock className="size-3.5" /> Para aprobar faltan completar: {f.obligatorios_pendientes.join(', ')}.
              </p>
            )}

            {vigentes.length === 0 ? (
              <p className="px-4 py-3 text-xs text-slate-400">
                {f.estado === 'no_iniciada' ? `Los ${e('termino.entregable', 'plural').toLowerCase()} de la plantilla se crearán cuando la fase inicie.` : `Sin ${e('termino.entregable', 'plural').toLowerCase()}.`}
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {vigentes.map((x) => <FilaEntregable key={x.id} x={x} onAbrir={abrir} />)}
              </ul>
            )}

            {/* Fases aprobadas antes de existir el informe de hito no lo muestran. */}
            {(faseActiva(f) || (f.estado === 'aprobada' && f.informe)) && (
              <InformeHito fase={f} abiertoInicial={faseActiva(f)} onCambio={() => { recargar(); onCambio?.() }} />
            )}

            {f.ciclos.some((c) => c.reabierto_at) && (
              <div className="border-t border-slate-100 dark:border-slate-800">
                <button type="button" onClick={() => setAnteriores((a) => ({ ...a, [f.id]: !a[f.id] }))}
                  className="flex w-full items-center gap-1.5 px-4 py-2 text-xs text-slate-500 hover:text-primario" aria-expanded={!!anteriores[f.id]}>
                  <History className="size-3.5" /> Ciclos anteriores y reaperturas
                  <ChevronDown className={`size-3.5 transition-transform ${anteriores[f.id] ? 'rotate-180' : ''}`} />
                </button>
                {anteriores[f.id] && (
                  <div className="space-y-2 px-4 pb-3">
                    {f.ciclos.filter((c) => c.reabierto_at).map((c) => (
                      <Aviso key={c.ciclo} icono={RotateCcw}>
                        Ciclo {c.ciclo}: aprobado por {c.aprobado_por} ({formatearFechaHora(c.aprobado_at)}){c.nota !== null && `, nota ${Number(c.nota).toFixed(2)}`}.
                        Reabierto por {c.reabierto_por} ({formatearFechaHora(c.reabierto_at)}): {c.motivo_reapertura}
                      </Aviso>
                    ))}
                    {viejos.length > 0 && (
                      <ul className="divide-y divide-slate-100 rounded-lg border border-slate-100 opacity-80 dark:divide-slate-800 dark:border-slate-800">
                        {viejos.map((x) => <FilaEntregable key={x.id} x={{ ...x, titulo: `${x.titulo} (ciclo ${x.ciclo})` }} onAbrir={abrir} historico />)}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )}
          </Tarjeta>
        )
      })}

      <ModalEntregable abierto={modal?.tipo === 'nuevo'} proyectoId={proyectoId} fases={fases} faseInicial={faseModal?.id}
        consultores={datos.consultores} tipos={datos.tipos_entregable} tieneRubrica={!!datos.rubrica}
        onCerrar={() => setModal(null)} onGuardado={(id) => { alGuardar(); if (id) navigate(`/entregables/${id}`) }} />
      <ModalCalificar abierto={modal?.tipo === 'aprobar'} icono={CheckCircle2} titulo={`Aprobar ${faseModal?.nombre || ''}`}
        descripcion={`Se califica la fase con la rúbrica del proyecto. La siguiente fase pasará a "En curso".`}
        rubrica={datos.rubrica} url={`proyecto-fases/${faseModal?.id}/aprobar`} textoBoton="Aprobar fase"
        aviso={faseModal?.orden === fases.length && <Aviso tono="aviso">Es la última fase: al aprobarla el proyecto quedará como culminado.</Aviso>}
        onCerrar={() => setModal(null)} onGuardado={alGuardar} />
      <ModalMotivo abierto={modal?.tipo === 'reabrir'} titulo={`Reabrir ${faseModal?.nombre || ''}`} minimo={10} maximo={1000} textoBoton="Reabrir fase"
        descripcion="Se abre un nuevo ciclo con sus entregables de plantilla; lo anterior queda como historial."
        aviso={<Aviso tono="aviso">La fase siguiente volverá a "No iniciada" y, si el proyecto estaba culminado, regresará a "En ejecución".</Aviso>}
        url={`proyecto-fases/${faseModal?.id}/reabrir`} onCerrar={() => setModal(null)} onGuardado={alGuardar} />
    </div>
  )
}

/** Pestana "Consultas": hilos libres del equipo. */
export function TabConsultas({ proyectoId }) {
  const navigate = useNavigate()
  const { e } = useSistema()
  const [datos, recargar] = useEntregablesProyecto(proyectoId)
  const [nueva, setNueva] = useState(false)

  if (datos === null) return <Cargando />
  if (datos === false) return <EstadoVacio titulo="No se pudieron cargar las consultas" />

  return (
    <Tarjeta>
      <div className="flex flex-col gap-2 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
        <div>
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{e('termino.consulta', 'plural')}</h2>
          <p className="text-xs text-slate-500">Dudas y coordinación del equipo. No cuentan para el avance.</p>
        </div>
        {datos.permisos.consultar && <Boton tamano="sm" icono={MessageSquarePlus} onClick={() => setNueva(true)}>Nueva {e('termino.consulta').toLowerCase()}</Boton>}
      </div>
      {datos.consultas.length === 0 ? (
        <EstadoVacio icono={MessageSquare} titulo={`Sin ${e('termino.consulta', 'plural').toLowerCase()}`} />
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {datos.consultas.map((x) => (
            <li key={x.id}>
              <button type="button" onClick={() => navigate(`/entregables/${x.id}`)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                <MessageSquare className="size-4 shrink-0 text-primario" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium text-slate-800 dark:text-slate-100">{x.titulo}</span>
                  <span className="text-xs text-slate-500">{x.mensajes} mensaje{x.mensajes === 1 ? '' : 's'} · {tiempoRelativo(x.ultimo_mensaje_at)}
                    {x.sin_leer > 0 && <span className="ml-1.5 rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">{x.sin_leer} sin leer</span>}</span>
                </span>
                <EstadoEntregable item={x} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <ModalConsulta abierto={nueva} proyectoId={proyectoId} onCerrar={() => setNueva(false)}
        onGuardado={(id) => { setNueva(false); if (id) navigate(`/entregables/${id}`); else recargar() }} />
    </Tarjeta>
  )
}

/** Pestana "Calificaciones": nota de cada fase (por ciclo), de los entregables y nota final ponderada. */
export function TabCalificaciones({ proyectoId }) {
  const { e } = useSistema()
  const [datos, setDatos] = useState(null)

  useEffect(() => {
    api.get(`proyectos/${proyectoId}/calificaciones`).then(({ data }) => setDatos(data)).catch((error) => { notificarError(error); setDatos(false) })
  }, [proyectoId])

  if (datos === null) return <Cargando />
  if (datos === false) return <EstadoVacio titulo="No se pudieron cargar las calificaciones" />

  return (
    <div className="space-y-4">
      <Tarjeta className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">Nota final del proyecto</p>
          <p className="text-xs text-slate-500">
            Promedio de las notas de fase ponderado por el peso de cada fase{datos.rubrica && ` · escala ${datos.rubrica.escala_min} a ${datos.rubrica.escala_max}`}.
          </p>
        </div>
        <div className="text-right">
          <span className="text-xl font-semibold text-slate-800 dark:text-slate-100">{datos.nota_final !== null ? Number(datos.nota_final).toFixed(2) : '—'}</span>
          <p className="text-xs text-slate-500">{datos.nota_final === null ? 'Aún no hay fases aprobadas' : datos.nota_final_definitiva ? 'Definitiva' : 'Parcial (faltan fases por aprobar)'}</p>
        </div>
      </Tarjeta>

      <Tarjeta>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="border-b border-slate-100 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-800/40">
              <tr>
                <th className="px-4 py-2.5 font-medium">{e('termino.fase')} / {e('termino.entregable').toLowerCase()}</th>
                <th className="px-4 py-2.5 text-right font-medium">Peso</th>
                <th className="px-4 py-2.5 text-right font-medium">Nota</th>
                <th className="px-4 py-2.5 font-medium">Nivel</th>
                <th className="px-4 py-2.5 font-medium">Detalle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {datos.fases.map((f) => (
                <FilaFaseCalificacion key={f.id} f={f} />
              ))}
            </tbody>
          </table>
        </div>
      </Tarjeta>
    </div>
  )
}

function FilaFaseCalificacion({ f }) {
  const [abierta, setAbierta] = useState(false)
  const ultimo = f.ciclos.filter((c) => !c.reabierto).pop()
  return (
    <>
      <tr className="bg-slate-50/40 dark:bg-slate-800/20">
        <td className="px-4 py-2.5 font-semibold text-slate-800 dark:text-slate-100">{f.orden}. {f.nombre}</td>
        <td className="px-4 py-2.5 text-right text-slate-500">{Number(f.peso)} %</td>
        <td className="px-4 py-2.5 text-right font-semibold text-slate-800 dark:text-slate-100">{f.nota !== null ? Number(f.nota).toFixed(2) : '—'}</td>
        <td className="px-4 py-2.5">{f.nivel ? <Insignia tono="exito">{f.nivel}</Insignia> : <span className="text-slate-400">{f.estado === 'aprobada' ? '—' : 'Sin aprobar'}</span>}</td>
        <td className="px-4 py-2.5">
          {(ultimo?.calificacion || f.ciclos.some((c) => c.reabierto)) && (
            <button type="button" onClick={() => setAbierta((a) => !a)} className="inline-flex items-center gap-1 text-slate-500 hover:text-primario" aria-expanded={abierta}>
              <ClipboardList className="size-3.5" /> {abierta ? 'Ocultar' : 'Ver'} criterios
            </button>
          )}
        </td>
      </tr>
      {abierta && f.ciclos.map((c) => (
        <tr key={`c${c.ciclo}`}>
          <td colSpan={5} className="px-4 py-2 pl-8 text-slate-600 dark:text-slate-300">
            <span className="font-medium">Ciclo {c.ciclo}</span>{c.reabierto && <Insignia tono="aviso">Reabierto</Insignia>} · {c.aprobado_por} · {formatearFechaHora(c.aprobado_at)}
            {c.calificacion && (
              <span className="block text-slate-500">
                {c.calificacion.detalles.map((d) => `${d.criterio}: ${d.nota}`).join(' · ')}{c.calificacion.comentario && ` — ${c.calificacion.comentario}`}
              </span>
            )}
            {c.motivo_reapertura && <span className="block text-amber-700 dark:text-amber-300">Motivo de reapertura: {c.motivo_reapertura}</span>}
          </td>
        </tr>
      ))}
      {f.entregables.map((x) => (
        <tr key={x.id}>
          <td className="px-4 py-2 pl-8 text-slate-600 dark:text-slate-300">{x.titulo}{f.entregables.some((y) => y.ciclo !== x.ciclo) && <span className="text-slate-400"> (ciclo {x.ciclo})</span>}</td>
          <td className="px-4 py-2" />
          <td className="px-4 py-2 text-right text-slate-700 dark:text-slate-200">{Number(x.nota).toFixed(2)}</td>
          <td className="px-4 py-2">{x.nivel && <Insignia>{x.nivel}</Insignia>}</td>
          <td className="px-4 py-2 text-slate-500">{x.evaluador} · {formatearFechaHora(x.fecha)}</td>
        </tr>
      ))}
    </>
  )
}
