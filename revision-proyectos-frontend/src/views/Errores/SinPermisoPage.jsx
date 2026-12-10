import { Link } from 'react-router'
import { ShieldAlert } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'

export default function SinPermisoPage() {
  const { rolActivo, sesion } = useAuth()
  const otrosPerfiles = (sesion?.roles?.length || 0) > 1

  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="max-w-md text-center">
        <span className="mx-auto mb-3 flex size-11 items-center justify-center rounded-full bg-amber-50 text-amber-600 dark:bg-amber-950/40">
          <ShieldAlert className="size-5" />
        </span>
        <h1 className="text-sm font-semibold text-slate-800 dark:text-slate-100">No tiene acceso a esta sección</h1>
        <p className="mt-1 text-xs text-slate-500">
          El perfil &quot;{rolActivo?.nombre}&quot; no tiene permiso para ver esta pantalla.
          {otrosPerfiles ? ' Puede cambiar de perfil desde la barra superior.' : ' Si lo necesita, pídalo al administrador.'}
        </p>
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
