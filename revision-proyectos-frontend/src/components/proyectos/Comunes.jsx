import Insignia from '@/components/common/Insignia'
import { formatearFecha } from '@/utils/fechas'

const TONO_ESTADO = { borrador: 'neutro', en_ejecucion: 'primario', suspendido: 'aviso', culminado: 'exito', archivado: 'neutro' }

/** Estados de una fase en la que se trabaja (la fase actual del proyecto). */
export const FASES_ACTIVAS = ['en_curso', 'en_revision', 'reabierta']
export const faseActiva = (f) => FASES_ACTIVAS.includes(f?.estado)
export const NOMBRE_ESTADO_FASE = { no_iniciada: 'No iniciada', en_curso: 'En curso', en_revision: 'En revisión', reabierta: 'Reabierta', aprobada: 'Aprobada' }
export const TONO_FASE = { aprobada: 'exito', en_curso: 'primario', en_revision: 'aviso', reabierta: 'primario', no_iniciada: 'neutro' }

/** Conformidad de la contraparte sobre un entregable o resultado marcado (modulo contraparte). */
const CONFORMIDAD = { pendiente: ['aviso', 'Conformidad pendiente'], otorgada: ['exito', 'Conformidad otorgada'], observada: ['peligro', 'Conformidad observada'] }

export function InsigniaConformidad({ estado }) {
  const [tono, texto] = CONFORMIDAD[estado] || ['neutro', 'Pide conformidad']
  return <Insignia tono={tono}>{texto}</Insignia>
}

/** Insignia del estado del proyecto. */
export function EstadoProyecto({ estado, nombre }) {
  return <Insignia tono={TONO_ESTADO[estado] || 'neutro'}>{nombre}</Insignia>
}

/** Barra de avance con porcentaje (entero). */
export function BarraAvance({ valor = 0 }) {
  const porcentaje = Math.max(0, Math.min(100, Math.round(Number(valor) || 0)))
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 min-w-16 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <div className="h-full rounded-full bg-primario" style={{ width: `${porcentaje}%` }} />
      </div>
      <span className="w-9 text-right text-xs tabular-nums text-slate-500">{porcentaje}%</span>
    </div>
  )
}

/** "dd/mm/aaaa" con el año en dos cifras, para que el rango quepa en una línea. */
const fechaCorta = (valor) => formatearFecha(valor).replace(/\/\d{2}(\d{2})$/, '/$1')

/**
 * Franja con las fases del proyecto y su estado. Cada fase tiene un ancho mínimo:
 * con muchas fases en pantallas medianas la franja se desplaza en horizontal.
 */
export function FranjaFases({ fases = [], culminado = false }) {
  return (
    <div className="grid overflow-x-auto rounded-xl border border-slate-200 bg-white sm:auto-cols-[minmax(7.5rem,1fr)] sm:grid-flow-col dark:border-slate-800 dark:bg-slate-900">
      {fases.map((f) => {
        const hecha = culminado || f.estado === 'aprobada'
        const actual = !culminado && faseActiva(f)
        return (
          <div
            key={f.orden}
            className={`relative border-b border-slate-100 px-3 py-2.5 last:border-b-0 sm:border-b-0 sm:border-r sm:last:border-r-0 dark:border-slate-800
              ${actual ? 'bg-primario-suave' : ''}`}
          >
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Fase {f.orden}</p>
            <p title={f.nombre} className={`line-clamp-2 text-xs font-semibold leading-snug ${actual ? 'text-primario' : 'text-slate-700 dark:text-slate-200'}`}>{f.nombre}</p>
            {/* Si no cabe en una línea, el rango se parte entre las dos fechas, nunca dentro de una. */}
            <p className="text-xs tabular-nums text-slate-500">
              {f.fecha_inicio
                ? <><span className="whitespace-nowrap">{fechaCorta(f.fecha_inicio)} –</span> <span className="whitespace-nowrap">{fechaCorta(f.fecha_fin)}</span></>
                : 'Sin fechas'}
            </p>
            {(hecha || actual) && (
              <div className="mt-1">
                <Insignia tono={hecha ? 'exito' : TONO_FASE[f.estado]}>{hecha ? 'Aprobada' : NOMBRE_ESTADO_FASE[f.estado]}</Insignia>
              </div>
            )}
            <span className={`absolute inset-x-0 bottom-0 h-0.5 ${hecha ? 'bg-emerald-500' : actual ? 'bg-primario' : 'bg-slate-100 dark:bg-slate-800'}`} />
          </div>
        )
      })}
    </div>
  )
}

/**
 * Reparte el periodo del proyecto entre las fases segun su peso.
 * Devuelve [{ orden, fecha_inicio, fecha_fin }] con fechas "YYYY-MM-DD".
 */
export function repartirFechas(inicio, fin, fases) {
  const a = new Date(`${inicio}T00:00:00Z`)
  const b = new Date(`${fin}T00:00:00Z`)
  const totalDias = Math.round((b - a) / 86400000) + 1
  if (!(totalDias >= fases.length)) return null
  const pesoTotal = fases.reduce((s, f) => s + Number(f.peso), 0) || 1
  const formato = (d) => d.toISOString().slice(0, 10)
  let cursor = new Date(a)
  return fases.map((f, i) => {
    const ultima = i === fases.length - 1
    const dias = ultima
      ? Math.round((b - cursor) / 86400000) + 1
      : Math.max(1, Math.floor((totalDias * Number(f.peso)) / pesoTotal))
    const inicioFase = new Date(cursor)
    const finFase = ultima ? new Date(b) : new Date(cursor.getTime() + (dias - 1) * 86400000)
    cursor = new Date(finFase.getTime() + 86400000)
    return { orden: f.orden, fecha_inicio: formato(inicioFase), fecha_fin: formato(finFase) }
  })
}
