import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { EyeOff, KeyRound, Pencil, Plus, Trash2 } from 'lucide-react'
import api from '@/api/axios'
import Boton, { BotonIcono } from '@/components/common/Boton'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { Cargando, EstadoVacio, Tarjeta } from '@/components/common/Estados'
import Insignia from '@/components/common/Insignia'
import PageHeader from '@/components/common/PageHeader'
import MatrizPermisos from '@/components/roles/MatrizPermisos'
import ModalRol from '@/components/roles/ModalRol'
import { useAuth } from '@/context/AuthContext'
import { useSistema } from '@/context/SistemaContext'
import { notificarError } from '@/utils/errores'
import { iconoPorNombre } from '@/utils/iconos'

export default function RolesPage() {
  const { puede, refrescar } = useAuth()
  const { e, recargar: recargarSistema } = useSistema()
  const [roles, setRoles] = useState(null)
  const [iconos, setIconos] = useState([])
  const [seleccionado, setSeleccionado] = useState(null)
  const [modal, setModal] = useState({ abierto: false, rol: null })
  const [eliminar, setEliminar] = useState(null)
  const [eliminando, setEliminando] = useState(false)

  const cargar = useCallback(async () => {
    try {
      const { data } = await api.get('roles')
      setRoles(data.roles)
      setIconos(data.iconos)
      setSeleccionado((s) => data.roles.find((r) => r.id === s?.id) || data.roles[0] || null)
    } catch (error) {
      notificarError(error, 'No se pudieron cargar los roles.')
      setRoles([])
    }
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  const alGuardar = async (rol) => {
    setModal({ abierto: false, rol: null })
    await cargar()
    setSeleccionado(rol)
    // El nombre de un rol del sistema es una etiqueta: se refrescan login, menu y sesion.
    recargarSistema()
    refrescar().catch(() => {})
  }

  const confirmarEliminar = async () => {
    setEliminando(true)
    try {
      const { data } = await api.delete(`roles/${eliminar.id}`)
      toast.success(data.message)
      setEliminar(null)
      setSeleccionado(null)
      cargar()
    } catch (error) {
      notificarError(error)
    } finally {
      setEliminando(false)
    }
  }

  return (
    <>
      <PageHeader
        icono={KeyRound}
        titulo={e('menu.roles')}
        descripcion="Defina qué puede ver y hacer cada perfil en cada módulo."
        acciones={puede('roles', 'crear') && (
          <Boton icono={Plus} onClick={() => setModal({ abierto: true, rol: null })}>Nuevo rol</Boton>
        )}
      />

      {!roles ? (
        <Cargando />
      ) : roles.length === 0 ? (
        <Tarjeta><EstadoVacio titulo="No hay roles registrados" /></Tarjeta>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
          <Tarjeta className="h-fit">
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {roles.map((rol) => {
                const Icono = iconoPorNombre(rol.icono)
                const activo = seleccionado?.id === rol.id
                return (
                  <li key={rol.id}>
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setSeleccionado(rol)}
                      onKeyDown={(ev) => (ev.key === 'Enter' || ev.key === ' ') && setSeleccionado(rol)}
                      className={`flex cursor-pointer items-start gap-3 px-3 py-3 transition-colors first:rounded-t-xl last:rounded-b-xl
                        ${activo ? 'bg-primario-suave' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'}`}
                    >
                      <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${activo ? 'bg-primario text-white dark:text-slate-950' : 'bg-slate-100 text-slate-500 dark:bg-slate-800'}`}>
                        <Icono className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className={`truncate text-xs font-semibold ${activo ? 'text-primario' : 'text-slate-800 dark:text-slate-100'}`}>{rol.nombre}</p>
                        <p className="text-xs text-slate-500">{rol.usuarios_count} usuario{rol.usuarios_count === 1 ? '' : 's'}</p>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {rol.es_sistema && <Insignia>Sistema</Insignia>}
                          {!rol.activo && <Insignia tono="peligro">Inactivo</Insignia>}
                          {!rol.visible_login && <Insignia tono="aviso" icono={EyeOff}>Oculto en login</Insignia>}
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-0.5" onClick={(ev) => ev.stopPropagation()}>
                        {puede('roles', 'editar') && (
                          <BotonIcono icono={Pencil} titulo="Editar rol" onClick={() => setModal({ abierto: true, rol })} />
                        )}
                        {puede('roles', 'eliminar') && !rol.es_sistema && (
                          <BotonIcono icono={Trash2} titulo="Enviar a la Papelera" tono="peligro" onClick={() => setEliminar(rol)} />
                        )}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          </Tarjeta>

          <Tarjeta>
            {seleccionado ? (
              <>
                <div className="border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                  <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Permisos de &quot;{seleccionado.nombre}&quot;</h2>
                  <p className="text-xs text-slate-500">{seleccionado.descripcion || 'Marque las acciones permitidas en cada módulo.'}</p>
                </div>
                <MatrizPermisos key={seleccionado.id} rol={seleccionado} />
              </>
            ) : (
              <EstadoVacio titulo="Seleccione un rol" descripcion="Elija un rol de la lista para ver y editar sus permisos." />
            )}
          </Tarjeta>
        </div>
      )}

      <ModalRol
        abierto={modal.abierto}
        rol={modal.rol}
        iconos={iconos}
        onCerrar={() => setModal({ abierto: false, rol: null })}
        onGuardado={alGuardar}
      />
      <ConfirmDialog
        abierto={!!eliminar}
        titulo="Enviar rol a la Papelera"
        mensaje={`El rol "${eliminar?.nombre}" dejará de estar disponible. Podrá restaurarlo desde la Papelera.`}
        textoConfirmar="Enviar a la Papelera"
        tono="peligro"
        cargando={eliminando}
        onConfirmar={confirmarEliminar}
        onCancelar={() => setEliminar(null)}
      />
    </>
  )
}
