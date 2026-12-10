import { Link } from 'react-router'
import { SearchX } from 'lucide-react'

export default function NoEncontradoPage() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="max-w-md text-center">
        <span className="mx-auto mb-3 flex size-11 items-center justify-center rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800">
          <SearchX className="size-5" />
        </span>
        <h1 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Página no encontrada</h1>
        <p className="mt-1 text-xs text-slate-500">La dirección que buscó no existe o fue movida.</p>
        <Link
          to="/panel"
          className="mt-4 inline-flex h-9 items-center rounded-lg bg-primario px-3.5 text-xs font-medium text-white dark:text-slate-950"
        >
          Ir al panel
        </Link>
      </div>
    </div>
  )
}
