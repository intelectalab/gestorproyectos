import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import toast from 'react-hot-toast'
import {
  CalendarClock, CalendarDays, CalendarRange, Check, ChevronLeft, ChevronRight, ClipboardCheck, Diamond, Download, FileDown, FileSpreadsheet, Fingerprint, Flag,
  GanttChart, History, Paperclip, Pencil, Plus, Table2, Trash2, Upload, X,
} from 'lucide-react'
import api from '@/api/axios'
import Boton, { BotonIcono } from '@/components/common/Boton'
import Campo, { Casilla, claseControl } from '@/components/common/Campo'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { Aviso, Cargando, EstadoVacio, Tarjeta } from '@/components/common/Estados'
import Insignia from '@/components/common/Insignia'
import Modal from '@/components/common/Modal'
import { BarraAvance, faseActiva } from '@/components/proyectos/Comunes'
import { useSistema } from '@/context/SistemaContext'
import { descargarArchivo, leerErrorBlob, tamanoLegible } from '@/utils/archivos'
import { erroresDeCampos, mensajeError, notificarError } from '@/utils/errores'
import { ahoraLima, formatearFecha, formatearFechaHora } from '@/utils/fechas'

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Set', 'Oct', 'Nov', 'Dic']
const TONO_ESTADO = { completada: 'exito', atrasada: 'peligro', en_riesgo: 'aviso', en_curso: 'primario', por_iniciar: 'neutro' }
const COLOR_BARRA = { completada: 'bg-emerald-500', atrasada: 'bg-red-500', en_riesgo: 'bg-amber-500', en_curso: 'bg-sky-500', por_iniciar: 'bg-slate-400' }

/** Dias desde 1970 de una fecha "YYYY-MM-DD" (sin zonas horarias). */
function dia(fecha) {
  const [a, m, d] = fecha.slice(0, 10).split('-').map(Number)
  return Date.UTC(a, m - 1, d) / 86400000
}

/** Pista de una fila del Gantt: lineas de los meses y la linea de hoy. */
function Pista({ meses, hoy, children }) {
  return (
    <div className="relative h-7 min-w-0 flex-1">
      <div className="absolute inset-0 flex">
        {meses.map((m) => <div key={m.clave} style={{ width: `${m.ancho}%` }} className="border-l border-slate-100 first:border-l-0 dark:border-slate-800" />)}
      </div>
      {children}
      {hoy > 0 && hoy < 100 && <div className="absolute inset-y-0 border-l border-dashed border-red-500" style={{ left: `${hoy}%` }} aria-hidden="true" />}
    </div>
  )
}

/** Diagrama de Gantt hecho a mano: fases, actividades, hitos, linea base y hoy. */
function Gantt({ datos, onEditar }) {
  const { proyecto, fases, actividades } = datos
  const inicio = dia(proyecto.fecha_inicio)
  const fin = dia(proyecto.fecha_fin) + 1
  const total = Math.max(1, fin - inicio)
  const pos = (desde, hasta) => {
    const izquierda = Math.max(0, ((dia(desde) - inicio) / total) * 100)
    const derecha = Math.min(100, ((dia(hasta) + 1 - inicio) / total) * 100)
    return { left: `${izquierda}%`, width: `${Math.max(0.6, derecha - izquierda)}%` }
  }
  const hoy = ((dia(ahoraLima()) - inicio) / total) * 100

  const meses = useMemo(() => {
    const lista = []
    const [a, m] = proyecto.fecha_inicio.split('-').map(Number)
    let anio = a
    let mes = m - 1
    while (Date.UTC(anio, mes, 1) / 86400000 < fin) {
      const desde = Math.max(inicio, Date.UTC(anio, mes, 1) / 86400000)
      const hasta = Math.min(fin, Date.UTC(anio, mes + 1, 1) / 86400000)
      lista.push({ clave: `${anio}-${mes}`, texto: `${MESES[mes]} ${String(anio).slice(2)}`, ancho: ((hasta - desde) / total) * 100 })
      mes += 1
      if (mes > 11) { mes = 0; anio += 1 }
    }
    return lista
  }, [proyecto.fecha_inicio, inicio, fin, total])

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[760px] text-xs">
        <div className="flex border-b border-slate-100 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-800/40">
          <div className="w-56 shrink-0 px-3 py-2 font-medium text-slate-500">Actividad</div>
          <div className="flex min-w-0 flex-1">
            {meses.map((m) => (
              <div key={m.clave} style={{ width: `${m.ancho}%` }} className="truncate border-l border-slate-100 px-1 py-2 text-center text-[11px] text-slate-500 first:border-l-0 dark:border-slate-800">{m.texto}</div>
            ))}
          </div>
        </div>
        {fases.map((f) => {
          const propias = actividades.filter((a) => a.proyecto_fase_id === f.id)
          return (
            <div key={f.id} className="border-b border-slate-100 last:border-b-0 dark:border-slate-800">
              <div className="flex items-center bg-slate-50/50 dark:bg-slate-800/20">
                <div className="w-56 shrink-0 truncate px-3 py-1 font-semibold text-slate-700 dark:text-slate-200" title={f.nombre}>{f.orden}. {f.nombre}</div>
                <Pista meses={meses} hoy={hoy}>
                  {f.fecha_inicio && <div className="absolute top-2.5 h-2 rounded-sm bg-primario/70" style={pos(f.fecha_inicio, f.fecha_fin)} title={`${f.nombre}: ${formatearFecha(f.fecha_inicio)} - ${formatearFecha(f.fecha_fin)}`} />}
                </Pista>
              </div>
              {propias.map((a) => {
                const titulo = `${a.nombre}: ${formatearFecha(a.fecha_inicio)}${a.es_hito ? '' : ` - ${formatearFecha(a.fecha_fin)}`} · ${a.avance} % · ${a.estado_nombre}`
                const movida = a.base_fin && (a.base_inicio !== a.fecha_inicio || a.base_fin !== a.fecha_fin)
                return (
                  <div key={a.id} className="flex items-center">
                    <button type="button" onClick={() => onEditar(a)} title={a.nombre}
                      className="flex w-56 shrink-0 items-center gap-1 truncate px-3 py-1 pl-5 text-left text-slate-600 hover:text-primario dark:text-slate-300">
                      {a.es_hito && <Diamond className="size-3 shrink-0 fill-amber-500 text-amber-500" />}
                      <span className="truncate">{a.nombre}</span>
                    </button>
                    <Pista meses={meses} hoy={hoy}>
                      {movida && <div className="absolute top-[22px] h-1 rounded-full bg-slate-300 dark:bg-slate-600" style={pos(a.base_inicio, a.base_fin)} title={`Línea base: ${formatearFecha(a.base_inicio)} - ${formatearFecha(a.base_fin)}`} />}
                      {a.es_hito ? (
                        <div className={`absolute top-1.5 size-3 rotate-45 ${a.avance >= 100 ? 'bg-emerald-500' : a.estado === 'atrasada' ? 'bg-red-500' : 'bg-amber-500'}`}
                          style={{ left: `calc(${pos(a.fecha_inicio, a.fecha_fin).left} - 6px)` }} title={titulo} />
                      ) : (
                        <div className="absolute top-1.5 h-3.5 overflow-hidden rounded bg-slate-200 dark:bg-slate-700" style={pos(a.fecha_inicio, a.fecha_fin)} title={titulo}>
                          <div className={`h-full ${COLOR_BARRA[a.estado]}`} style={{ width: `${Math.max(a.avance, a.estado === 'por_iniciar' ? 0 : 4)}%` }} />
                        </div>
                      )}
                    </Pista>
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Leyenda() {
  const item = (clase, texto) => <span className="inline-flex items-center gap-1.5"><i className={clase} aria-hidden="true" />{texto}</span>
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-slate-100 px-4 py-2.5 text-xs text-slate-500 dark:border-slate-800">
      {item('h-2 w-4 rounded-sm bg-primario/70', 'Fase')}
      {item('h-2.5 w-4 rounded bg-sky-500', 'En curso')}
      {item('h-2.5 w-4 rounded bg-amber-500', 'Por vencer')}
      {item('h-2.5 w-4 rounded bg-emerald-500', 'Completada')}
      {item('h-2.5 w-4 rounded bg-red-500', 'Atrasada')}
      {item('h-1 w-4 rounded-full bg-slate-300', 'Línea base')}
      {item('size-2.5 rotate-45 bg-amber-500', 'Hito')}
      {item('h-3 border-l border-dashed border-red-500', 'Hoy')}
    </div>
  )
}

/** Pestana "Cronograma" del proyecto. */
const DIAS_SEMANA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const MESES_LARGOS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Setiembre', 'Octubre', 'Noviembre', 'Diciembre']

/** "YYYY-MM-DD" del dia n del mes (mes 0-11). */
function fechaDe(anio, mes, n) {
  return `${anio}-${String(mes + 1).padStart(2, '0')}-${String(n).padStart(2, '0')}`
}

/**
 * Calendario mensual hecho a mano: hitos, inicio y fin de actividades y fechas limite
 * de entregables. En el celular se ve como lista de los dias con eventos.
 */
function Calendario({ datos, onAbrir }) {
  const hoy = ahoraLima().slice(0, 10)
  const inicial = () => {
    const { fecha_inicio: ini, fecha_fin: fin } = datos.proyecto
    const ref = ini && hoy < ini ? ini : fin && hoy > fin ? fin : hoy
    return { anio: Number(ref.slice(0, 4)), mes: Number(ref.slice(5, 7)) - 1 }
  }
  const [mes, setMes] = useState(inicial)
  const mover = (delta) => setMes(({ anio, mes: m }) => {
    const total = anio * 12 + m + delta
    return { anio: Math.floor(total / 12), mes: total % 12 }
  })

  // Eventos por dia del mes visible.
  const eventos = useMemo(() => {
    const porDia = {}
    const agregar = (fecha, evento) => {
      if (fecha.slice(0, 7) !== fechaDe(mes.anio, mes.mes, 1).slice(0, 7)) return
      ;(porDia[fecha] ||= []).push(evento)
    }
    for (const a of datos.actividades) {
      if (a.es_hito) {
        agregar(a.fecha_inicio, { clave: `h${a.id}`, tipo: 'hito', texto: a.nombre, actividad: a })
      } else {
        agregar(a.fecha_inicio, { clave: `i${a.id}`, tipo: 'inicio', texto: a.nombre, actividad: a })
        if (a.fecha_fin !== a.fecha_inicio) agregar(a.fecha_fin, { clave: `f${a.id}`, tipo: 'fin', texto: a.nombre, actividad: a })
      }
    }
    for (const en of datos.entregables || []) {
      agregar(en.fecha_limite, { clave: `e${en.id}`, tipo: 'entregable', texto: en.titulo, entregable: en })
    }
    return porDia
  }, [datos, mes])

  // Actividades en curso cada dia (sin contar las que empiezan o terminan ese dia).
  const enCurso = (fecha) => datos.actividades.filter((a) => !a.es_hito && a.fecha_inicio < fecha && a.fecha_fin > fecha).length

  const primero = new Date(Date.UTC(mes.anio, mes.mes, 1))
  const desfase = (primero.getUTCDay() + 6) % 7
  const diasMes = new Date(Date.UTC(mes.anio, mes.mes + 1, 0)).getUTCDate()
  const celdas = [...Array(desfase).fill(null), ...Array.from({ length: diasMes }, (_, i) => i + 1)]
  while (celdas.length % 7) celdas.push(null)
  const conEventos = Object.keys(eventos).sort()

  const Chip = ({ ev }) => {
    const estilos = {
      hito: 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200',
      inicio: 'bg-sky-50 text-sky-800 dark:bg-sky-950/40 dark:text-sky-200',
      fin: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
      entregable: 'bg-violet-50 text-violet-800 dark:bg-violet-950/40 dark:text-violet-200',
    }
    const prefijo = { hito: 'Hito', inicio: 'Inicia', fin: 'Termina', entregable: 'Vence' }[ev.tipo]
    const Icono = ev.tipo === 'hito' ? Diamond : ev.tipo === 'entregable' ? ClipboardCheck : null
    const contenido = (
      <>
        {Icono && <Icono className="size-3 shrink-0" />}
        <span className="truncate"><span className="font-medium">{prefijo}:</span> {ev.texto}</span>
      </>
    )
    const clase = `flex w-full items-center gap-1 rounded px-1 py-0.5 text-left text-[11px] leading-tight ${estilos[ev.tipo]}`
    return ev.actividad
      ? <button type="button" onClick={() => onAbrir(ev.actividad)} title={`${prefijo}: ${ev.texto}`} className={`${clase} hover:ring-1 hover:ring-current`}>{contenido}</button>
      : <Link to={`/entregables/${ev.entregable.id}`} title={`${prefijo}: ${ev.texto} (${ev.entregable.estado_nombre})`} className={`${clase} hover:ring-1 hover:ring-current`}>{contenido}</Link>
  }

  return (
    <div className="p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{MESES_LARGOS[mes.mes]} {mes.anio}</h3>
        <div className="flex items-center gap-1">
          <BotonIcono icono={ChevronLeft} titulo="Mes anterior" onClick={() => mover(-1)} />
          <Boton tamano="sm" variante="secundario" onClick={() => setMes({ anio: Number(hoy.slice(0, 4)), mes: Number(hoy.slice(5, 7)) - 1 })}>Hoy</Boton>
          <BotonIcono icono={ChevronRight} titulo="Mes siguiente" onClick={() => mover(1)} />
        </div>
      </div>

      <div className="hidden overflow-hidden rounded-lg border border-slate-200 md:block dark:border-slate-700">
        <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center text-[11px] font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-800/60">
          {DIAS_SEMANA.map((d) => <div key={d} className="py-1.5">{d}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {celdas.map((n, i) => {
            if (!n) return <div key={`v${i}`} className="min-h-24 border-b border-r border-slate-100 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-900/40" />
            const fecha = fechaDe(mes.anio, mes.mes, n)
            const lista = eventos[fecha] || []
            const curso = enCurso(fecha)
            return (
              <div key={fecha} className="min-h-24 space-y-0.5 border-b border-r border-slate-100 p-1 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className={`inline-flex size-5 items-center justify-center rounded-full text-[11px] ${fecha === hoy ? 'bg-primario font-semibold text-white' : 'text-slate-500'}`}>{n}</span>
                  {curso > 0 && <span className="text-[10px] text-slate-400" title={`${curso} actividad(es) en curso`}>{curso} en curso</span>}
                </div>
                {lista.slice(0, 3).map((ev) => <Chip key={ev.clave} ev={ev} />)}
                {lista.length > 3 && <p className="px-1 text-[10px] text-slate-400">y {lista.length - 3} más</p>}
              </div>
            )
          })}
        </div>
      </div>

      <div className="md:hidden">
        {conEventos.length === 0 ? <EstadoVacio icono={CalendarDays} titulo="Sin eventos este mes" /> : (
          <ul className="space-y-3">
            {conEventos.map((fecha) => (
              <li key={fecha}>
                <p className={`mb-1 text-xs font-semibold ${fecha === hoy ? 'text-primario' : 'text-slate-600 dark:text-slate-300'}`}>{formatearFecha(fecha)}{fecha === hoy && ' · hoy'}</p>
                <div className="space-y-1">{eventos[fecha].map((ev) => <Chip key={ev.clave} ev={ev} />)}</div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-sm bg-amber-200" /> Hito</span>
        <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-sm bg-sky-200" /> Inicio de actividad</span>
        <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-sm bg-slate-300" /> Fin de actividad</span>
        <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-sm bg-violet-200" /> Fecha límite de entregable</span>
      </div>
    </div>
  )
}

/** Cronograma adjunto (PDF, Excel o Project) con sus versiones. */
function CronogramaAdjunto({ proyectoId, adjunto, puedeSubir, onGuardado }) {
  const [subiendo, setSubiendo] = useState(false)
  const [verVersiones, setVerVersiones] = useState(false)

  const subir = async (archivo) => {
    if (!archivo) return
    const formulario = new FormData()
    formulario.append('archivo', archivo)
    setSubiendo(true)
    try {
      const { data } = await api.post(`proyectos/${proyectoId}/cronograma/adjunto`, formulario)
      toast.success(data.message)
      onGuardado()
    } catch (error) {
      notificarError(error, 'No se pudo subir el cronograma adjunto.')
    } finally {
      setSubiendo(false)
    }
  }

  const descargar = async (version) => {
    try {
      await descargarArchivo(`proyectos/${proyectoId}/cronograma/adjunto${version ? `?version=${version}` : ''}`, 'Cronograma')
    } catch (error) {
      notificarError(await leerErrorBlob(error), 'No se pudo descargar el cronograma adjunto.')
    }
  }

  const v = adjunto.vigente
  if (!v && !puedeSubir) return null

  return (
    <Tarjeta>
      <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-2">
          <Paperclip className="mt-0.5 size-4 shrink-0 text-slate-400" />
          <div className="min-w-0 text-xs">
            <p className="font-semibold text-slate-800 dark:text-slate-100">Cronograma adjunto</p>
            {v ? (
              <p className="text-slate-500">v{v.version} · {v.nombre} · {tamanoLegible(v.tamano)} · {v.subido_por}, {formatearFechaHora(v.subido_at)}</p>
            ) : (
              <p className="text-slate-500">Suba el cronograma en su formato original (PDF, Excel o Project). Cada envío se guarda como una nueva versión.</p>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {v && <BotonIcono icono={Download} titulo="Descargar versión vigente" onClick={() => descargar()} />}
          {adjunto.versiones.length > 1 && <BotonIcono icono={History} titulo="Ver versiones" onClick={() => setVerVersiones(true)} />}
          {puedeSubir && (
            <label className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 ${subiendo ? 'pointer-events-none opacity-60' : ''}`}>
              <Upload className="size-3.5" />{subiendo ? 'Subiendo...' : v ? 'Nueva versión' : 'Subir'}
              <input type="file" accept=".pdf,.xls,.xlsx,.mpp,.png,.jpg,.jpeg" className="hidden" disabled={subiendo}
                onChange={(ev) => { subir(ev.target.files?.[0]); ev.target.value = '' }} />
            </label>
          )}
        </div>
      </div>

      <Modal abierto={verVersiones} onCerrar={() => setVerVersiones(false)} icono={History} titulo="Versiones del cronograma adjunto"
        pie={<Boton variante="secundario" onClick={() => setVerVersiones(false)}>Cerrar</Boton>}>
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {adjunto.versiones.map((a) => (
            <li key={a.id} className="flex items-center gap-3 py-2 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200">v{a.version}</span>
              <span className="min-w-0 flex-1 text-slate-600 dark:text-slate-300">
                <span className="block truncate">{a.nombre} · {tamanoLegible(a.tamano)}</span>
                <span className="block text-slate-400">{a.subido_por} · {formatearFechaHora(a.subido_at)}</span>
                {a.sha256 && <span className="flex items-center gap-1 font-mono text-[11px] text-slate-400" title={`SHA-256: ${a.sha256}`}><Fingerprint className="size-3" />{a.sha256.slice(0, 16)}…</span>}
              </span>
              <BotonIcono icono={Download} titulo={`Descargar v${a.version}`} onClick={() => descargar(a.version)} />
            </li>
          ))}
        </ul>
      </Modal>
    </Tarjeta>
  )
}

export default function TabCronograma({ proyectoId }) {
  const { e } = useSistema()
  const [datos, setDatos] = useState(null)
  const [vista, setVista] = useState(() => { try { return localStorage.getItem('cronograma.vista') || 'gantt' } catch { return 'gantt' } })
  const [modal, setModal] = useState(null)
  const [procesando, setProcesando] = useState(false)

  const cargar = useCallback(async () => {
    try {
      const { data } = await api.get(`proyectos/${proyectoId}/cronograma`)
      setDatos(data)
    } catch (error) {
      notificarError(error)
      setDatos(false)
    }
  }, [proyectoId])

  useEffect(() => {
    cargar()
  }, [cargar])

  const cambiarVista = (v) => {
    setVista(v)
    try { localStorage.setItem('cronograma.vista', v) } catch { /* sin almacenamiento */ }
  }
  const alGuardar = () => {
    setModal(null)
    cargar()
  }

  const fijarBase = async () => {
    setProcesando(true)
    try {
      const { data } = await api.post(`proyectos/${proyectoId}/linea-base`)
      toast.success(data.message)
      alGuardar()
    } catch (error) {
      notificarError(error)
    } finally {
      setProcesando(false)
    }
  }

  const eliminar = async () => {
    setProcesando(true)
    try {
      const { data } = await api.delete(`actividades/${modal.actividad.id}`)
      toast.success(data.message)
      alGuardar()
    } catch (error) {
      notificarError(error)
    } finally {
      setProcesando(false)
    }
  }

  if (datos === null) return <Cargando />
  if (datos === false) return <EstadoVacio titulo="No se pudo cargar el cronograma" />
  const { permisos, actividades } = datos
  const pendientes = datos.reprogramaciones.filter((r) => r.estado === 'pendiente')
  const abrir = (a) => {
    if (permisos.gestionar) setModal({ tipo: 'actividad', actividad: a })
    else if (a.puede_avance || a.puede_reprogramar) setModal({ tipo: 'avance', actividad: a })
  }

  return (
    <div className="space-y-4">
      <Tarjeta>
        <div className="flex flex-col gap-2 border-b border-slate-100 px-4 py-3 lg:flex-row lg:items-center lg:justify-between dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{e('termino.cronograma')}</h2>
            {datos.linea_base
              ? <Insignia tono="primario" icono={Flag}>Línea base fijada el {formatearFecha(datos.linea_base.fecha)}</Insignia>
              : <Insignia tono="aviso">Sin línea base</Insignia>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 p-0.5 dark:border-slate-700" role="group" aria-label="Vista del cronograma">
              {[['tabla', Table2, 'Tabla'], ['gantt', GanttChart, 'Gantt'], ['calendario', CalendarDays, 'Calendario']].map(([v, Icono, texto]) => (
                <button key={v} type="button" aria-pressed={vista === v} onClick={() => cambiarVista(v)}
                  className={`inline-flex h-6 items-center gap-1 rounded-md px-2 text-xs ${vista === v ? 'bg-primario-suave font-medium text-primario' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-200'}`}>
                  <Icono className="size-3.5" />{texto}
                </button>
              ))}
            </div>
            {permisos.fijar_base && actividades.length > 0 && (
              <Boton tamano="sm" variante="secundario" icono={Flag} onClick={() => setModal({ tipo: 'base' })}>{datos.linea_base ? 'Volver a fijar línea base' : 'Fijar línea base'}</Boton>
            )}
            {permisos.gestionar && <Boton tamano="sm" variante="secundario" icono={FileSpreadsheet} onClick={() => setModal({ tipo: 'importar' })}>Importar desde Excel</Boton>}
            {permisos.gestionar && <Boton tamano="sm" icono={Plus} onClick={() => setModal({ tipo: 'actividad' })}>Agregar {e('termino.actividad').toLowerCase()}</Boton>}
          </div>
        </div>

        {actividades.length === 0 ? (
          <EstadoVacio icono={CalendarRange} titulo={`Sin ${e('termino.actividad', 'plural').toLowerCase()}`}
            descripcion={permisos.gestionar ? 'Agregue las actividades e hitos de cada fase y luego fije la línea base.' : 'El jefe aún no registró el cronograma.'} />
        ) : vista === 'calendario' ? (
          <Calendario datos={datos} onAbrir={abrir} />
        ) : vista === 'gantt' && datos.proyecto.fecha_inicio && datos.proyecto.fecha_fin ? (
          <>
            <Gantt datos={datos} onEditar={abrir} />
            <Leyenda />
          </>
        ) : (
          <>
          {vista === 'gantt' && (
            <Aviso tono="aviso" icono={CalendarClock} className="m-4">
              El diagrama de Gantt necesita las fechas de inicio y fin del proyecto. Mientras tanto, las {e('termino.actividad', 'plural').toLowerCase()} se muestran en tabla.
            </Aviso>
          )}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-800/40">
                <tr>
                  <th className="px-4 py-2.5 font-medium">{e('termino.fase')}</th>
                  <th className="px-4 py-2.5 font-medium">{e('termino.actividad')}</th>
                  <th className="px-4 py-2.5 font-medium">Inicio</th>
                  <th className="px-4 py-2.5 font-medium">Fin</th>
                  <th className="px-4 py-2.5 font-medium">Responsable</th>
                  <th className="w-36 px-4 py-2.5 font-medium">Avance</th>
                  <th className="px-4 py-2.5 font-medium">Estado</th>
                  <th className="px-4 py-2.5 text-right font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {actividades.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-2.5 text-slate-500">{a.fase_orden}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-1 font-medium text-slate-800 dark:text-slate-100">
                        {a.es_hito && <Diamond className="size-3 shrink-0 fill-amber-500 text-amber-500" aria-label="Hito" />}{a.nombre}
                      </div>
                      {a.base_fin && a.base_fin !== a.fecha_fin && <div className="text-slate-400">Línea base: fin {formatearFecha(a.base_fin)}</div>}
                      {a.reprogramacion_pendiente && <Insignia tono="aviso" icono={CalendarClock}>Reprogramación pendiente</Insignia>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-slate-600 dark:text-slate-300">{formatearFecha(a.fecha_inicio)}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-slate-600 dark:text-slate-300">{a.es_hito ? '—' : formatearFecha(a.fecha_fin)}</td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{a.responsable || '—'}</td>
                    <td className="px-4 py-2.5"><BarraAvance valor={a.avance} /></td>
                    <td className="px-4 py-2.5"><Insignia tono={TONO_ESTADO[a.estado]}>{a.estado_nombre}</Insignia></td>
                    <td className="px-4 py-2.5">
                      <div className="flex justify-end gap-0.5">
                        {(a.puede_avance || a.puede_reprogramar) && <BotonIcono icono={CalendarClock} titulo="Avance y reprogramación" onClick={() => setModal({ tipo: 'avance', actividad: a })} />}
                        {permisos.gestionar && <BotonIcono icono={Pencil} titulo="Editar" onClick={() => setModal({ tipo: 'actividad', actividad: a })} />}
                        {permisos.gestionar && <BotonIcono icono={Trash2} titulo="Enviar a la Papelera" tono="peligro" onClick={() => setModal({ tipo: 'eliminar', actividad: a })} />}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </Tarjeta>

      <CronogramaAdjunto proyectoId={proyectoId} adjunto={datos.adjunto} puedeSubir={permisos.adjunto} onGuardado={cargar} />

      {(datos.reprogramaciones.length > 0) && (
        <Tarjeta>
          <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Solicitudes de reprogramación</h2>
            {pendientes.length > 0 && <Insignia tono="aviso">{pendientes.length} pendiente{pendientes.length === 1 ? '' : 's'}</Insignia>}
          </div>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {datos.reprogramaciones.map((r) => (
              <li key={r.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 text-xs">
                  <p className="font-medium text-slate-800 dark:text-slate-100">{r.actividad}</p>
                  <p className="text-slate-600 dark:text-slate-300">
                    {formatearFecha(r.inicio_anterior)} - {formatearFecha(r.fin_anterior)} <span className="text-slate-400">a</span> {formatearFecha(r.inicio_nuevo)} - {formatearFecha(r.fin_nuevo)}
                  </p>
                  <p className="text-slate-500">Motivo: {r.motivo}</p>
                  <p className="text-slate-400">{r.solicitante} · {formatearFechaHora(r.solicitado_at)}</p>
                  {r.resolutor && <p className="text-slate-400">{r.estado_nombre} por {r.resolutor} · {formatearFechaHora(r.resuelto_at)}{r.respuesta && ` · ${r.respuesta}`}</p>}
                </div>
                {r.estado === 'pendiente' && permisos.resolver ? (
                  <div className="flex shrink-0 gap-2">
                    <Boton tamano="sm" icono={Check} onClick={() => setModal({ tipo: 'resolver', reprogramacion: r, estado: 'aprobada' })}>Aprobar</Boton>
                    <Boton tamano="sm" variante="secundario" icono={X} onClick={() => setModal({ tipo: 'resolver', reprogramacion: r, estado: 'rechazada' })}>Rechazar</Boton>
                  </div>
                ) : (
                  <Insignia tono={r.estado === 'aprobada' ? 'exito' : r.estado === 'rechazada' ? 'peligro' : 'aviso'}>{r.estado_nombre}</Insignia>
                )}
              </li>
            ))}
          </ul>
        </Tarjeta>
      )}

      <ModalActividad abierto={modal?.tipo === 'actividad'} proyectoId={proyectoId} actividad={modal?.actividad} datos={datos}
        onEliminar={(a) => setModal({ tipo: 'eliminar', actividad: a })} onCerrar={() => setModal(null)} onGuardado={alGuardar} />
      <ModalAvance abierto={modal?.tipo === 'avance'} actividad={modal?.actividad} onCerrar={() => setModal(null)} onGuardado={alGuardar} />
      <ModalImportar abierto={modal?.tipo === 'importar'} proyectoId={proyectoId} hayActividades={actividades.length > 0} onCerrar={() => setModal(null)} onGuardado={alGuardar} />
      <ModalResolver abierto={modal?.tipo === 'resolver'} reprogramacion={modal?.reprogramacion} estado={modal?.estado} onCerrar={() => setModal(null)} onGuardado={alGuardar} />
      <ConfirmDialog abierto={modal?.tipo === 'base'} titulo="Fijar línea base" textoConfirmar="Fijar línea base" cargando={procesando}
        mensaje={datos.linea_base
          ? 'Se reemplazará la línea base anterior por las fechas actuales de todas las actividades. Queda en el historial.'
          : 'Las fechas actuales de todas las actividades quedarán como referencia. Las reprogramaciones posteriores se compararán con ella.'}
        onConfirmar={fijarBase} onCancelar={() => setModal(null)} />
      <ConfirmDialog abierto={modal?.tipo === 'eliminar'} titulo="Enviar actividad a la Papelera" tono="peligro" textoConfirmar="Enviar a la Papelera" cargando={procesando}
        mensaje={`"${modal?.actividad?.nombre}" dejará de verse en el cronograma. Un administrador puede restaurarla desde la Papelera.`}
        onConfirmar={eliminar} onCancelar={() => setModal(null)} />
    </div>
  )
}

/** Crear o editar una actividad o hito. */
function ModalActividad({ abierto, proyectoId, actividad, datos, onEliminar, onCerrar, onGuardado }) {
  const { e } = useSistema()
  const [form, setForm] = useState(null)
  const [errores, setErrores] = useState({})
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (!abierto || !datos) return
    setErrores({})
    const fase = datos.fases.find((f) => faseActiva(f)) || datos.fases[0]
    setForm(actividad ? {
      proyecto_fase_id: actividad.proyecto_fase_id, nombre: actividad.nombre, descripcion: actividad.descripcion || '', es_hito: actividad.es_hito,
      fecha_inicio: actividad.fecha_inicio, fecha_fin: actividad.fecha_fin, responsable_id: actividad.responsable_id || '', avance: actividad.avance,
    } : {
      proyecto_fase_id: fase?.id || '', nombre: '', descripcion: '', es_hito: false,
      fecha_inicio: fase?.fecha_inicio || '', fecha_fin: fase?.fecha_fin || '', responsable_id: '', avance: 0,
    })
  }, [abierto, actividad, datos])

  const poner = (campo, valor) => {
    setForm((f) => ({ ...f, [campo]: valor }))
    setErrores((x) => ({ ...x, [campo]: undefined }))
  }

  const guardar = async () => {
    setGuardando(true)
    try {
      const cuerpo = { ...form, responsable_id: form.responsable_id || null, avance: Number(form.avance) || 0 }
      if (cuerpo.es_hito) cuerpo.fecha_fin = cuerpo.fecha_inicio
      const { data } = actividad ? await api.put(`actividades/${actividad.id}`, cuerpo) : await api.post(`proyectos/${proyectoId}/actividades`, cuerpo)
      toast.success(data.message)
      onGuardado()
    } catch (error) {
      setErrores(erroresDeCampos(error))
      notificarError(error, 'No se pudo guardar la actividad.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} bloquearCierre={guardando} icono={CalendarRange}
      titulo={actividad ? `Editar ${e('termino.actividad').toLowerCase()}` : `Nueva ${e('termino.actividad').toLowerCase()}`}
      descripcion={datos?.proyecto.fecha_inicio ? `Dentro del periodo del proyecto: ${formatearFecha(datos.proyecto.fecha_inicio)} al ${formatearFecha(datos.proyecto.fecha_fin)}.` : undefined}
      pie={<>
        {actividad && <Boton variante="fantasma" icono={Trash2} className="mr-auto" onClick={() => onEliminar(actividad)} disabled={guardando}>Eliminar</Boton>}
        <Boton variante="secundario" onClick={onCerrar} disabled={guardando}>Cancelar</Boton>
        <Boton cargando={guardando} onClick={guardar}>Guardar</Boton>
      </>}>
      {form && (
        <div className="space-y-3">
          <Campo etiqueta="Nombre" requerido error={errores.nombre}>
            <input value={form.nombre} onChange={(ev) => poner('nombre', ev.target.value)} maxLength={200} className={claseControl(errores.nombre)} />
          </Campo>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo etiqueta={e('termino.fase')} requerido error={errores.proyecto_fase_id}>
              <select value={form.proyecto_fase_id} onChange={(ev) => poner('proyecto_fase_id', Number(ev.target.value))} className={claseControl(errores.proyecto_fase_id)}>
                {datos.fases.map((f) => <option key={f.id} value={f.id}>{f.orden}. {f.nombre}</option>)}
              </select>
            </Campo>
            <Campo etiqueta="Responsable" error={errores.responsable_id}>
              <select value={form.responsable_id} onChange={(ev) => poner('responsable_id', ev.target.value ? Number(ev.target.value) : '')} className={claseControl(errores.responsable_id)}>
                <option value="">Sin responsable</option>
                {datos.responsables.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
              </select>
            </Campo>
          </div>
          <Casilla id="act-hito" etiqueta={`Es un ${e('termino.hito').toLowerCase()}`} descripcion="Una fecha clave, sin duración (por ejemplo, la firma del convenio)."
            checked={form.es_hito} onChange={(v) => poner('es_hito', v)} />
          <div className="grid gap-3 sm:grid-cols-3">
            <Campo etiqueta={form.es_hito ? 'Fecha' : 'Inicio'} requerido error={errores.fecha_inicio}>
              <input type="date" value={form.fecha_inicio} min={datos.proyecto.fecha_inicio} max={datos.proyecto.fecha_fin}
                onChange={(ev) => poner('fecha_inicio', ev.target.value)} className={claseControl(errores.fecha_inicio)} />
            </Campo>
            {!form.es_hito && (
              <Campo etiqueta="Fin" requerido error={errores.fecha_fin}>
                <input type="date" value={form.fecha_fin} min={form.fecha_inicio || datos.proyecto.fecha_inicio} max={datos.proyecto.fecha_fin}
                  onChange={(ev) => poner('fecha_fin', ev.target.value)} className={claseControl(errores.fecha_fin)} />
              </Campo>
            )}
            <Campo etiqueta="Avance (%)" error={errores.avance}>
              <input type="number" min={0} max={100} step={5} value={form.avance} onChange={(ev) => poner('avance', ev.target.value)} className={claseControl(errores.avance)} />
            </Campo>
          </div>
          {actividad?.base_fin && (
            <Aviso icono={Flag}>Línea base: {formatearFecha(actividad.base_inicio)} - {formatearFecha(actividad.base_fin)}. Cambiar las fechas aquí no modifica la línea base.</Aviso>
          )}
          <Campo etiqueta="Descripción" error={errores.descripcion}>
            <textarea value={form.descripcion} onChange={(ev) => poner('descripcion', ev.target.value)} rows={2} maxLength={1000} className={`${claseControl(errores.descripcion)} h-auto py-2`} />
          </Campo>
        </div>
      )}
    </Modal>
  )
}

/** El responsable actualiza el avance o pide reprogramar. */
function ModalAvance({ abierto, actividad, onCerrar, onGuardado }) {
  const { e } = useSistema()
  const [avance, setAvance] = useState(0)
  const [reprogramar, setReprogramar] = useState(false)
  const [form, setForm] = useState({ fecha_inicio: '', fecha_fin: '', motivo: '' })
  const [errores, setErrores] = useState({})
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (!abierto || !actividad) return
    setAvance(actividad.avance)
    setReprogramar(false)
    setForm({ fecha_inicio: actividad.fecha_inicio, fecha_fin: actividad.fecha_fin, motivo: '' })
    setErrores({})
  }, [abierto, actividad])

  const guardar = async () => {
    setGuardando(true)
    try {
      const { data } = reprogramar
        ? await api.post(`actividades/${actividad.id}/reprogramaciones`, form)
        : await api.put(`actividades/${actividad.id}/avance`, { avance: Number(avance) })
      toast.success(data.message)
      onGuardado()
    } catch (error) {
      setErrores(erroresDeCampos(error))
      notificarError(error)
    } finally {
      setGuardando(false)
    }
  }

  if (!actividad) return null
  return (
    <Modal abierto={abierto} onCerrar={onCerrar} bloquearCierre={guardando} icono={CalendarClock} titulo={actividad.nombre}
      descripcion={`${formatearFecha(actividad.fecha_inicio)}${actividad.es_hito ? '' : ` - ${formatearFecha(actividad.fecha_fin)}`}`}
      pie={<><Boton variante="secundario" onClick={onCerrar} disabled={guardando}>Cancelar</Boton>
        <Boton cargando={guardando} onClick={guardar}>{reprogramar ? 'Enviar solicitud' : 'Guardar avance'}</Boton></>}>
      <div className="space-y-3">
        {actividad.puede_avance && !reprogramar && (
          <Campo etiqueta={`Avance: ${avance} %`} error={errores.avance}>
            <input type="range" min={0} max={100} step={5} value={avance} onChange={(ev) => setAvance(Number(ev.target.value))}
              aria-label="Avance de la actividad" className="w-full accent-[var(--primario)]" />
          </Campo>
        )}
        {actividad.puede_reprogramar && (
          <Casilla id="act-reprogramar" etiqueta="Pedir reprogramación" checked={reprogramar} onChange={setReprogramar}
            descripcion={`El ${e('rol.jefe').toLowerCase()} aprobará o rechazará el cambio de fechas. La línea base no se modifica.`} />
        )}
        {reprogramar && (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo etiqueta="Nuevo inicio" requerido error={errores.fecha_inicio}>
                <input type="date" value={form.fecha_inicio} onChange={(ev) => setForm((f) => ({ ...f, fecha_inicio: ev.target.value }))} className={claseControl(errores.fecha_inicio)} />
              </Campo>
              <Campo etiqueta="Nuevo fin" requerido error={errores.fecha_fin}>
                <input type="date" value={form.fecha_fin} min={form.fecha_inicio} onChange={(ev) => setForm((f) => ({ ...f, fecha_fin: ev.target.value }))} className={claseControl(errores.fecha_fin)} />
              </Campo>
            </div>
            <Campo etiqueta="Motivo" requerido error={errores.motivo}>
              <textarea value={form.motivo} onChange={(ev) => setForm((f) => ({ ...f, motivo: ev.target.value }))} rows={3} maxLength={1000}
                className={`${claseControl(errores.motivo)} h-auto py-2`} />
            </Campo>
          </>
        )}
        {actividad.reprogramacion_pendiente && <Aviso tono="aviso">Ya hay una reprogramación pendiente para esta actividad.</Aviso>}
      </div>
    </Modal>
  )
}

/** El jefe aprueba o rechaza una reprogramacion. */
function ModalResolver({ abierto, reprogramacion, estado, onCerrar, onGuardado }) {
  const [respuesta, setRespuesta] = useState('')
  const [error, setError] = useState(null)
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (abierto) {
      setRespuesta('')
      setError(null)
    }
  }, [abierto])

  const enviar = async () => {
    setGuardando(true)
    try {
      const { data } = await api.post(`reprogramaciones/${reprogramacion.id}/resolver`, { estado, respuesta: respuesta || null })
      toast.success(data.message)
      onGuardado()
    } catch (err) {
      setError(erroresDeCampos(err).respuesta || null)
      notificarError(err)
    } finally {
      setGuardando(false)
    }
  }

  if (!reprogramacion) return null
  const aprobar = estado === 'aprobada'
  return (
    <Modal abierto={abierto} onCerrar={onCerrar} bloquearCierre={guardando} icono={aprobar ? Check : X}
      titulo={aprobar ? 'Aprobar reprogramación' : 'Rechazar reprogramación'} descripcion={reprogramacion.actividad}
      pie={<><Boton variante="secundario" onClick={onCerrar} disabled={guardando}>Cancelar</Boton>
        <Boton variante={aprobar ? 'primario' : 'peligro'} cargando={guardando} onClick={enviar}>{aprobar ? 'Aprobar' : 'Rechazar'}</Boton></>}>
      <div className="space-y-3">
        <p className="text-xs text-slate-600 dark:text-slate-300">
          Fechas: {formatearFecha(reprogramacion.inicio_anterior)} - {formatearFecha(reprogramacion.fin_anterior)} a <b>{formatearFecha(reprogramacion.inicio_nuevo)} - {formatearFecha(reprogramacion.fin_nuevo)}</b>
        </p>
        <p className="text-xs text-slate-500">Motivo: {reprogramacion.motivo}</p>
        {aprobar && <Aviso>Se cambiarán las fechas de la actividad. La línea base se conserva para comparar.</Aviso>}
        <Campo etiqueta="Respuesta" requerido={!aprobar} error={error}>
          <textarea value={respuesta} onChange={(ev) => { setRespuesta(ev.target.value); setError(null) }} rows={2} maxLength={500}
            className={`${claseControl(error)} h-auto py-2`} />
        </Campo>
      </div>
    </Modal>
  )
}

/** Importar actividades desde la plantilla de Excel (todo o nada). */
function ModalImportar({ abierto, proyectoId, hayActividades, onCerrar, onGuardado }) {
  const [archivo, setArchivo] = useState(null)
  const [reemplazar, setReemplazar] = useState(false)
  const [errores, setErrores] = useState([])
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (abierto) {
      setArchivo(null)
      setReemplazar(false)
      setErrores([])
    }
  }, [abierto])

  const plantilla = async () => {
    try {
      await descargarArchivo(`proyectos/${proyectoId}/cronograma/plantilla`, 'Plantilla cronograma.xlsx')
    } catch (error) {
      notificarError(await leerErrorBlob(error), 'No se pudo descargar la plantilla.')
    }
  }

  const importar = async () => {
    const formulario = new FormData()
    if (archivo) formulario.append('archivo', archivo)
    formulario.append('reemplazar', reemplazar ? '1' : '0')
    setGuardando(true)
    setErrores([])
    try {
      const { data } = await api.post(`proyectos/${proyectoId}/cronograma/importar`, formulario)
      toast.success(data.message)
      onGuardado()
    } catch (error) {
      const lista = error?.response?.data?.errors?.archivo
      setErrores(Array.isArray(lista) ? lista : [mensajeError(error)])
      if (!lista) notificarError(error)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} bloquearCierre={guardando} icono={FileSpreadsheet} titulo="Importar actividades desde Excel"
      pie={<><Boton variante="secundario" onClick={onCerrar} disabled={guardando}>Cancelar</Boton><Boton icono={Upload} cargando={guardando} disabled={!archivo} onClick={importar}>Importar</Boton></>}>
      <div className="space-y-3">
        <ol className="list-inside list-decimal space-y-1 text-xs text-slate-600 dark:text-slate-300">
          <li>Descargue la plantilla: tiene las fases y las personas del equipo en la hoja "Listas".</li>
          <li>Llene una fila por actividad en la hoja "Actividades" (borre la fila de ejemplo).</li>
          <li>Suba el archivo. Si alguna fila tiene errores no se importa nada y verá qué corregir.</li>
        </ol>
        <Boton variante="secundario" tamano="sm" icono={FileDown} onClick={plantilla}>Descargar plantilla</Boton>
        <Campo etiqueta="Archivo Excel" requerido ayuda="Formato .xlsx o .xls, hasta 5 MB.">
          <input type="file" accept=".xlsx,.xls" onChange={(ev) => { setArchivo(ev.target.files?.[0] || null); setErrores([]) }}
            className="block w-full text-xs file:mr-3 file:rounded-md file:border-0 file:bg-primario-suave file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-primario" />
        </Campo>
        {hayActividades && (
          <Casilla id="imp-reemplazar" etiqueta="Reemplazar el cronograma actual" checked={reemplazar} onChange={setReemplazar}
            descripcion="Las actividades actuales se enviarán a la Papelera. Si no lo marca, las nuevas se agregan a las existentes." />
        )}
        {errores.length > 0 && (
          <Aviso tono="peligro" titulo="No se importó nada. Corrija el archivo:">
            <ul className="mt-1 max-h-48 list-inside list-disc space-y-0.5 overflow-y-auto">
              {errores.map((x, i) => <li key={i}>{x}</li>)}
            </ul>
          </Aviso>
        )}
      </div>
    </Modal>
  )
}
