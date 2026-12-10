import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { LogOut, ShieldCheck } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import { Casilla } from '@/components/common/Campo'
import { Cargando } from '@/components/common/Estados'
import Modal from '@/components/common/Modal'
import ContenidoHtml from '@/components/editor/ContenidoHtml'
import { useAuth } from '@/context/AuthContext'
import { notificarError } from '@/utils/errores'

/**
 * Politica de privacidad (Ley 29733). Mientras la persona no acepte la version vigente,
 * esta ventana no se puede cerrar: solo aceptar o cerrar sesion.
 */
export default function ModalPolitica() {
  const { usuario, sesion, actualizarSesion, logout } = useAuth()
  const abierto = !!usuario?.debe_aceptar_politica
  const [politica, setPolitica] = useState(null)
  const [conforme, setConforme] = useState(false)
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (!abierto) return
    setConforme(false)
    api.get('perfil/politica').then(({ data }) => setPolitica(data)).catch((error) => notificarError(error))
  }, [abierto])

  const aceptar = async () => {
    setGuardando(true)
    try {
      const { data } = await api.post('perfil/politica')
      toast.success(data.message)
      actualizarSesion({ ...sesion, usuario: { ...sesion.usuario, debe_aceptar_politica: false } })
    } catch (error) {
      notificarError(error)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal abierto={abierto} onCerrar={() => {}} bloquearCierre tamano="lg" icono={ShieldCheck}
      titulo="Política de privacidad y tratamiento de datos personales"
      descripcion="Para continuar, lea y acepte la política (Ley N.° 29733)."
      pie={<>
        <Boton variante="fantasma" icono={LogOut} className="mr-auto" onClick={logout} disabled={guardando}>Cerrar sesión</Boton>
        <Boton icono={ShieldCheck} cargando={guardando} disabled={!conforme || !politica} onClick={aceptar}>Aceptar y continuar</Boton>
      </>}>
      {!politica ? <Cargando /> : (
        <div className="space-y-3">
          <div className="max-h-[50vh] overflow-y-auto rounded-lg border border-slate-200 p-3 dark:border-slate-700">
            <ContenidoHtml html={politica.texto} />
          </div>
          <p className="text-xs text-slate-500">Versión {politica.version}{politica.aceptada_version ? ` · usted aceptó la versión ${politica.aceptada_version}` : ''}</p>
          <Casilla id="politica-acepto" etiqueta="Leí la política y acepto el tratamiento de mis datos personales." checked={conforme} onChange={setConforme} />
        </div>
      )}
    </Modal>
  )
}
