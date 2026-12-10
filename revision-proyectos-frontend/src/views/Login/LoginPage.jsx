import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { ArrowLeft, Eye, EyeOff, LogIn, Moon, ShieldCheck, Sun, TriangleAlert, User } from 'lucide-react'
import Boton from '@/components/common/Boton'
import AvisoTemporal from '@/components/common/AvisoTemporal'
import { Aviso } from '@/components/common/Estados'
import FondoLogin from '@/components/common/FondoLogin'
import Logo from '@/components/common/Logo'
import { useAuth } from '@/context/AuthContext'
import { useSistema } from '@/context/SistemaContext'
import { useTema } from '@/context/TemaContext'
import { erroresDeCampos, mensajeError } from '@/utils/errores'
import { ahoraLima } from '@/utils/fechas'
import { iconoPorNombre } from '@/utils/iconos'

const CLAVE_RECORDAR = 'rp_login_recordado'

function leerRecordado() {
  try {
    return JSON.parse(localStorage.getItem(CLAVE_RECORDAR) || 'null')
  } catch {
    return null
  }
}

/** Panel izquierdo: presentacion del sistema (configurable). */
function PanelPresentacion() {
  const { config } = useSistema()
  const tarjetas = Array.isArray(config('login.tarjetas')) ? config('login.tarjetas') : []

  return (
    <section className="relative hidden overflow-hidden bg-primario lg:flex lg:w-1/2 lg:flex-col lg:justify-between lg:p-10">
      {/* Fondo: patron incluido o imagen subida (Configuracion > Portada y Login) */}
      <FondoLogin fondo={config('login.fondo', 'cuadricula')} imagen={config('login.fondo_imagen')} />

      <div className="relative">
        <Logo claro />
      </div>

      <div className="relative max-w-lg">
        <h1 className="text-3xl font-bold leading-tight text-white xl:text-4xl">
          {config('login.titulo')}
          <span className="block text-acento">{config('login.titulo_resaltado')}</span>
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-white/80">{config('login.descripcion')}</p>

        {tarjetas.length > 0 && (
          <div className="mt-8 grid grid-cols-3 gap-3">
            {tarjetas.slice(0, 3).map((t) => {
              const Icono = iconoPorNombre(t.icono)
              return (
                <div key={t.titulo} className="rounded-xl border border-white/15 bg-white/10 p-3 backdrop-blur-sm">
                  <Icono className="mb-2 size-5 text-acento" />
                  <p className="text-xs font-semibold text-white">{t.titulo}</p>
                  <p className="mt-0.5 text-xs leading-snug text-white/70">{t.texto}</p>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="relative flex flex-col gap-1 text-xs text-white/60 sm:flex-row sm:items-center sm:justify-between">
        <p>&copy; {ahoraLima().slice(0, 4)} {config('institucion.nombre')}</p>
        {/* Pie del desarrollador: solo si tiene texto; el enlace solo si tiene direccion. */}
        {config('institucion.desarrollado_por') && (
          <p>
            {config('institucion.desarrollado_url') ? (
              <a
                href={config('institucion.desarrollado_url')}
                target="_blank"
                rel="noopener noreferrer"
                className="text-white/70 hover:text-white hover:underline"
              >
                {config('institucion.desarrollado_por')}
              </a>
            ) : (
              config('institucion.desarrollado_por')
            )}
          </p>
        )}
      </div>
    </section>
  )
}

export default function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { login, verificarDosFactor } = useAuth()
  const { rolesLogin, config } = useSistema()
  // Sin eleccion de perfil, el servidor usa el primer perfil del usuario.
  const eligePerfil = config('login.mostrar_perfiles', true) !== false
  const { tema, alternarTema } = useTema()
  const recordado = leerRecordado()

  const [rolId, setRolId] = useState(() =>
    rolesLogin.some((r) => r.id === recordado?.rol_id) ? recordado.rol_id : rolesLogin[0]?.id ?? null)
  const [usuario, setUsuario] = useState(recordado?.usuario || '')
  const [password, setPassword] = useState('')
  const [verPassword, setVerPassword] = useState(false)
  const [recordar, setRecordar] = useState(!!recordado)
  const [enviando, setEnviando] = useState(false)
  const [errores, setErrores] = useState({})
  const [alerta, setAlerta] = useState(null)
  // Segundo paso (doble factor)
  const [desafio, setDesafio] = useState(null)
  const [codigo, setCodigo] = useState('')
  const [usarRecuperacion, setUsarRecuperacion] = useState(false)

  const recordarUsuario = () => {
    try {
      if (recordar) localStorage.setItem(CLAVE_RECORDAR, JSON.stringify({ usuario: usuario.trim(), rol_id: rolId }))
      else localStorage.removeItem(CLAVE_RECORDAR)
    } catch {
      // Sin almacenamiento local: solo no se recuerda el usuario.
    }
  }

  const entrar = (sesion) => {
    recordarUsuario()
    if (sesion.usuario.debe_cambiar_password) navigate('/cambiar-password', { replace: true })
    else if (sesion.debe_configurar_2fa) navigate('/configurar-2fa', { replace: true })
    else navigate(location.state?.desde || '/panel', { replace: true })
  }

  const enviarCodigo = async (e) => {
    e.preventDefault()
    setAlerta(null)
    if (!codigo.trim()) {
      setErrores({ codigo: usarRecuperacion ? 'Ingrese uno de sus códigos de recuperación.' : 'Ingrese el código de 6 dígitos.' })
      return
    }
    setEnviando(true)
    try {
      entrar(await verificarDosFactor(desafio, codigo.trim()))
    } catch (error) {
      if (error?.response?.data?.codigo === 'DESAFIO_VENCIDO') {
        setDesafio(null)
        setPassword('')
        setAlerta(mensajeError(error))
      } else {
        const campos = erroresDeCampos(error)
        if (campos.codigo) setErrores({ codigo: campos.codigo })
        else setAlerta(mensajeError(error, 'No se pudo verificar el código.'))
      }
      setCodigo('')
    } finally {
      setEnviando(false)
    }
  }

  const enviar = async (e) => {
    e.preventDefault()
    const faltantes = {}
    if (eligePerfil && !rolId) faltantes.rol_id = 'Seleccione el perfil con el que desea ingresar.'
    if (!usuario.trim()) faltantes.usuario = 'Ingrese su usuario o correo.'
    if (!password) faltantes.password = 'Ingrese su contraseña.'
    setErrores(faltantes)
    setAlerta(null)
    if (Object.keys(faltantes).length) return

    setEnviando(true)
    try {
      const resultado = await login({ ...(eligePerfil ? { rol_id: rolId } : {}), usuario: usuario.trim(), password, recordar })
      if (resultado.requiere_2fa) {
        setDesafio(resultado.desafio)
        setCodigo('')
        setUsarRecuperacion(false)
        setErrores({})
        return
      }
      entrar(resultado)
    } catch (error) {
      // El perfil se marca bajo el selector; usuario/contrasena incorrectos van en el aviso.
      const campos = erroresDeCampos(error)
      if (campos.rol_id) setErrores({ rol_id: campos.rol_id })
      else setAlerta(mensajeError(error, 'No se pudo iniciar sesión.'))
      setPassword('')
    } finally {
      setEnviando(false)
    }
  }

  const claseEntrada = (error) => `h-10 w-full rounded-lg border bg-slate-50 pl-3 pr-10 text-xs text-slate-800
    placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 dark:bg-slate-900 dark:text-slate-100
    ${error ? 'border-red-400 focus:ring-red-500/20' : 'border-slate-200 focus:border-primario focus:ring-primario-suave dark:border-slate-700'}`

  return (
    <div className={`flex min-h-dvh bg-white dark:bg-slate-950 ${config('login.panel_posicion') === 'derecha' ? 'flex-row-reverse' : ''}`}>
      <PanelPresentacion />

      <section className="relative flex flex-1 flex-col px-4 py-6 sm:px-8">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={alternarTema}
            aria-label={tema === 'oscuro' ? 'Usar tema claro' : 'Usar tema oscuro'}
            title={tema === 'oscuro' ? 'Usar tema claro' : 'Usar tema oscuro'}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {tema === 'oscuro' ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>
        </div>

        <div className="flex flex-1 items-center justify-center">
          {desafio ? (
            <form onSubmit={enviarCodigo} noValidate className="w-full max-w-sm">
              <div className="mb-6">
                <Logo tamano="lg" />
              </div>
              <span className="mb-3 flex size-10 items-center justify-center rounded-xl bg-primario-suave text-primario">
                <ShieldCheck className="size-5" />
              </span>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">Verificación en dos pasos</h2>
              <p className="mt-1 text-xs text-slate-500">
                {usarRecuperacion
                  ? 'Ingrese uno de los códigos de recuperación que guardó al activar la verificación.'
                  : 'Abra su aplicación autenticadora e ingrese el código de 6 dígitos.'}
              </p>

              {alerta && <Aviso tono="peligro" icono={TriangleAlert} className="mt-4">{alerta}</Aviso>}

              <div className="mt-4">
                <label htmlFor="codigo" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {usarRecuperacion ? 'Código de recuperación' : 'Código de verificación'}
                </label>
                <input
                  id="codigo"
                  autoFocus
                  value={codigo}
                  onChange={(e) => { setCodigo(e.target.value); setErrores({}) }}
                  inputMode={usarRecuperacion ? 'text' : 'numeric'}
                  autoComplete="one-time-code"
                  maxLength={usarRecuperacion ? 15 : 7}
                  placeholder={usarRecuperacion ? 'XXXXX-XXXXX' : '123456'}
                  className={`${claseEntrada(errores.codigo)} text-center font-mono tracking-widest`}
                />
                {errores.codigo && <p className="mt-1 text-xs text-red-600">{errores.codigo}</p>}
              </div>

              <button
                type="button"
                onClick={() => { setUsarRecuperacion((v) => !v); setCodigo(''); setErrores({}) }}
                className="mt-3 text-xs font-medium text-primario hover:underline"
              >
                {usarRecuperacion ? 'Usar el código de la aplicación' : 'No tengo mi teléfono: usar un código de recuperación'}
              </button>

              <Boton type="submit" tamano="lg" cargando={enviando} icono={ShieldCheck} className="mt-5 w-full">
                {enviando ? 'Verificando...' : 'Verificar'}
              </Boton>
              <Boton
                variante="fantasma"
                icono={ArrowLeft}
                className="mt-2 w-full"
                disabled={enviando}
                onClick={() => { setDesafio(null); setPassword(''); setAlerta(null); setErrores({}) }}
              >
                Volver
              </Boton>
            </form>
          ) : (
          <form onSubmit={enviar} noValidate className="w-full max-w-sm">
            <div className="mb-6">
              <Logo tamano="lg" />
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">Iniciar sesión</h2>
            <p className="mt-1 text-xs text-slate-500">{eligePerfil ? 'Seleccione su perfil e ingrese sus credenciales.' : 'Ingrese sus credenciales.'}</p>

            <AvisoTemporal texto={config('login.aviso_texto')} hasta={config('login.aviso_hasta')} className="mt-4" />

            {/* Selector de perfil (se puede ocultar en Configuracion) */}
            {eligePerfil && (<>
            <div
              role="radiogroup"
              aria-label="Perfil de ingreso"
              className={`mt-5 grid gap-1 rounded-xl border bg-slate-50 p-1 dark:bg-slate-900
                ${errores.rol_id ? 'border-red-300' : 'border-slate-200 dark:border-slate-800'}`}
              style={{ gridTemplateColumns: `repeat(${Math.min(Math.max(rolesLogin.length, 1), 4)}, minmax(0, 1fr))` }}
            >
              {rolesLogin.map((rol) => {
                const Icono = iconoPorNombre(rol.icono)
                const activo = rol.id === rolId
                return (
                  <button
                    key={rol.id}
                    type="button"
                    role="radio"
                    aria-checked={activo}
                    onClick={() => {
                      setRolId(rol.id)
                      setErrores((x) => ({ ...x, rol_id: undefined }))
                    }}
                    className={`flex flex-col items-center gap-1 rounded-lg px-2 py-2.5 text-xs transition-colors
                      ${activo
                        ? 'bg-white font-semibold text-primario shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700'
                        : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'}`}
                  >
                    <Icono className="size-4" />
                    <span className="w-full truncate text-center">{rol.nombre}</span>
                  </button>
                )
              })}
            </div>
            </>)}
            {errores.rol_id && <p className="mt-1 text-xs text-red-600">{errores.rol_id}</p>}

            {alerta && (
              <Aviso tono="peligro" icono={TriangleAlert} className="mt-4">{alerta}</Aviso>
            )}

            <div className="mt-4">
              <label htmlFor="usuario" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Usuario o correo
              </label>
              <div className="relative">
                <input
                  id="usuario"
                  value={usuario}
                  onChange={(e) => setUsuario(e.target.value)}
                  autoComplete="username"
                  placeholder="usuario o correo@institucion.pe"
                  className={claseEntrada(errores.usuario)}
                />
                <User className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              </div>
              {errores.usuario && <p className="mt-1 text-xs text-red-600">{errores.usuario}</p>}
            </div>

            <div className="mt-3">
              <label htmlFor="password" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Contraseña
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={verPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  placeholder="Su contraseña"
                  className={claseEntrada(errores.password)}
                />
                <button
                  type="button"
                  onClick={() => setVerPassword((v) => !v)}
                  aria-label={verPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600"
                >
                  {verPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
              {errores.password && <p className="mt-1 text-xs text-red-600">{errores.password}</p>}
            </div>

            <div className="mt-3 flex items-center justify-between gap-2">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={recordar}
                  onChange={(e) => setRecordar(e.target.checked)}
                  className="size-4 rounded border-slate-300 accent-[var(--primario)]"
                />
                Recordarme
              </label>
              <Link to="/recuperar" className="text-xs font-medium text-primario hover:underline">
                ¿Olvidó su contraseña?
              </Link>
            </div>

            <Boton type="submit" tamano="lg" cargando={enviando} icono={LogIn} className="mt-5 w-full">
              {enviando ? 'Ingresando...' : 'Ingresar'}
            </Boton>
          </form>
          )}
        </div>

        {config('portal.activo', true) && (
          <p className="mt-6 text-center text-xs text-slate-500">
            <Link to="/portal" className="font-medium text-primario hover:underline">Consultar proyectos y verificar constancias</Link>
          </p>
        )}
        {config('institucion.desarrollado_por') && (
          <p className="mt-6 text-center text-xs text-slate-400">
            {config('institucion.desarrollado_url') ? (
              <>
                {config('institucion.desarrollado_por')}{' · '}
                <a
                  href={config('institucion.desarrollado_url')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-primario hover:underline"
                >
                  {config('institucion.desarrollado_url').replace(/^https?:\/\//, '')}
                </a>
              </>
            ) : (
              config('institucion.desarrollado_por')
            )}
          </p>
        )}
      </section>
    </div>
  )
}
