import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Copy, Download, KeyRound, RefreshCw, ShieldCheck, ShieldOff, Smartphone, TriangleAlert } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import Campo, { claseControl } from '@/components/common/Campo'
import { Aviso, Cargando, ErrorCarga } from '@/components/common/Estados'
import Insignia from '@/components/common/Insignia'
import Modal from '@/components/common/Modal'
import { useAuth } from '@/context/AuthContext'
import { useSistema } from '@/context/SistemaContext'
import { erroresDeCampos, mensajeError, notificarError } from '@/utils/errores'
import { formatearFechaHora } from '@/utils/fechas'

/** Codigos de recuperacion recien generados, para copiar o guardar en un archivo. */
export function CodigosRecuperacion({ codigos }) {
  const { config } = useSistema()
  const texto = codigos.join('\n')

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto)
      toast.success('Códigos copiados.')
    } catch {
      toast.error('No se pudo copiar. Selecciónelos y cópielos a mano.')
    }
  }

  const guardar = () => {
    const contenido = `Códigos de recuperación - ${config('institucion.nombre_sistema')}\n`
      + 'Cada código sirve una sola vez para ingresar si no tiene su teléfono.\n\n' + texto + '\n'
    const url = URL.createObjectURL(new Blob([contenido], { type: 'text/plain;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'codigos-recuperacion.txt'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-3">
      <Aviso tono="aviso" icono={TriangleAlert}>
        Guárdelos en un lugar seguro: no se volverán a mostrar. Cada código sirve una sola vez para ingresar si pierde su teléfono.
      </Aviso>
      <ul className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
        {codigos.map((c) => <li key={c} className="text-center tracking-wider">{c}</li>)}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Boton variante="secundario" tamano="sm" icono={Copy} onClick={copiar}>Copiar</Boton>
        <Boton variante="secundario" tamano="sm" icono={Download} onClick={guardar}>Guardar en archivo</Boton>
      </div>
    </div>
  )
}

/** Pide la contrasena antes de desactivar o generar nuevos codigos. */
function ModalConfirmarPassword({ abierto, titulo, descripcion, textoBoton, tono, onCerrar, onConfirmar }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    if (abierto) {
      setPassword('')
      setError(null)
    }
  }, [abierto])

  const enviar = async (e) => {
    e.preventDefault()
    setEnviando(true)
    try {
      await onConfirmar(password)
    } catch (err) {
      setError(erroresDeCampos(err).password || null)
      if (!erroresDeCampos(err).password) notificarError(err, 'No se pudo completar la operación.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={titulo}
      descripcion={descripcion}
      icono={KeyRound}
      tamano="sm"
      bloquearCierre={enviando}
      pie={(
        <>
          <Boton variante="secundario" onClick={onCerrar} disabled={enviando}>Cancelar</Boton>
          <Boton type="submit" form="form-confirmar-password" variante={tono === 'peligro' ? 'peligro' : 'primario'} cargando={enviando}>{textoBoton}</Boton>
        </>
      )}
    >
      <form id="form-confirmar-password" onSubmit={enviar} noValidate>
        <Campo etiqueta="Su contraseña" htmlFor="confirmar-password" requerido error={error}>
          <input id="confirmar-password" type="password" autoComplete="current-password" autoFocus value={password}
            onChange={(e) => { setPassword(e.target.value); setError(null) }} className={claseControl(error)} />
        </Campo>
      </form>
    </Modal>
  )
}

/**
 * Activar, desactivar y regenerar codigos de la verificacion en dos pasos.
 * alActivar: se llama despues de que la persona guardo sus codigos.
 */
export default function SeccionDosFactor({ alActivar }) {
  const { refrescar } = useAuth()
  const [estado, setEstado] = useState(null)
  const [alta, setAlta] = useState(null)
  const [codigo, setCodigo] = useState('')
  const [errorCodigo, setErrorCodigo] = useState(null)
  const [codigos, setCodigos] = useState(null)
  const [trabajando, setTrabajando] = useState(false)
  const [modal, setModal] = useState(null)
  const [errorCarga, setErrorCarga] = useState(null)

  const cargar = useCallback(async () => {
    setErrorCarga(null)
    try {
      const { data } = await api.get('perfil/2fa')
      setEstado(data)
    } catch (error) {
      setErrorCarga(mensajeError(error, 'No se pudo consultar la verificación en dos pasos.'))
    }
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  const iniciar = async () => {
    setTrabajando(true)
    try {
      const { data } = await api.post('perfil/2fa/iniciar')
      setAlta(data)
      setCodigo('')
      setErrorCodigo(null)
    } catch (error) {
      notificarError(error, 'No se pudo iniciar la activación.')
    } finally {
      setTrabajando(false)
    }
  }

  const confirmar = async (e) => {
    e.preventDefault()
    if (!/^\d{6}$/.test(codigo.replace(/\s/g, ''))) {
      setErrorCodigo('Ingrese los 6 dígitos que muestra su aplicación.')
      return
    }
    setTrabajando(true)
    try {
      const { data } = await api.post('perfil/2fa/confirmar', { codigo })
      toast.success(data.message)
      setAlta(null)
      setCodigos(data.codigos)
      await cargar()
      await refrescar()
    } catch (error) {
      setErrorCodigo(erroresDeCampos(error).codigo || null)
      if (!erroresDeCampos(error).codigo) notificarError(error, 'No se pudo activar.')
    } finally {
      setTrabajando(false)
    }
  }

  const desactivar = async (password) => {
    const { data } = await api.post('perfil/2fa/desactivar', { password })
    toast.success(data.message)
    setModal(null)
    setCodigos(null)
    await cargar()
    await refrescar()
  }

  const regenerar = async (password) => {
    const { data } = await api.post('perfil/2fa/codigos', { password })
    toast.success(data.message)
    setModal(null)
    setCodigos(data.codigos)
    await cargar()
  }

  if (errorCarga && !estado) return <ErrorCarga mensaje={errorCarga} onReintentar={cargar} />
  if (!estado) return <Cargando />

  // Recien activado o regenerado: se muestran los codigos una sola vez.
  if (codigos) {
    return (
      <div className="space-y-3">
        <CodigosRecuperacion codigos={codigos} />
        <Boton icono={ShieldCheck} onClick={() => { setCodigos(null); alActivar?.() }}>Ya los guardé</Boton>
      </div>
    )
  }

  if (alta) {
    return (
      <form onSubmit={confirmar} noValidate className="space-y-4">
        <ol className="list-decimal space-y-1 pl-4 text-xs text-slate-600 dark:text-slate-300">
          <li>Instale en su teléfono una aplicación autenticadora (Google Authenticator, Microsoft Authenticator u otra).</li>
          <li>En la aplicación, elija agregar una cuenta y escanee el código QR.</li>
          <li>Escriba el código de 6 dígitos que muestra la aplicación.</li>
        </ol>
        <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
          <img src={alta.qr} alt="Código QR para la aplicación autenticadora" className="size-44 rounded-lg border border-slate-200 bg-white p-2" />
          <div className="min-w-0 flex-1 space-y-3">
            <div>
              <p className="text-xs text-slate-500">Si no puede escanear, ingrese esta clave a mano:</p>
              <p className="mt-1 break-all rounded-md bg-slate-50 px-2 py-1.5 font-mono text-xs tracking-wider text-slate-700 dark:bg-slate-800 dark:text-slate-200">{alta.secreto}</p>
            </div>
            <Campo etiqueta="Código de la aplicación" htmlFor="codigo-2fa" requerido error={errorCodigo}>
              <input id="codigo-2fa" inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={codigo}
                onChange={(e) => { setCodigo(e.target.value.replace(/[^\d ]/g, '')); setErrorCodigo(null) }}
                placeholder="123456" className={`${claseControl(errorCodigo)} max-w-40 text-center font-mono tracking-widest`} />
            </Campo>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Boton type="submit" icono={ShieldCheck} cargando={trabajando}>Activar</Boton>
          <Boton variante="fantasma" onClick={() => setAlta(null)} disabled={trabajando}>Cancelar</Boton>
        </div>
      </form>
    )
  }

  return (
    <div className="space-y-3">
      {estado.activo ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Insignia tono="exito" icono={ShieldCheck}>Activa</Insignia>
            <span className="text-xs text-slate-500">desde {formatearFechaHora(estado.activo_desde)}</span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Al iniciar sesión se le pedirá el código de su aplicación autenticadora.
            Le quedan <strong>{estado.codigos_restantes}</strong> códigos de recuperación.
          </p>
          {estado.codigos_restantes <= 2 && (
            <Aviso tono="aviso" icono={TriangleAlert}>Le quedan pocos códigos de recuperación. Genere nuevos.</Aviso>
          )}
          <div className="flex flex-wrap gap-2">
            <Boton variante="secundario" icono={RefreshCw} onClick={() => setModal('codigos')}>Generar nuevos códigos</Boton>
            {!estado.requerido && (
              <Boton variante="secundario" icono={ShieldOff} onClick={() => setModal('desactivar')}>Desactivar</Boton>
            )}
          </div>
          {estado.requerido && (
            <p className="text-xs text-slate-400">Su perfil exige la verificación en dos pasos. Si cambió de teléfono, pida al administrador que la restablezca.</p>
          )}
        </>
      ) : (
        <>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Además de su contraseña, se le pedirá un código que genera su teléfono. Así nadie puede entrar
            a su cuenta solo con la contraseña.
          </p>
          <Boton icono={Smartphone} cargando={trabajando} onClick={iniciar}>Activar verificación en dos pasos</Boton>
        </>
      )}

      <ModalConfirmarPassword
        abierto={modal === 'codigos'}
        titulo="Generar nuevos códigos"
        descripcion="Los códigos anteriores dejarán de servir."
        textoBoton="Generar"
        onCerrar={() => setModal(null)}
        onConfirmar={regenerar}
      />
      <ModalConfirmarPassword
        abierto={modal === 'desactivar'}
        titulo="Desactivar la verificación en dos pasos"
        descripcion="Su cuenta quedará protegida solo con la contraseña."
        textoBoton="Desactivar"
        tono="peligro"
        onCerrar={() => setModal(null)}
        onConfirmar={desactivar}
      />
    </div>
  )
}
