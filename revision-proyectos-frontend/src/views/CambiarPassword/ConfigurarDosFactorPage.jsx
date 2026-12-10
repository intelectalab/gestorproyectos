import { useNavigate } from 'react-router'
import { LogOut, ShieldAlert, ShieldCheck } from 'lucide-react'
import Boton from '@/components/common/Boton'
import { Aviso, Tarjeta } from '@/components/common/Estados'
import Logo from '@/components/common/Logo'
import SeccionDosFactor from '@/components/seguridad/DosFactor'
import { useAuth } from '@/context/AuthContext'

/** Activacion obligatoria del doble factor cuando el perfil activo lo exige. */
export default function ConfigurarDosFactorPage() {
  const navigate = useNavigate()
  const { usuario, rolActivo, logout } = useAuth()

  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-50 p-4 dark:bg-slate-950">
      <div className="w-full max-w-lg">
        <div className="mb-5 flex justify-center">
          <Logo tamano="lg" />
        </div>
        <Tarjeta className="p-5">
          <div className="mb-4 flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-xl bg-primario-suave text-primario">
              <ShieldCheck className="size-5" />
            </span>
            <div>
              <h1 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Verificación en dos pasos</h1>
              <p className="text-xs text-slate-500">{usuario?.nombre_completo}</p>
            </div>
          </div>
          <Aviso tono="aviso" icono={ShieldAlert} className="mb-4">
            El perfil &quot;{rolActivo?.nombre}&quot; exige la verificación en dos pasos. Actívela para continuar.
          </Aviso>
          <SeccionDosFactor alActivar={() => navigate('/panel', { replace: true })} />
          <div className="mt-5 border-t border-slate-100 pt-3 dark:border-slate-800">
            <Boton variante="fantasma" icono={LogOut} onClick={logout}>Cerrar sesión</Boton>
          </div>
        </Tarjeta>
      </div>
    </div>
  )
}
