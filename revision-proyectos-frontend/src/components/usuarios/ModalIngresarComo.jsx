import { useEffect, useState } from 'react'
import { Info, LogIn, UserCog } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import Campo, { claseControl } from '@/components/common/Campo'
import { Aviso } from '@/components/common/Estados'
import Modal from '@/components/common/Modal'
import { useAuth } from '@/context/AuthContext'
import { erroresDeCampos, notificarError } from '@/utils/errores'

/** Perfiles con los que se puede abrir una sesion de soporte (nunca el de administrador). */
export function perfilesSoporte(usuario) {
  return (usuario?.roles || []).filter((r) => r.slug !== 'administrador')
}

/** Sesion de soporte: el administrador entra a la cuenta de otro usuario durante una hora como maximo. */
export default function ModalIngresarComo({ usuario, onCerrar }) {
  const { ingresarComo } = useAuth()
  const perfiles = perfilesSoporte(usuario)
  const [rolId, setRolId] = useState('')
  const [motivo, setMotivo] = useState('')
  const [errores, setErrores] = useState({})
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    if (usuario) {
      setRolId(perfilesSoporte(usuario)[0]?.id ?? '')
      setMotivo('')
      setErrores({})
    }
  }, [usuario])

  const enviar = async (e) => {
    e.preventDefault()
    setEnviando(true)
    try {
      const { data } = await api.post(`usuarios/${usuario.id}/ingresar-como`, { rol_id: rolId, motivo })
      await ingresarComo(data.token)
    } catch (error) {
      setErrores(erroresDeCampos(error))
      if (!Object.keys(erroresDeCampos(error)).length) notificarError(error, 'No se pudo abrir la sesión de soporte.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Modal
      abierto={!!usuario}
      onCerrar={onCerrar}
      titulo="Ingresar como este usuario"
      descripcion={usuario?.nombre_completo}
      icono={UserCog}
      bloquearCierre={enviando}
      pie={(
        <>
          <Boton variante="secundario" onClick={onCerrar} disabled={enviando}>Cancelar</Boton>
          <Boton type="submit" form="form-ingresar-como" icono={LogIn} cargando={enviando}>Ingresar</Boton>
        </>
      )}
    >
      <form id="form-ingresar-como" onSubmit={enviar} noValidate className="space-y-3">
        <Aviso icono={Info}>
          Verá el sistema como esta persona durante una hora como máximo. Todo lo que haga quedará registrado a su nombre
          como sesión de soporte, y la persona recibirá un aviso. No podrá cambiar su contraseña ni su verificación en dos pasos.
        </Aviso>
        <Campo etiqueta="Perfil" htmlFor="soporte-rol" requerido error={errores.rol_id}>
          <select id="soporte-rol" value={rolId} onChange={(e) => setRolId(Number(e.target.value))} className={claseControl(errores.rol_id)}>
            {perfiles.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
          </select>
        </Campo>
        <Campo etiqueta="Motivo" htmlFor="soporte-motivo" requerido error={errores.motivo} ayuda="Por ejemplo: revisar por qué no ve un entregable asignado.">
          <textarea id="soporte-motivo" rows={3} maxLength={300} value={motivo}
            onChange={(e) => { setMotivo(e.target.value); setErrores((x) => ({ ...x, motivo: undefined })) }}
            className={`${claseControl(errores.motivo)} h-auto py-2`} />
        </Campo>
      </form>
    </Modal>
  )
}
