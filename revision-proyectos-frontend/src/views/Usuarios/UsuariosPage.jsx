import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { FileSpreadsheet, Plus, Search, Users } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import { claseControl } from '@/components/common/Campo'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { Cargando, EstadoVacio, Tarjeta } from '@/components/common/Estados'
import PageHeader from '@/components/common/PageHeader'
import Paginador from '@/components/common/Paginador'
import SelectBuscable from '@/components/common/SelectBuscable'
import ModalImportarUsuarios from '@/components/usuarios/ModalImportarUsuarios'
import ModalIngresarComo from '@/components/usuarios/ModalIngresarComo'
import ModalPasswordTemporal from '@/components/usuarios/ModalPasswordTemporal'
import ModalUsuario from '@/components/usuarios/ModalUsuario'
import TablaUsuarios from '@/components/usuarios/TablaUsuarios'
import { useAuth } from '@/context/AuthContext'
import { useSistema } from '@/context/SistemaContext'
import { notificarError } from '@/utils/errores'
import useListado from '@/utils/useListado'

export default function UsuariosPage() {
  const { puede } = useAuth()
  const { e } = useSistema()
  const listado = useListado('usuarios', { q: '', rol_id: '', area_id: '', estado: '' })
  const [opciones, setOpciones] = useState(null)
  const [modal, setModal] = useState({ abierto: false, id: null })
  const cerrarModal = useCallback(() => setModal({ abierto: false, id: null }), [])
  const [temporal, setTemporal] = useState(null)
  const [confirmar, setConfirmar] = useState(null)
  const [procesando, setProcesando] = useState(false)
  const [soporte, setSoporte] = useState(null)

  useEffect(() => {
    api.get('usuarios/opciones').then(({ data }) => setOpciones(data)).catch((err) => notificarError(err))
  }, [])

  const alGuardar = (data) => {
    cerrarModal()
    listado.recargar()
    if (data.password_temporal) {
      setTemporal({ nombre: data.usuario.nombre_completo, username: data.usuario.username, password: data.password_temporal })
    }
  }

  /** Acciones que piden confirmacion: eliminar, desbloquear, restablecer contrasena o doble factor. */
  const ejecutar = async () => {
    const { tipo, usuario } = confirmar
    setProcesando(true)
    try {
      if (tipo === 'eliminar') {
        const { data } = await api.delete(`usuarios/${usuario.id}`)
        toast.success(data.message)
      } else if (tipo === 'desbloquear') {
        const { data } = await api.post(`usuarios/${usuario.id}/desbloquear`)
        toast.success(data.message)
      } else if (tipo === 'restablecer2fa') {
        const { data } = await api.post(`usuarios/${usuario.id}/2fa/restablecer`)
        toast.success(data.message)
      } else {
        const { data } = await api.post(`usuarios/${usuario.id}/restablecer-password`)
        setTemporal({ nombre: usuario.nombre_completo, username: usuario.username, password: data.password_temporal })
      }
      setConfirmar(null)
      listado.recargar()
    } catch (error) {
      notificarError(error)
    } finally {
      setProcesando(false)
    }
  }

  const textosConfirmar = {
    eliminar: {
      titulo: 'Enviar a la Papelera',
      mensaje: 'El usuario no podrá ingresar y sus sesiones abiertas se cerrarán. Podrá restaurarlo desde la Papelera.',
      boton: 'Enviar a la Papelera', tono: 'peligro',
    },
    desbloquear: {
      titulo: 'Desbloquear cuenta',
      mensaje: 'La cuenta fue bloqueada por intentos fallidos. Al desbloquearla, la persona podrá volver a ingresar.',
      boton: 'Desbloquear', tono: 'normal',
    },
    restablecer: {
      titulo: 'Restablecer contraseña',
      mensaje: 'Se generará una contraseña temporal y se cerrarán las sesiones abiertas de la persona.',
      boton: 'Restablecer', tono: 'normal',
    },
    restablecer2fa: {
      titulo: 'Restablecer verificación en dos pasos',
      mensaje: 'Se quitará la verificación en dos pasos (por ejemplo, si la persona cambió de teléfono) y se cerrarán sus sesiones. Podrá activarla otra vez en Mi perfil.',
      boton: 'Restablecer', tono: 'peligro',
    },
  }
  const texto = confirmar ? textosConfirmar[confirmar.tipo] : null

  const [importar, setImportar] = useState(false)

  return (
    <>
      <PageHeader
        icono={Users}
        titulo={e('menu.usuarios')}
        descripcion="Personas con acceso al sistema y los perfiles que pueden usar."
        acciones={puede('usuarios', 'crear') && (
          <>
            <Boton variante="secundario" icono={FileSpreadsheet} onClick={() => setImportar(true)}>Importar desde Excel</Boton>
            <Boton icono={Plus} onClick={() => setModal({ abierto: true, id: null })} disabled={!opciones}>
              Nuevo {e('termino.usuario').toLowerCase()}
            </Boton>
          </>
        )}
      />
      <ModalImportarUsuarios abierto={importar} onCerrar={() => setImportar(false)} onImportado={listado.recargar} />

      <Tarjeta>
        <div className="grid gap-2 border-b border-slate-100 p-3 sm:grid-cols-2 lg:grid-cols-[1fr_180px_200px_160px] dark:border-slate-800">
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input
              value={listado.filtros.q}
              onChange={(ev) => listado.cambiarFiltro('q', ev.target.value)}
              placeholder="Buscar por nombre, usuario, correo, documento o centro de estudios"
              aria-label="Buscar usuarios"
              className={`${claseControl()} pl-9`}
            />
          </div>
          <SelectBuscable
            opciones={(opciones?.roles || []).map((r) => ({ valor: r.id, etiqueta: r.nombre }))}
            valor={listado.filtros.rol_id}
            onChange={(v) => listado.cambiarFiltro('rol_id', v)}
            placeholder="Todos los perfiles"
            permitirVacio
          />
          <SelectBuscable
            opciones={(opciones?.areas || []).map((a) => ({ valor: a.id, etiqueta: a.nombre }))}
            valor={listado.filtros.area_id}
            onChange={(v) => listado.cambiarFiltro('area_id', v)}
            placeholder={`Todas las ${e('campo.area', 'plural').toLowerCase()}`}
            permitirVacio
          />
          <select
            value={listado.filtros.estado}
            onChange={(ev) => listado.cambiarFiltro('estado', ev.target.value)}
            aria-label="Filtrar por estado"
            className={claseControl()}
          >
            <option value="">Todos los estados</option>
            <option value="activo">Activos</option>
            <option value="inactivo">Inactivos</option>
            <option value="bloqueado">Bloqueados</option>
          </select>
        </div>

        {listado.cargando && !listado.respuesta ? (
          <Cargando />
        ) : listado.datos.length === 0 ? (
          <EstadoVacio titulo="No se encontraron usuarios" descripcion="Pruebe con otros filtros o registre un usuario nuevo." />
        ) : (
          <div className={listado.cargando ? 'opacity-60 transition-opacity' : ''}>
            <TablaUsuarios
              usuarios={listado.datos}
              onEditar={(u) => setModal({ abierto: true, id: u.id })}
              onEliminar={(u) => setConfirmar({ tipo: 'eliminar', usuario: u })}
              onDesbloquear={(u) => setConfirmar({ tipo: 'desbloquear', usuario: u })}
              onRestablecer={(u) => setConfirmar({ tipo: 'restablecer', usuario: u })}
              onRestablecer2fa={(u) => setConfirmar({ tipo: 'restablecer2fa', usuario: u })}
              onIngresarComo={setSoporte}
            />
          </div>
        )}
        <Paginador pagina={listado.respuesta} onCambiar={listado.setPagina} onPorPagina={listado.setPorPagina} />
      </Tarjeta>

      <ModalUsuario
        abierto={modal.abierto}
        usuarioId={modal.id}
        opciones={opciones}
        onCerrar={cerrarModal}
        onGuardado={alGuardar}
      />
      <ModalPasswordTemporal datos={temporal} onCerrar={() => setTemporal(null)} />
      <ModalIngresarComo usuario={soporte} onCerrar={() => setSoporte(null)} />
      <ConfirmDialog
        abierto={!!confirmar}
        titulo={texto?.titulo}
        mensaje={<><p className="mb-1 font-medium">{confirmar?.usuario?.nombre_completo}</p><p>{texto?.mensaje}</p></>}
        textoConfirmar={texto?.boton}
        tono={texto?.tono}
        cargando={procesando}
        onConfirmar={ejecutar}
        onCancelar={() => setConfirmar(null)}
      />
    </>
  )
}
