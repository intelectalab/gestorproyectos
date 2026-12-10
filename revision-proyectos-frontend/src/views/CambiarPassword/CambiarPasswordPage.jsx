import { useState } from 'react'
import { useNavigate } from 'react-router'
import toast from 'react-hot-toast'
import { ArrowLeft, Check, KeyRound, LogOut, ShieldAlert } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import Campo, { claseControl } from '@/components/common/Campo'
import { Aviso, Tarjeta } from '@/components/common/Estados'
import Logo from '@/components/common/Logo'
import RequisitosPassword from '@/components/seguridad/RequisitosPassword'
import { useAuth } from '@/context/AuthContext'
import { erroresDeCampos, notificarError } from '@/utils/errores'

/**
 * Cambio de contrasena. Es obligatorio cuando el usuario tiene una contrasena temporal.
 */
export default function CambiarPasswordPage() {
  const navigate = useNavigate()
  const { sesion, usuario, actualizarSesion, logout } = useAuth()
  const obligatorio = !!usuario?.debe_cambiar_password
  const vencida = !!usuario?.password_vencida
  const [datos, setDatos] = useState({ password_actual: '', password: '', password_confirmation: '' })
  const [errores, setErrores] = useState({})
  const [guardando, setGuardando] = useState(false)

  const cambiar = (campo) => (e) => {
    setDatos((d) => ({ ...d, [campo]: e.target.value }))
    setErrores((x) => ({ ...x, [campo]: undefined }))
  }

  const enviar = async (e) => {
    e.preventDefault()
    setGuardando(true)
    try {
      const { data } = await api.post('auth/cambiar-password', datos)
      actualizarSesion(data.sesion)
      toast.success(data.message)
      navigate('/panel', { replace: true })
    } catch (error) {
      setErrores(erroresDeCampos(error))
      notificarError(error, 'No se pudo cambiar la contraseña.')
    } finally {
      setGuardando(false)
    }
  }

  const coincide = datos.password_confirmation && datos.password === datos.password_confirmation

  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-50 p-4 dark:bg-slate-950">
      <div className="w-full max-w-md">
        <div className="mb-5 flex justify-center">
          <Logo tamano="lg" />
        </div>
        <Tarjeta className="p-5">
          <div className="mb-4 flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-xl bg-primario-suave text-primario">
              <KeyRound className="size-5" />
            </span>
            <div>
              <h1 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Cambiar contraseña</h1>
              <p className="text-xs text-slate-500">{usuario?.nombre_completo}</p>
            </div>
          </div>

          {obligatorio && (
            <Aviso tono="aviso" icono={ShieldAlert} className="mb-4">
              {vencida
                ? 'Su contraseña venció. Por seguridad, cree una nueva antes de continuar.'
                : 'Por seguridad, debe cambiar su contraseña temporal antes de usar el sistema.'}
            </Aviso>
          )}

          <form onSubmit={enviar} noValidate className="space-y-3">
            <Campo etiqueta="Contraseña actual" htmlFor="actual" requerido error={errores.password_actual}>
              <input id="actual" type="password" autoComplete="current-password" value={datos.password_actual}
                onChange={cambiar('password_actual')} className={claseControl(errores.password_actual)} />
            </Campo>
            <Campo etiqueta="Nueva contraseña" htmlFor="nueva" requerido error={errores.password}>
              <input id="nueva" type="password" autoComplete="new-password" value={datos.password}
                onChange={cambiar('password')} className={claseControl(errores.password)} />
            </Campo>
            <RequisitosPassword politica={sesion?.politica_password} valor={datos.password} />
            <Campo
              etiqueta="Confirmar nueva contraseña"
              htmlFor="confirmar"
              requerido
              error={errores.password_confirmation || (datos.password_confirmation && !coincide ? 'Las contraseñas no coinciden.' : null)}
            >
              <input id="confirmar" type="password" autoComplete="new-password" value={datos.password_confirmation}
                onChange={cambiar('password_confirmation')} className={claseControl(datos.password_confirmation && !coincide)} />
            </Campo>

            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-between">
              {obligatorio ? (
                <Boton variante="fantasma" icono={LogOut} onClick={logout}>Cerrar sesión</Boton>
              ) : (
                <Boton variante="fantasma" icono={ArrowLeft} onClick={() => navigate(-1)}>Volver</Boton>
              )}
              <Boton type="submit" cargando={guardando} icono={Check}>Guardar contraseña</Boton>
            </div>
          </form>
        </Tarjeta>
        <p className="mt-3 text-center text-xs text-slate-400">Al cambiarla se cerrarán sus otras sesiones abiertas.</p>
      </div>
    </div>
  )
}
