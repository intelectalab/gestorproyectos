import { Crown, KeyRound, Lock, Pencil, ShieldOff, Smartphone, Trash2, Unlock, UserCog } from 'lucide-react'
import Insignia from '@/components/common/Insignia'
import MenuAcciones from '@/components/common/MenuAcciones'
import { perfilesSoporte } from '@/components/usuarios/ModalIngresarComo'
import { useAuth } from '@/context/AuthContext'
import { useSistema } from '@/context/SistemaContext'
import { formatearFechaHora } from '@/utils/fechas'

function EstadoUsuario({ usuario }) {
  if (usuario.bloqueado) return <Insignia tono="peligro" icono={Lock}>Bloqueado</Insignia>
  if (usuario.estado === 'inactivo') return <Insignia>Inactivo</Insignia>
  return <Insignia tono="exito">Activo</Insignia>
}

/** Area, temas o centro de estudios segun los roles de la persona. */
function ResumenPerfil({ usuario }) {
  const slugs = usuario.roles.map((r) => r.slug)
  const partes = []
  if (slugs.includes('jefe') && (usuario.perfil_jefe?.area || usuario.perfil_jefe?.temas?.length)) {
    partes.push([usuario.perfil_jefe.area, usuario.perfil_jefe.temas.map((t) => t.nombre).join(', ')].filter(Boolean).join(' · '))
  }
  if (slugs.includes('consultor') && (usuario.perfil_consultor?.centro_estudios || usuario.perfil_consultor?.especialidad)) {
    partes.push([usuario.perfil_consultor.centro_estudios, usuario.perfil_consultor.especialidad].filter(Boolean).join(' · '))
  }
  if (slugs.includes('contraparte') && usuario.perfil_contraparte?.entidad) {
    partes.push([usuario.perfil_contraparte.entidad, usuario.perfil_contraparte.cargo].filter(Boolean).join(' · '))
  }
  if (!partes.length) return null
  return <div className="mt-0.5 max-w-md truncate text-slate-400" title={partes.join(' | ')}>{partes.join(' | ')}</div>
}

export default function TablaUsuarios({ usuarios, onEditar, onEliminar, onDesbloquear, onRestablecer, onRestablecer2fa, onIngresarComo }) {
  const { puede, usuario: actual, rolActivo, sesion } = useAuth()
  // Solo un administrador (fuera de una sesion de soporte) puede ingresar como otro usuario.
  const puedeSoporte = puede('usuarios', 'editar') && rolActivo?.slug === 'administrador' && !sesion?.soporte
  const admiteSoporte = (u) => puedeSoporte && u.id !== actual?.id && !u.es_superadmin && u.estado === 'activo' && perfilesSoporte(u).length > 0
  const { e } = useSistema()

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-left text-xs">
        <thead className="border-b border-slate-100 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-800/40">
          <tr>
            <th className="px-4 py-2.5 font-medium">{e('termino.usuario')}</th>
            <th className="px-4 py-2.5 font-medium">{e('campo.numero_documento')}</th>
            <th className="px-4 py-2.5 font-medium">Perfiles</th>
            <th className="px-4 py-2.5 font-medium">Estado</th>
            <th className="px-4 py-2.5 font-medium">Último acceso</th>
            <th className="px-4 py-2.5 text-right font-medium">Acciones</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {usuarios
            .filter((u) => !u.es_superadmin || actual?.es_superadmin)
            .map((u) => (
              <tr key={u.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-100">
                    {u.nombre_completo}
                    {u.es_superadmin && (
                      <span title="Super Administrador">
                        <Crown className="size-3.5 text-amber-500 shrink-0" aria-label="Super Administrador" />
                      </span>
                    )}
                  </div>
                  <div className="text-slate-500">{u.username} · {u.email}</div>
                  <ResumenPerfil usuario={u} />
                </td>
                <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">
                  <span className="text-slate-400">{u.tipo_documento}</span> {u.numero_documento}
                </td>
                <td className="px-4 py-2.5">
                  <div className="flex flex-wrap gap-1">
                    {u.es_superadmin ? (
                      <>
                        <Insignia tono="aviso" icono={Crown}>Super Administrador</Insignia>
                        {u.roles
                          .filter((r) => r.slug !== 'administrador')
                          .map((r) => <Insignia key={r.id}>{r.nombre}</Insignia>)}
                      </>
                    ) : (
                      u.roles.map((r) => (
                        <Insignia key={r.id} tono={r.slug === 'administrador' ? 'primario' : 'neutro'}>
                          {r.nombre}
                        </Insignia>
                      ))
                    )}
                  </div>
                </td>
                <td className="px-4 py-2.5">
                  <div className="flex flex-wrap gap-1">
                    <EstadoUsuario usuario={u} />
                    {u.dos_factor_activo && <Insignia tono="primario" icono={Smartphone}>2 pasos</Insignia>}
                  </div>
                </td>
                <td className="px-4 py-2.5 text-slate-500">{u.ultimo_acceso_at ? formatearFechaHora(u.ultimo_acceso_at) : 'Nunca'}</td>
                <td className="px-4 py-2 text-right">
                  <div className="flex items-center justify-end">
                    <MenuAcciones
                      titulo={`Acciones para ${u.nombre_completo}`}
                      items={[
                        {
                          etiqueta: 'Editar datos',
                          icono: Pencil,
                          colorIcono: 'text-sky-600 dark:text-sky-400',
                          oculto: !puede('usuarios', 'editar'),
                          onClick: () => onEditar(u),
                        },
                        {
                          etiqueta: 'Restablecer contraseña',
                          icono: KeyRound,
                          colorIcono: 'text-amber-600 dark:text-amber-400',
                          oculto: !puede('usuarios', 'editar'),
                          onClick: () => onRestablecer(u),
                        },
                        {
                          etiqueta: 'Desbloquear cuenta',
                          icono: Unlock,
                          colorIcono: 'text-emerald-600 dark:text-emerald-400',
                          oculto: !u.bloqueado || !puede('usuarios', 'editar'),
                          onClick: () => onDesbloquear(u),
                        },
                        {
                          etiqueta: 'Restablecer 2FA',
                          icono: ShieldOff,
                          colorIcono: 'text-rose-500 dark:text-rose-400',
                          oculto: !u.dos_factor_activo || !puede('usuarios', 'editar'),
                          onClick: () => onRestablecer2fa(u),
                        },
                        {
                          etiqueta: 'Ingresar como este usuario',
                          icono: UserCog,
                          colorIcono: 'text-indigo-600 dark:text-indigo-400',
                          oculto: !admiteSoporte(u),
                          onClick: () => onIngresarComo(u),
                        },
                        {
                          separador: true,
                          oculto: !puede('usuarios', 'eliminar') || u.id === actual?.id,
                        },
                        {
                          etiqueta: 'Enviar a la Papelera',
                          icono: Trash2,
                          peligro: true,
                          oculto: !puede('usuarios', 'eliminar') || u.id === actual?.id,
                          onClick: () => onEliminar(u),
                        },
                      ]}
                    />
                  </div>
                </td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  )
}
