import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { ArrowRightLeft, Check, ChevronDown, Crown, HelpCircle, KeyRound, LogOut, Menu, Moon, Sun, UserRound } from 'lucide-react'
import ModalAutoayuda from '@/components/ayuda/ModalAutoayuda'
import Avatar from '@/components/common/Avatar'
import Campana from '@/components/notificaciones/Campana'
import { useAuth } from '@/context/AuthContext'
import { useAyuda } from '@/context/AyudaContext'
import { useSistema } from '@/context/SistemaContext'
import { useTema } from '@/context/TemaContext'
import { notificarError } from '@/utils/errores'
import { iconoPorNombre } from '@/utils/iconos'

/** Cierra un menu desplegable al hacer clic fuera. */
function useClicFuera(abierto, cerrar) {
  const ref = useRef(null)
  useEffect(() => {
    if (!abierto) return
    const alClic = (e) => {
      if (!ref.current?.contains(e.target)) cerrar()
    }
    document.addEventListener('mousedown', alClic)
    return () => document.removeEventListener('mousedown', alClic)
  }, [abierto, cerrar])
  return ref
}

export default function Topbar({ onAbrirMenu }) {
  const navigate = useNavigate()
  const { sesion, usuario, rolActivo, logout, cambiarRol, salirSoporte } = useAuth()
  const { abrirAyuda } = useAyuda()
  const { tema, alternarTema } = useTema()
  const { e } = useSistema()
  const [menuUsuario, setMenuUsuario] = useState(false)
  const [menuRoles, setMenuRoles] = useState(false)
  const [cambiando, setCambiando] = useState(false)
  const refUsuario = useClicFuera(menuUsuario, () => setMenuUsuario(false))
  const refRoles = useClicFuera(menuRoles, () => setMenuRoles(false))
  const roles = sesion?.roles || []
  const IconoRol = iconoPorNombre(rolActivo?.icono)

  const elegirRol = async (rol) => {
    setMenuRoles(false)
    if (rol.id === rolActivo?.id) return
    setCambiando(true)
    try {
      await cambiarRol(rol.id)
    } catch (e) {
      notificarError(e, 'No se pudo cambiar de perfil.')
    } finally {
      setCambiando(false)
    }
  }

  return (
    <>
      <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-slate-200 bg-white/90 px-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
      <button
        type="button"
        onClick={onAbrirMenu}
        aria-label="Abrir menú"
        className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden dark:hover:bg-slate-800"
      >
        <Menu className="size-5" />
      </button>

      <div className="flex-1" />

      {/* Perfil activo y cambio de perfil si tiene varios */}
      <div className="relative" ref={refRoles}>
        <button
          type="button"
          disabled={roles.length < 2 || cambiando}
          onClick={() => setMenuRoles((v) => !v)}
          title={roles.length > 1 ? 'Cambiar de perfil' : 'Perfil activo'}
          className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition ${
            usuario?.es_superadmin
              ? 'border-amber-300 bg-amber-50/70 text-amber-900 shadow-xs enabled:hover:bg-amber-100/80 dark:border-amber-700/60 dark:bg-amber-950/30 dark:text-amber-200 dark:enabled:hover:bg-amber-950/50'
              : 'border-slate-200 bg-white text-slate-600 enabled:hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:enabled:hover:bg-slate-800'
          } disabled:cursor-default`}
        >
          <IconoRol className={`size-3.5 ${usuario?.es_superadmin ? 'text-amber-600 dark:text-amber-400' : 'text-acento'}`} />
          <span className="hidden sm:inline font-semibold">{rolActivo?.nombre}</span>
          {roles.length > 1 && <ArrowRightLeft className="size-3.5 text-slate-400" />}
        </button>
        {menuRoles && (
          <div className="absolute right-0 mt-1.5 w-56 rounded-2xl border border-slate-200/90 bg-white/95 p-1.5 shadow-xl shadow-slate-900/10 backdrop-blur-sm dark:border-slate-700/80 dark:bg-slate-900/95 dark:shadow-black/50">
            <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Trabajar como</p>
            {roles.map((rol) => {
              const Icono = iconoPorNombre(rol.icono)
              return (
                <button
                  key={rol.id}
                  type="button"
                  onClick={() => elegirRol(rol)}
                  className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium transition-all ${
                    rol.id === rolActivo?.id
                      ? 'bg-primario-suave/70 text-primario'
                      : 'text-slate-700 hover:bg-slate-100/80 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icono className="size-4 text-slate-400" />
                  <span className="flex-1 text-left">{rol.nombre}</span>
                  {rol.id === rolActivo?.id && <Check className="size-4 text-primario" />}
                </button>
              )
            })}
          </div>
        )}
      </div>

      <Campana />

      <button
        type="button"
        onClick={() => abrirAyuda()}
        title="Manual de uso y Autoayuda"
        aria-label="Manual de uso y Autoayuda"
        className="rounded-xl p-2 text-slate-500 transition-all hover:bg-slate-100/80 hover:text-primario active:scale-95 dark:text-slate-400 dark:hover:bg-slate-800"
      >
        <HelpCircle className="size-4" />
      </button>

      <button
        type="button"
        onClick={alternarTema}
        title={tema === 'oscuro' ? 'Usar tema claro' : 'Usar tema oscuro'}
        aria-label={tema === 'oscuro' ? 'Usar tema claro' : 'Usar tema oscuro'}
        className="rounded-xl p-2 text-slate-500 transition-all hover:bg-slate-100/80 active:scale-95 dark:text-slate-400 dark:hover:bg-slate-800"
      >
        {tema === 'oscuro' ? <Sun className="size-4" /> : <Moon className="size-4" />}
      </button>

      <div className="relative" ref={refUsuario}>
        <button
          type="button"
          onClick={() => setMenuUsuario((v) => !v)}
          className="flex items-center gap-2 rounded-xl py-1 pl-1 pr-2 transition-all hover:bg-slate-100/80 active:scale-98 dark:hover:bg-slate-800"
          aria-label="Menú de usuario"
        >
          <Avatar usuarioId={usuario?.id} fotoId={usuario?.foto_id} nombre={usuario?.nombre_completo} />
          <span className="hidden max-w-40 truncate text-xs font-medium text-slate-700 md:inline dark:text-slate-200">
            {usuario?.nombre_completo}
          </span>
          <ChevronDown className="size-3.5 text-slate-400" />
        </button>
        {menuUsuario && (
          <div className="absolute right-0 mt-1.5 w-60 rounded-2xl border border-slate-200/90 bg-white/95 p-1.5 shadow-xl shadow-slate-900/10 backdrop-blur-sm dark:border-slate-700/80 dark:bg-slate-900/95 dark:shadow-black/50">
            <div className="border-b border-slate-100 p-2.5 dark:border-slate-800">
              <div className="flex items-center justify-between gap-1.5">
                <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">{usuario?.nombre_completo}</p>
                {usuario?.es_superadmin && (
                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md border border-amber-300 bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-800 dark:border-amber-700/60 dark:bg-amber-900/50 dark:text-amber-300">
                    <Crown className="size-2.5" /> Super
                  </span>
                )}
              </div>
              <p className="truncate text-xs text-slate-500">{usuario?.email}</p>
              <div className="mt-1.5">
                <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                  usuario?.es_superadmin
                    ? 'border border-amber-200/80 bg-amber-50 text-amber-800 dark:border-amber-800/40 dark:bg-amber-950/40 dark:text-amber-300'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}>
                  {rolActivo?.nombre || 'Usuario'}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setMenuUsuario(false)
                navigate('/mi-perfil')
              }}
              className="flex w-full items-center gap-2 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <UserRound className="size-4 text-slate-400" /> {e('menu.perfil')}
            </button>
            {!sesion?.soporte && (
              <button
                type="button"
                onClick={() => {
                  setMenuUsuario(false)
                  navigate('/cambiar-password')
                }}
                className="flex w-full items-center gap-2 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <KeyRound className="size-4 text-slate-400" /> Cambiar contraseña
              </button>
            )}
            {/* En soporte, salir vuelve a la cuenta del administrador en lugar de cerrar todo. */}
            <button
              type="button"
              onClick={sesion?.soporte ? () => { setMenuUsuario(false); salirSoporte() } : logout}
              className="flex w-full items-center gap-2 px-3 py-2 text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
            >
              <LogOut className="size-4" /> {sesion?.soporte ? 'Volver a mi cuenta' : 'Cerrar sesión'}
            </button>
          </div>
        )}
      </div>
    </header>

    <ModalAutoayuda />
    </>
  )
}
