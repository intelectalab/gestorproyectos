/** Encabezado de pagina: icono, titulo, descripcion y acciones a la derecha. */
export default function PageHeader({ titulo, descripcion, icono: Icono, acciones }) {
  return (
    <div className="mb-6 flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-3.5">
        {Icono && (
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primario-suave text-primario shadow-2xs border border-primario-borde">
            <Icono className="size-5" />
          </span>
        )}
        <div className="min-w-0">
          <h1 className="truncate text-lg font-bold tracking-tight text-slate-900 dark:text-white">{titulo}</h1>
          {descripcion && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{descripcion}</p>}
        </div>
      </div>
      {acciones && <div className="flex flex-wrap items-center gap-2">{acciones}</div>}
    </div>
  )
}
