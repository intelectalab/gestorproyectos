const TONOS = {
  neutro: 'bg-slate-100 text-slate-700 border border-slate-200/70 dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700/60',
  primario: 'bg-primario-suave text-primario border border-primario-borde font-semibold',
  exito: 'bg-emerald-50 text-emerald-700 border border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/50',
  aviso: 'bg-amber-50 text-amber-800 border border-amber-200/80 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/50 font-medium',
  peligro: 'bg-rose-50 text-rose-700 border border-rose-200/80 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/50 font-medium',
}

/** Etiqueta pequeña de estado. */
export default function Insignia({ tono = 'neutro', icono: Icono, children, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-medium tracking-tight shadow-2xs ${TONOS[tono]} ${className}`}>
      {Icono && <Icono className="size-3 shrink-0" />}
      {children}
    </span>
  )
}
