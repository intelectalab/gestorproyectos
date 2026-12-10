import { LoaderCircle } from 'lucide-react'

const VARIANTES = {
  primario: 'bg-primario text-white shadow-xs hover:bg-primario-hover hover:shadow-sm active:scale-[0.98] border border-transparent font-semibold dark:text-slate-950',
  secundario: 'bg-white text-slate-700 border border-slate-200/90 shadow-2xs hover:bg-slate-50 hover:border-slate-300 active:scale-[0.98] dark:bg-slate-900 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-800 dark:hover:border-slate-600 font-medium',
  peligro: 'bg-rose-600 text-white shadow-xs hover:bg-rose-700 hover:shadow-sm active:scale-[0.98] border border-transparent font-semibold',
  acento: 'bg-acento text-white shadow-xs hover:opacity-95 hover:shadow-sm active:scale-[0.98] border border-transparent font-semibold',
  fantasma: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 active:scale-[0.98] dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100 border border-transparent',
}

const TAMANOS = {
  sm: 'h-7.5 px-3 gap-1.5 rounded-lg text-xs',
  md: 'h-9 px-4 gap-2 rounded-xl text-xs',
  lg: 'h-10.5 px-5 gap-2.5 rounded-xl text-sm font-medium',
}

/** Boton del sistema. icono: componente de lucide-react. */
export default function Boton({
  variante = 'primario', tamano = 'md', cargando = false, icono: Icono, children, className = '', disabled, type = 'button', ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || cargando}
      className={`inline-flex items-center justify-center font-medium transition-all duration-150
        focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primario
        disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none ${VARIANTES[variante]} ${TAMANOS[tamano]} ${className}`}
      {...props}
    >
      {cargando ? <LoaderCircle className="size-4 animate-spin" /> : Icono && <Icono className="size-4 shrink-0" />}
      {children}
    </button>
  )
}

/** Boton solo con icono (acciones de tabla). titulo se usa como texto accesible y ayuda. */
export function BotonIcono({ icono: Icono, titulo, tono = 'normal', className = '', ...props }) {
  const tonos = {
    normal: 'text-slate-500 hover:bg-slate-100 hover:text-primario hover:border-slate-300 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100',
    peligro: 'text-slate-500 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 dark:text-slate-400 dark:hover:bg-rose-950/40 dark:hover:text-rose-400',
  }
  return (
    <button
      type="button"
      title={titulo}
      aria-label={titulo}
      className={`inline-flex size-8 items-center justify-center rounded-lg border border-transparent transition-all duration-150 active:scale-95 disabled:opacity-40 ${tonos[tono]} ${className}`}
      {...props}
    >
      <Icono className="size-4" />
    </button>
  )
}
