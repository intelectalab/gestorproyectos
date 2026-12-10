import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { ArchiveRestore, KeyRound, Save } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import Campo, { Casilla, claseControl } from '@/components/common/Campo'
import { Aviso } from '@/components/common/Estados'
import Modal from '@/components/common/Modal'
import { datosPapelera, erroresDeCampos, notificarError } from '@/utils/errores'
import { iconoPorNombre } from '@/utils/iconos'

const VACIO = { nombre: '', descripcion: '', icono: 'UserCog', visible_login: true, activo: true }

export default function ModalRol({ abierto, rol, iconos = [], onCerrar, onGuardado }) {
  const [datos, setDatos] = useState(VACIO)
  const [errores, setErrores] = useState({})
  const [papelera, setPapelera] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const editando = !!rol

  useEffect(() => {
    if (!abierto) return
    setErrores({})
    setPapelera(null)
    setDatos(rol ? { nombre: rol.nombre, descripcion: rol.descripcion || '', icono: rol.icono || 'UserCog', visible_login: rol.visible_login, activo: rol.activo } : VACIO)
  }, [abierto, rol])

  const poner = (campo, valor) => {
    setDatos((d) => ({ ...d, [campo]: valor }))
    setErrores((x) => ({ ...x, [campo]: undefined }))
  }

  const guardar = async (ev) => {
    ev.preventDefault()
    setGuardando(true)
    setPapelera(null)
    try {
      const { data } = editando ? await api.put(`roles/${rol.id}`, datos) : await api.post('roles', datos)
      toast.success(data.message)
      onGuardado(data.rol)
    } catch (error) {
      setErrores(erroresDeCampos(error))
      if (datosPapelera(error)) setPapelera(error.response.data.message)
      else notificarError(error, 'No se pudo guardar el rol.')
    } finally {
      setGuardando(false)
    }
  }

  const esAdministrador = rol?.slug === 'administrador'

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      bloquearCierre={guardando}
      icono={KeyRound}
      titulo={editando ? 'Editar rol' : 'Nuevo rol'}
      descripcion={editando && rol.es_sistema ? 'Rol del sistema: su nombre se guarda como etiqueta global.' : 'Luego asigne sus permisos en la matriz.'}
      pie={
        <>
          <Boton variante="secundario" onClick={onCerrar} disabled={guardando}>Cancelar</Boton>
          <Boton type="submit" form="form-rol" cargando={guardando} icono={Save}>Guardar</Boton>
        </>
      }
    >
      <form id="form-rol" onSubmit={guardar} noValidate className="space-y-3">
        {papelera && <Aviso tono="aviso" icono={ArchiveRestore}>{papelera}</Aviso>}
        <Campo etiqueta="Nombre" htmlFor="r-nombre" requerido error={errores.nombre}>
          <input id="r-nombre" value={datos.nombre} onChange={(ev) => poner('nombre', ev.target.value)} maxLength={80} className={claseControl(errores.nombre)} />
        </Campo>
        <Campo etiqueta="Descripción" htmlFor="r-desc" error={errores.descripcion}>
          <input id="r-desc" value={datos.descripcion} onChange={(ev) => poner('descripcion', ev.target.value)} maxLength={255} className={claseControl(errores.descripcion)} />
        </Campo>
        <Campo etiqueta="Icono (se muestra en el login y en la barra superior)" error={errores.icono}>
          <div className="flex flex-wrap gap-1.5">
            {iconos.map((nombre) => {
              const Icono = iconoPorNombre(nombre)
              const activo = datos.icono === nombre
              return (
                <button
                  key={nombre}
                  type="button"
                  onClick={() => poner('icono', nombre)}
                  title={nombre}
                  aria-label={`Icono ${nombre}`}
                  aria-pressed={activo}
                  className={`flex size-9 items-center justify-center rounded-lg border transition-colors
                    ${activo ? 'border-primario bg-primario-suave text-primario' : 'border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800'}`}
                >
                  <Icono className="size-4" />
                </button>
              )
            })}
          </div>
        </Campo>
        <div className="grid gap-2 pt-1">
          <Casilla id="r-login" etiqueta="Mostrar en el login" descripcion="Aparece como opción al iniciar sesión."
            checked={datos.visible_login} onChange={(v) => poner('visible_login', v)} />
          <Casilla id="r-activo" etiqueta="Activo" descripcion={esAdministrador ? 'El rol administrador no se puede desactivar.' : 'Si se desactiva, nadie puede ingresar con este perfil.'}
            checked={datos.activo} onChange={(v) => poner('activo', v)} disabled={esAdministrador} />
        </div>
      </form>
    </Modal>
  )
}
