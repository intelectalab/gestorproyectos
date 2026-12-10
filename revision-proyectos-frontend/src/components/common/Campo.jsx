/** Clases de los controles de formulario, con estado de error. */
export function claseControl(error) {
  return `w-full h-9.5 rounded-xl border bg-white px-3.5 text-xs text-slate-800 placeholder:text-slate-400
    shadow-2xs transition-all duration-150 outline-none
    disabled:cursor-not-allowed disabled:bg-slate-100 disabled:opacity-60
    dark:bg-slate-900/90 dark:text-slate-100 dark:disabled:bg-slate-800/80
    ${error
      ? 'border-rose-400 focus:border-rose-500 focus:ring-4 focus:ring-rose-500/15'
      : 'border-slate-200/90 hover:border-slate-300 focus:border-primario focus:ring-4 focus:ring-primario/15 focus:shadow-xs dark:border-slate-700/80 dark:hover:border-slate-600'}`
}

/** Etiqueta + control + mensaje de error o ayuda. */
export default function Campo({ etiqueta, htmlFor, requerido, error, ayuda, className = '', children }) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {etiqueta && (
        <label htmlFor={htmlFor} className="text-xs font-semibold tracking-tight text-slate-700 dark:text-slate-200">
          {etiqueta}
          {requerido && <span className="ml-1 font-bold text-rose-500">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p className="flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">{error}</p>
      ) : (
        ayuda && <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">{ayuda}</p>
      )}
    </div>
  )
}

/** Casilla de verificacion con texto. */
export function Casilla({ etiqueta, descripcion, checked, onChange, disabled, id }) {
  return (
    <label htmlFor={id} className={`flex items-start gap-2.5 rounded-lg p-1 transition-colors ${disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-800/40'}`}>
      <input
        id={id}
        type="checkbox"
        checked={!!checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 size-4 rounded-md border-slate-300 accent-[var(--primario)] transition-all cursor-pointer focus:ring-2 focus:ring-primario/20"
      />
      <span className="select-none">
        <span className="text-xs font-medium text-slate-700 dark:text-slate-200">{etiqueta}</span>
        {descripcion && <span className="block text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">{descripcion}</span>}
      </span>
    </label>
  )
}
