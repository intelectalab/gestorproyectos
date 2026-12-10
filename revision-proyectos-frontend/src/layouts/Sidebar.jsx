import { NavLink } from 'react-router'
import { BookOpen, Crown, X } from 'lucide-react'
import Logo from '@/components/common/Logo'
import { useAuth } from '@/context/AuthContext'
import { iconoPorNombre } from '@/utils/iconos'

/** Menu lateral armado con los modulos permitidos del rol activo. */
export default function Sidebar({ abierto, onCerrar }) {
  const { sesion, usuario } = useAuth()
  const menu = sesion?.menu || []

  return (
    <>
      {abierto && (
        <div className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden" onClick={onCerrar} aria-hidden="true" />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform
          dark:border-slate-800 dark:bg-slate-900 lg:static lg:z-auto lg:translate-x-0
          ${abierto ? 'translate-x-0' : '-translate-x-full'}`}
        aria-label="Menú principal"
      >
        <div className="flex h-14 items-center justify-between gap-2 border-b border-slate-100 px-4 dark:border-slate-800">
          <Logo />
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar menú"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 lg:hidden dark:hover:bg-slate-800"
          >
            <X className="size-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3">
          {menu.map((grupo) => (
            <div key={grupo.nombre} className="mb-4">
              <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">{grupo.nombre}</p>
              <ul className="space-y-1">
                {grupo.modulos.map((modulo) => {
                  const Icono = iconoPorNombre(modulo.icono)
                  return (
                    <li key={modulo.slug}>
                      <NavLink
                        to={modulo.ruta}
                        onClick={onCerrar}
                        className={({ isActive }) =>
                          `flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium transition-all ${
                            isActive
                              ? 'bg-primario-suave/80 font-semibold text-primario shadow-2xs border border-primario-borde'
                              : 'border border-transparent text-slate-600 hover:bg-slate-100/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/60 dark:hover:text-slate-100'
                          }`
                        }
                      >
                        <Icono className="size-4 shrink-0" />
                        <span className="truncate">{modulo.nombre}</span>
                      </NavLink>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t border-slate-100 p-2.5 space-y-1.5 dark:border-slate-800">
          <NavLink
            to="/ayuda"
            onClick={onCerrar}
            className={({ isActive }) =>
              `flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium transition-all ${
                isActive
                  ? 'bg-primario-suave/80 font-semibold text-primario shadow-2xs border border-primario-borde'
                  : 'border border-transparent text-slate-600 hover:bg-slate-100/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/60 dark:hover:text-slate-100'
              }`
            }
          >
            <BookOpen className="size-4 shrink-0 text-primario" />
            <span className="truncate">Manual y Autoayuda</span>
          </NavLink>
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 px-2.5 py-1.5 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
            Perfil activo:{' '}
            <span className={usuario?.es_superadmin ? 'inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400' : 'font-semibold text-acento'}>
              {usuario?.es_superadmin && <Crown className="size-3 text-amber-500" />}
              {sesion?.rol_activo?.nombre}
            </span>
          </div>
        </div>
      </aside>
    </>
  )
}
