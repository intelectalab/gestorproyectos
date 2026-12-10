import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Info, LayoutTemplate, Mail, Save, Send, ShieldCheck, SlidersHorizontal } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import Campo, { Casilla, claseControl } from '@/components/common/Campo'
import { Aviso, Cargando, ErrorCarga, Tarjeta } from '@/components/common/Estados'
import PageHeader from '@/components/common/PageHeader'
import PestanaPlantillasCorreo from '@/components/correo/PestanaPlantillasCorreo'
import { useAuth } from '@/context/AuthContext'
import { useSistema } from '@/context/SistemaContext'
import { erroresDeCampos, mensajeError, notificarError } from '@/utils/errores'

/** Correo de envio (SMTP). Solo lo ve el superadministrador. */
export default function CorreoPage() {
  const { e } = useSistema()
  const { usuario, puede } = useAuth()
  // El servidor exige permiso:correo,editar para guardar y para enviar la prueba.
  const editable = puede('correo', 'editar')
  const [respuesta, setRespuesta] = useState(null)
  const [datos, setDatos] = useState(null)
  const [pestana, setPestana] = useState('servidor') // 'servidor' | 'plantillas'
  const [errores, setErrores] = useState({})
  const [guardando, setGuardando] = useState(false)
  const [destino, setDestino] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [resultado, setResultado] = useState(null)

  const [errorCarga, setErrorCarga] = useState(null)

  const cargar = useCallback(async () => {
    setErrorCarga(null)
    try {
      const { data } = await api.get('correo')
      setRespuesta(data)
      setDatos({ ...data.valores, password: '' })
    } catch (error) {
      setErrorCarga(mensajeError(error, 'No se pudo cargar el correo de envío.'))
    }
  }, [])

  useEffect(() => {
    cargar()
    setDestino(usuario?.email || '')
  }, [cargar, usuario?.email])

  const poner = (campo, valor) => {
    setDatos((d) => ({ ...d, [campo]: valor }))
    setErrores((x) => ({ ...x, [campo]: undefined }))
  }

  const guardar = async (ev) => {
    ev.preventDefault()
    setGuardando(true)
    try {
      const { data } = await api.put('correo', { ...datos, puerto: datos.puerto === '' ? null : Number(datos.puerto) })
      toast.success(data.message)
      setErrores({})
      cargar()
    } catch (error) {
      setErrores(erroresDeCampos(error))
      notificarError(error, 'No se pudo guardar el correo de envío.')
    } finally {
      setGuardando(false)
    }
  }

  const probar = async () => {
    setEnviando(true)
    setResultado(null)
    try {
      const { data } = await api.post('correo/prueba', { destino })
      setResultado({ ok: true, texto: data.message })
    } catch (error) {
      setResultado({ ok: false, texto: mensajeError(error, 'No se pudo enviar el correo de prueba.') })
    } finally {
      setEnviando(false)
    }
  }

  if (errorCarga && !datos) return <ErrorCarga mensaje={errorCarga} onReintentar={cargar} />
  if (!datos) return <Cargando />

  return (
    <>
      <PageHeader
        icono={Mail}
        titulo={e('menu.correo')}
        descripcion="Configuración del servidor de envío (SMTP) y personalización visual de plantillas de correo."
      />

      <Aviso icono={ShieldCheck} className="mb-4">
        Solo el superadministrador ve esta pantalla. Ahora: {respuesta.envio_actual}
      </Aviso>

      {/* Pestañas del módulo */}
      <div className="mb-5 flex border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setPestana('servidor')}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition ${
            pestana === 'servidor'
              ? 'border-primario text-primario'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <SlidersHorizontal className="size-4" />
          Servidor SMTP
        </button>
        <button
          type="button"
          onClick={() => setPestana('plantillas')}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition ${
            pestana === 'plantillas'
              ? 'border-primario text-primario'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <LayoutTemplate className="size-4" />
          Plantillas de correo
        </button>
      </div>

      {pestana === 'servidor' && (
        <div className={`grid gap-4 ${editable ? 'lg:grid-cols-[1fr_340px]' : ''}`}>
          <Tarjeta className="p-4 sm:p-5">
            <form onSubmit={guardar} noValidate>
              <fieldset disabled={!editable} className="grid min-w-0 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Casilla id="co-activo" etiqueta="Usar este servidor de correo"
                    descripcion="Si está desactivado, el sistema usa la configuración del archivo .env del servidor."
                    checked={!!datos.activo} onChange={(v) => poner('activo', v)} />
                </div>
                <Campo etiqueta="Servidor SMTP" htmlFor="co-host" requerido={!!datos.activo} error={errores.host} className="sm:col-span-2">
                  <input id="co-host" value={datos.host || ''} onChange={(ev) => poner('host', ev.target.value)} maxLength={150}
                    placeholder="smtp.gmail.com" className={claseControl(errores.host)} />
                </Campo>
                <Campo etiqueta="Puerto" htmlFor="co-puerto" requerido={!!datos.activo} error={errores.puerto} ayuda="Normalmente 587 (TLS) o 465 (SSL).">
                  <input id="co-puerto" type="number" value={datos.puerto ?? ''} onChange={(ev) => poner('puerto', ev.target.value)} min={1} max={65535}
                    className={claseControl(errores.puerto)} />
                </Campo>
                <Campo etiqueta="Cifrado" htmlFor="co-cifrado" requerido error={errores.cifrado}>
                  <select id="co-cifrado" value={datos.cifrado} onChange={(ev) => poner('cifrado', ev.target.value)} className={claseControl(errores.cifrado)}>
                    <option value="tls">TLS</option>
                    <option value="ssl">SSL</option>
                    <option value="ninguno">Ninguno</option>
                  </select>
                </Campo>
                <Campo etiqueta="Usuario SMTP" htmlFor="co-usuario" error={errores.usuario}>
                  <input id="co-usuario" value={datos.usuario || ''} onChange={(ev) => poner('usuario', ev.target.value)} maxLength={150} autoComplete="off"
                    className={claseControl(errores.usuario)} />
                </Campo>
                <Campo etiqueta="Contraseña SMTP" htmlFor="co-password" error={errores.password}
                  ayuda={respuesta.tiene_password ? 'Hay una contraseña guardada. Déjela vacía para conservarla.' : 'Se guarda cifrada y no se vuelve a mostrar.'}>
                  <input id="co-password" type="password" value={datos.password} onChange={(ev) => poner('password', ev.target.value)} autoComplete="new-password"
                    placeholder={respuesta.tiene_password ? 'Contraseña guardada' : ''} className={claseControl(errores.password)} />
                </Campo>
                <Campo etiqueta="Correo del remitente" htmlFor="co-rem" requerido={!!datos.activo} error={errores.remitente_correo}>
                  <input id="co-rem" type="email" value={datos.remitente_correo || ''} onChange={(ev) => poner('remitente_correo', ev.target.value)} maxLength={150}
                    placeholder="no-responder@institucion.edu.pe" className={claseControl(errores.remitente_correo)} />
                </Campo>
                <Campo etiqueta="Nombre del remitente" htmlFor="co-nom" error={errores.remitente_nombre}>
                  <input id="co-nom" value={datos.remitente_nombre || ''} onChange={(ev) => poner('remitente_nombre', ev.target.value)} maxLength={120}
                    className={claseControl(errores.remitente_nombre)} />
                </Campo>
                {editable && (
                  <div className="flex justify-end sm:col-span-2">
                    <Boton type="submit" icono={Save} cargando={guardando}>Guardar</Boton>
                  </div>
                )}
              </fieldset>
            </form>
          </Tarjeta>

          {editable && (
            <Tarjeta className="h-fit p-4 sm:p-5">
              <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Correo de prueba</h2>
              <p className="mb-3 text-xs text-slate-500">Guarde primero los cambios y luego envíe una prueba.</p>
              <Campo etiqueta="Enviar a" htmlFor="co-destino">
                <input id="co-destino" type="email" value={destino} onChange={(ev) => setDestino(ev.target.value)} className={claseControl()} />
              </Campo>
              <Boton variante="secundario" icono={Send} cargando={enviando} disabled={!destino} onClick={probar} className="mt-3 w-full">
                Enviar prueba
              </Boton>
              {resultado && (
                <Aviso tono={resultado.ok ? 'info' : 'peligro'} icono={Info} className="mt-3">{resultado.texto}</Aviso>
              )}
            </Tarjeta>
          )}
        </div>
      )}

      {pestana === 'plantillas' && (
        <PestanaPlantillasCorreo editable={editable} />
      )}
    </>
  )
}
