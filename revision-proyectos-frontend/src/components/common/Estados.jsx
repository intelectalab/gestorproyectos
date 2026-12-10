import { Inbox, LoaderCircle, RefreshCw, TriangleAlert } from 'lucide-react'

/** Indicador de carga dentro de una tarjeta o pagina. */
export function Cargando({ texto = 'Cargando...', className = '' }) {
  return (
    <div className={`flex items-center justify-center gap-2 py-10 text-xs text-slate-500 ${className}`}>
      <LoaderCircle className="size-4 animate-spin text-primario" />
      {texto}
    </div>
  )
}

/** La primera carga fallo: muestra el motivo del servidor y permite reintentar. */
export function ErrorCarga({ mensaje = 'No se pudo cargar la información.', onReintentar, className = '' }) {
  return (
    <div role="alert" className={`flex flex-col items-center justify-center gap-2 px-4 py-12 text-center ${className}`}>
      <span className="flex size-10 items-center justify-center rounded-full bg-red-50 text-red-500 dark:bg-red-950/40">
        <TriangleAlert className="size-5" />
      </span>
      <p className="max-w-sm text-xs text-slate-600 dark:text-slate-300">{mensaje}</p>
      {onReintentar && (
        <button type="button" onClick={onReintentar}
          className="mt-1 inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
          <RefreshCw className="size-3.5" /> Reintentar
        </button>
      )}
    </div>
  )
}

/** Mensaje cuando una lista no tiene registros. */
export function EstadoVacio({ titulo = 'No hay registros', descripcion, icono: Icono = Inbox, accion }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center">
      <span className="flex size-10 items-center justify-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800">
        <Icono className="size-5" />
      </span>
      <p className="text-xs font-medium text-slate-700 dark:text-slate-200">{titulo}</p>
      {descripcion && <p className="max-w-sm text-xs text-slate-500">{descripcion}</p>}
      {accion}
    </div>
  )
}

/** Tarjeta blanca con borde, base de todas las secciones. */
export function Tarjeta({ className = '', children }) {
  return (
    <div className={`rounded-xl border border-slate-200/80 bg-white shadow-xs transition-shadow dark:border-slate-800 dark:bg-slate-900/90 dark:shadow-none ${className}`}>
      {children}
    </div>
  )
}

/** Aviso informativo dentro de una pagina o formulario. */
export function Aviso({ tono = 'info', icono: Icono, titulo, children, className = '' }) {
  const tonos = {
    info: 'border-primario-borde bg-primario-suave/80 text-slate-800 dark:text-slate-200',
    aviso: 'border-amber-200/90 bg-amber-50/80 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200',
    peligro: 'border-rose-200/90 bg-rose-50/80 text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200',
    exito: 'border-emerald-200/90 bg-emerald-50/80 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200',
  }
  return (
    <div role={tono === 'peligro' ? 'alert' : undefined} className={`flex items-start gap-3 rounded-xl border p-3.5 text-xs leading-relaxed shadow-2xs ${tonos[tono]} ${className}`}>
      {Icono && <Icono className="mt-0.5 size-4.5 shrink-0" />}
      <div className="min-w-0 flex-1">
        {titulo && <p className="mb-0.5 font-bold tracking-tight">{titulo}</p>}
        <div>{children}</div>
      </div>
    </div>
  )
}
