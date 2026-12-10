import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Lock, Save } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import { Cargando, ErrorCarga } from '@/components/common/Estados'
import { useAuth } from '@/context/AuthContext'
import { mensajeError, notificarError } from '@/utils/errores'

const ACCIONES = [
  ['puede_ver', 'Ver'],
  ['puede_crear', 'Crear'],
  ['puede_editar', 'Editar'],
  ['puede_eliminar', 'Eliminar'],
]

/** Matriz de permisos de un rol: modulos (filas) x acciones (columnas). */
export default function MatrizPermisos({ rol }) {
  const { puede, refrescar, rolActivo } = useAuth()
  const [grupos, setGrupos] = useState(null)
  const [original, setOriginal] = useState('')
  const [guardando, setGuardando] = useState(false)
  const editable = puede('roles', 'editar')

  const [errorCarga, setErrorCarga] = useState(null)
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    let vigente = true
    setGrupos(null)
    setErrorCarga(null)
    api.get(`roles/${rol.id}/permisos`)
      .then(({ data }) => {
        if (!vigente) return
        setGrupos(data.grupos)
        setOriginal(JSON.stringify(data.grupos))
      })
      .catch((err) => { if (vigente) setErrorCarga(mensajeError(err, 'No se pudieron cargar los permisos.')) })
    return () => { vigente = false }
  }, [rol.id, intento])

  const cambiar = (moduloId, accion, valor) => {
    setGrupos((gs) => gs.map((g) => ({
      ...g,
      modulos: g.modulos.map((m) => {
        if (m.modulo_id !== moduloId) return m
        const nuevo = { ...m, [accion]: valor }
        // Crear, editar o eliminar requieren ver; quitar ver quita todo.
        if (accion !== 'puede_ver' && valor) nuevo.puede_ver = true
        if (accion === 'puede_ver' && !valor) Object.assign(nuevo, { puede_crear: false, puede_editar: false, puede_eliminar: false })
        return nuevo
      }),
    })))
  }

  const guardar = async () => {
    setGuardando(true)
    try {
      const permisos = grupos.flatMap((g) => g.modulos).map(({ modulo_id, puede_ver, puede_crear, puede_editar, puede_eliminar }) => ({
        modulo_id, puede_ver, puede_crear, puede_editar, puede_eliminar,
      }))
      const { data } = await api.put(`roles/${rol.id}/permisos`, { permisos })
      toast.success(data.message)
      setOriginal(JSON.stringify(grupos))
      // Si edito su propio perfil, el menu se actualiza de inmediato.
      if (rolActivo?.id === rol.id) await refrescar()
    } catch (error) {
      notificarError(error, 'No se pudieron guardar los permisos.')
    } finally {
      setGuardando(false)
    }
  }

  if (errorCarga) return <ErrorCarga mensaje={errorCarga} onReintentar={() => setIntento((n) => n + 1)} />
  if (!grupos) return <Cargando texto="Cargando permisos..." />
  const hayCambios = JSON.stringify(grupos) !== original

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-xs">
          <thead className="border-b border-slate-100 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-800/40">
            <tr>
              <th className="px-4 py-2.5 text-left font-medium">Módulo</th>
              {ACCIONES.map(([clave, texto]) => <th key={clave} className="w-20 px-2 py-2.5 text-center font-medium">{texto}</th>)}
            </tr>
          </thead>
          <tbody>
            {grupos.map((grupo) => (
              <FilasGrupo key={grupo.nombre} grupo={grupo} editable={editable} onCambiar={cambiar} />
            ))}
          </tbody>
        </table>
      </div>
      {editable && (
        <div className="flex items-center justify-end gap-3 border-t border-slate-100 px-4 py-3 dark:border-slate-800">
          {hayCambios && <span className="text-xs text-acento">Hay cambios sin guardar</span>}
          <Boton icono={Save} cargando={guardando} disabled={!hayCambios} onClick={guardar}>Guardar permisos</Boton>
        </div>
      )}
    </>
  )
}

function FilasGrupo({ grupo, editable, onCambiar }) {
  return (
    <>
      <tr className="bg-slate-50/50 dark:bg-slate-800/20">
        <td colSpan={5} className="px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{grupo.nombre}</td>
      </tr>
      {grupo.modulos.map((m) => (
        <tr key={m.modulo_id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
          <td className="px-4 py-2 text-slate-700 dark:text-slate-200">
            <span className="flex items-center gap-1.5">
              {m.nombre}
              {m.bloqueado && (
                <span title="Solo disponible para el rol administrador" className="inline-flex items-center gap-1 text-slate-400">
                  <Lock className="size-3" /> solo administrador
                </span>
              )}
            </span>
          </td>
          {ACCIONES.map(([clave, texto]) => (
            <td key={clave} className="px-2 py-2 text-center">
              <input
                type="checkbox"
                checked={!!m[clave]}
                disabled={!editable || m.bloqueado}
                onChange={(ev) => onCambiar(m.modulo_id, clave, ev.target.checked)}
                aria-label={`${texto} en ${m.nombre}`}
                className="size-4 cursor-pointer rounded accent-[var(--primario)] disabled:cursor-not-allowed disabled:opacity-40"
              />
            </td>
          ))}
        </tr>
      ))}
    </>
  )
}
