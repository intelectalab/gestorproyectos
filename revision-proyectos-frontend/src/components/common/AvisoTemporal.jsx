import { useEffect, useState } from 'react'
import { CalendarClock } from 'lucide-react'
import { avisoVigente } from '@/utils/apariencia'
import { ahoraLima, formatearFechaHora } from '@/utils/fechas'

/**
 * Aviso temporal del login (por ejemplo, mantenimiento programado). Deja de verse solo
 * al llegar su fecha de fin (hora de Lima), aunque la pagina siga abierta.
 */
export default function AvisoTemporal({ texto, hasta, className = '' }) {
  const [ahora, setAhora] = useState(ahoraLima)
  useEffect(() => {
    if (!texto || !hasta) return undefined
    const reloj = setInterval(() => setAhora(ahoraLima()), 30000)
    return () => clearInterval(reloj)
  }, [texto, hasta])
  if (!avisoVigente(texto, hasta, ahora)) return null
  return (
    <div role="status" className={`flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200 ${className}`}>
      <CalendarClock className="mt-0.5 size-4 shrink-0" />
      <div>
        <p className="whitespace-pre-line">{texto}</p>
        <p className="mt-0.5 text-[11px] opacity-80">Hasta el {formatearFechaHora(String(hasta).replace('T', ' '))} (hora de Lima)</p>
      </div>
    </div>
  )
}
