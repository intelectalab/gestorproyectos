import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ArrowLeft, Check, KeyRound, MailCheck, Send } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import Campo, { claseControl } from '@/components/common/Campo'
import { Aviso, Tarjeta } from '@/components/common/Estados'
import Logo from '@/components/common/Logo'
import RequisitosPassword from '@/components/seguridad/RequisitosPassword'
import { useSistema } from '@/context/SistemaContext'
import { erroresDeCampos, mensajeError, notificarError } from '@/utils/errores'

function Marco({ icono: Icono, titulo, descripcion, children }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-50 p-4 dark:bg-slate-950">
      <div className="w-full max-w-md">
        <div className="mb-5 flex justify-center">
          <Logo tamano="lg" />
        </div>
        <Tarjeta className="p-5">
          <div className="mb-4 flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-xl bg-primario-suave text-primario">
              <Icono className="size-5" />
            </span>
            <div>
              <h1 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{titulo}</h1>
              <p className="text-xs text-slate-500">{descripcion}</p>
            </div>
          </div>
          {children}
        </Tarjeta>
        <p className="mt-4 text-center text-xs">
          <Link to="/login" className="inline-flex items-center gap-1 font-medium text-primario hover:underline">
            <ArrowLeft className="size-3.5" /> Volver a iniciar sesión
          </Link>
        </p>
      </div>
    </div>
  )
}

/** Pide un enlace por correo para crear una nueva contrasena. */
export function RecuperarPage() {
  const [usuario, setUsuario] = useState('')
  const [error, setError] = useState(null)
  const [enviando, setEnviando] = useState(false)
  const [respuesta, setRespuesta] = useState(null)

  const enviar = async (e) => {
    e.preventDefault()
    if (!usuario.trim()) {
      setError('Ingrese su usuario o correo.')
      return
    }
    setEnviando(true)
    try {
      const { data } = await api.post('auth/recuperar', { usuario: usuario.trim() })
      setRespuesta(data.message)
    } catch (err) {
      setError(erroresDeCampos(err).usuario || null)
      if (!erroresDeCampos(err).usuario) notificarError(err, 'No se pudo enviar el pedido.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Marco icono={KeyRound} titulo="¿Olvidó su contraseña?" descripcion="Le enviaremos un enlace a su correo para crear una nueva.">
      {respuesta ? (
        <Aviso tono="exito" icono={MailCheck}>{respuesta}</Aviso>
      ) : (
        <form onSubmit={enviar} noValidate className="space-y-3">
          <Campo etiqueta="Usuario o correo" htmlFor="recuperar-usuario" requerido error={error}>
            <input id="recuperar-usuario" autoComplete="username" autoFocus value={usuario}
              onChange={(e) => { setUsuario(e.target.value); setError(null) }} className={claseControl(error)} />
          </Campo>
          <p className="text-xs text-slate-400">
            Si su cuenta no tiene correo registrado, pida al administrador que restablezca su contraseña.
          </p>
          <Boton type="submit" icono={Send} cargando={enviando} className="w-full">Enviar enlace</Boton>
        </form>
      )}
    </Marco>
  )
}

/** Crea la nueva contrasena con el enlace recibido por correo. */
export function RestablecerPage() {
  const [params] = useSearchParams()
  const { politicaPassword } = useSistema()
  const token = params.get('token') || ''
  const email = params.get('email') || ''
  const [datos, setDatos] = useState({ password: '', password_confirmation: '' })
  const [errores, setErrores] = useState({})
  const [enviando, setEnviando] = useState(false)
  const [alerta, setAlerta] = useState(null)
  const [listo, setListo] = useState(null)

  const cambiar = (campo) => (e) => {
    setDatos((d) => ({ ...d, [campo]: e.target.value }))
    setErrores((x) => ({ ...x, [campo]: undefined }))
  }

  const enviar = async (e) => {
    e.preventDefault()
    setEnviando(true)
    setAlerta(null)
    try {
      const { data } = await api.post('auth/restablecer', { token, email, ...datos })
      setListo(data.message)
    } catch (err) {
      const campos = erroresDeCampos(err)
      setErrores(campos)
      if (!campos.password && !campos.password_confirmation) setAlerta(mensajeError(err, 'No se pudo cambiar la contraseña.'))
    } finally {
      setEnviando(false)
    }
  }

  if (!token || !email) {
    return (
      <Marco icono={KeyRound} titulo="Enlace incompleto" descripcion="Abra el enlace tal como llegó a su correo.">
        <Aviso tono="peligro">El enlace no tiene todos sus datos. Pida uno nuevo desde &quot;¿Olvidó su contraseña?&quot;.</Aviso>
        <Link to="/recuperar" className="mt-3 inline-block text-xs font-medium text-primario hover:underline">Pedir un enlace nuevo</Link>
      </Marco>
    )
  }

  const coincide = datos.password_confirmation && datos.password === datos.password_confirmation

  return (
    <Marco icono={KeyRound} titulo="Crear nueva contraseña" descripcion={email}>
      {listo ? (
        <div className="space-y-3">
          <Aviso tono="exito" icono={Check}>{listo}</Aviso>
          <Link to="/login" className="inline-block text-xs font-medium text-primario hover:underline">Ir a iniciar sesión</Link>
        </div>
      ) : (
        <form onSubmit={enviar} noValidate className="space-y-3">
          {alerta && (
            <Aviso tono="peligro">
              {alerta} <Link to="/recuperar" className="font-medium underline">Pedir un enlace nuevo</Link>
            </Aviso>
          )}
          <Campo etiqueta="Nueva contraseña" htmlFor="nueva" requerido error={errores.password}>
            <input id="nueva" type="password" autoComplete="new-password" value={datos.password}
              onChange={cambiar('password')} className={claseControl(errores.password)} />
          </Campo>
          <RequisitosPassword politica={politicaPassword} valor={datos.password} />
          <Campo etiqueta="Confirmar nueva contraseña" htmlFor="confirmar" requerido
            error={errores.password_confirmation || (datos.password_confirmation && !coincide ? 'Las contraseñas no coinciden.' : null)}>
            <input id="confirmar" type="password" autoComplete="new-password" value={datos.password_confirmation}
              onChange={cambiar('password_confirmation')} className={claseControl(datos.password_confirmation && !coincide)} />
          </Campo>
          <Boton type="submit" icono={Check} cargando={enviando} className="w-full">Guardar contraseña</Boton>
          <p className="text-center text-xs text-slate-400">Se cerrarán todas sus sesiones abiertas.</p>
        </form>
      )}
    </Marco>
  )
}
