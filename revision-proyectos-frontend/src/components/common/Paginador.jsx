import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react'

/**
 * Paginador para respuestas paginadas de Laravel
 * ({ current_page, last_page, total, from, to, per_page }).
 */
export default function Paginador({ pagina, onCambiar, onPorPagina, opcionesPorPagina = [10, 15, 25, 50] }) {
  if (!pagina || !pagina.total) return null
  const { current_page: actual, last_page: ultima, total, from, to, per_page: porPagina } = pagina

  const boton = (destino, Icono, titulo) => (
    <button
      type="button"
      title={titulo}
      aria-label={titulo}
      disabled={destino < 1 || destino > ultima || destino === actual}
      onClick={() => onCambiar(destino)}
      className="inline-flex size-8 items-center justify-center rounded-lg border border-slate-200/90 bg-white text-slate-600 shadow-2xs transition-all hover:bg-slate-50 hover:border-slate-300 hover:text-slate-900 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 disabled:shadow-none dark:border-slate-700/80 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
    >
      <Icono className="size-4" />
    </button>
  )

  return (
    <div className="flex flex-col gap-2.5 border-t border-slate-200/80 bg-slate-50/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900/40">
      <p className="text-xs text-slate-500 dark:text-slate-400">
        Mostrando <span className="font-semibold text-slate-700 dark:text-slate-200">{from}</span> a <span className="font-semibold text-slate-700 dark:text-slate-200">{to}</span> de <span className="font-semibold text-slate-700 dark:text-slate-200">{total}</span> registro{total === 1 ? '' : 's'}
      </p>
      <div className="flex items-center gap-1.5">
        {onPorPagina && (
          <select
            value={porPagina}
            onChange={(e) => onPorPagina(Number(e.target.value))}
            aria-label="Registros por página"
            className="mr-1 h-8 rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs text-slate-700 shadow-2xs transition-all hover:border-slate-300 focus:border-primario focus:outline-none focus:ring-3 focus:ring-primario/15 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {opcionesPorPagina.map((n) => <option key={n} value={n}>{n} por página</option>)}
          </select>
        )}
        {boton(1, ChevronsLeft, 'Primera página')}
        {boton(actual - 1, ChevronLeft, 'Página anterior')}
        <span className="rounded-lg bg-slate-100/90 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
          {actual} / {ultima}
        </span>
        {boton(actual + 1, ChevronRight, 'Página siguiente')}
        {boton(ultima, ChevronsRight, 'Última página')}
      </div>
    </div>
  )
}

