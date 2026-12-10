import { useRef } from 'react'
import { Paperclip, X } from 'lucide-react'
import Insignia from '@/components/common/Insignia'
import { tamanoLegible } from '@/utils/archivos'

const TONO_ESTADO = { pendiente: 'neutro', revision: 'primario', observado: 'aviso', completado: 'exito' }

/** Estado de un entregable; una consulta se muestra como Abierta o Cerrada. */
export function EstadoEntregable({ item }) {
  if (item.tipo === 'consulta') return <Insignia tono={item.estado === 'completado' ? 'neutro' : 'primario'}>{item.estado_nombre}</Insignia>
  return <Insignia tono={TONO_ESTADO[item.estado] || 'neutro'}>{item.estado_nombre}</Insignia>
}

const SEMAFORO = {
  verde: ['bg-emerald-500', 'A tiempo'],
  ambar: ['bg-amber-500', 'En riesgo'],
  rojo: ['bg-red-500', 'Retrasado'],
}

/** Punto de color del semaforo con su texto. Sin valor (proyecto no en ejecucion) muestra un guion. */
export function Semaforo({ valor, conTexto = true }) {
  if (!valor) return <span className="text-xs text-slate-400">—</span>
  const [color, texto] = SEMAFORO[valor] || ['bg-slate-300', valor]
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300" title={`Semáforo: ${texto}`}>
      <span className={`size-2.5 shrink-0 rounded-full ${color}`} aria-hidden="true" />
      {conTexto ? texto : <span className="sr-only">{texto}</span>}
    </span>
  )
}

/** "Vence hoy", "Vence en 3 días", "Venció hace 2 días". */
export function Vencimiento({ item }) {
  if (item.tipo === 'consulta' || item.dias_restantes === null || item.dias_restantes === undefined) return null
  const d = item.dias_restantes
  const [texto, clase] = d < 0
    ? [`Venció hace ${-d} día${d === -1 ? '' : 's'}`, 'text-red-600 dark:text-red-400']
    : d === 0 ? ['Vence hoy', 'text-amber-600 dark:text-amber-400']
      : [`Vence en ${d} día${d === 1 ? '' : 's'}`, d <= 5 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-500']
  return <span className={`text-xs ${clase}`}>{texto}</span>
}

export const ACEPTA_ADJUNTOS = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar,.jpg,.jpeg,.png,.txt,.csv'

/** Selector de archivos adjuntos (hasta 10) con lista para quitar. */
export function SelectorAdjuntos({ archivos, onChange, error, deshabilitado }) {
  const entrada = useRef(null)
  const agregar = (lista) => {
    const nuevos = Array.from(lista || [])
    onChange([...archivos, ...nuevos].slice(0, 10))
    if (entrada.current) entrada.current.value = ''
  }
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={deshabilitado || archivos.length >= 10} onClick={() => entrada.current?.click()}
          className="inline-flex h-7 items-center gap-1.5 rounded-md border border-dashed border-slate-300 px-2.5 text-xs text-slate-600 hover:border-primario hover:text-primario disabled:opacity-50 dark:border-slate-600 dark:text-slate-300">
          <Paperclip className="size-3.5" /> Adjuntar archivos
        </button>
        <span className="text-xs text-slate-400">Hasta 10 archivos de 25 MB. Si sube uno con el mismo nombre, queda como nueva versión.</span>
      </div>
      {archivos.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {archivos.map((a, i) => (
            <li key={`${a.name}-${i}`} className="inline-flex max-w-full items-center gap-1 rounded-md bg-slate-100 py-0.5 pl-2 pr-1 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <span className="truncate">{a.name}</span>
              <span className="text-slate-400">{tamanoLegible(a.size)}</span>
              <button type="button" aria-label={`Quitar ${a.name}`} onClick={() => onChange(archivos.filter((_, j) => j !== i))}
                className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700">
                <X className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{error}</p>}
      <input ref={entrada} type="file" multiple accept={ACEPTA_ADJUNTOS} className="hidden" aria-label="Archivos adjuntos" onChange={(ev) => agregar(ev.target.files)} />
    </div>
  )
}

/** Primer error de los adjuntos ("adjuntos.0", "adjuntos"...) para mostrarlo junto al selector. */
export function errorAdjuntos(errores) {
  const clave = Object.keys(errores || {}).find((k) => k === 'adjuntos' || k.startsWith('adjuntos.'))
  return clave ? errores[clave] : undefined
}
