import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Globe, Save, ShieldAlert, ShieldCheck, ToggleLeft, Users } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import Campo, { Casilla, claseControl } from '@/components/common/Campo'
import { Aviso } from '@/components/common/Estados'
import Modal from '@/components/common/Modal'
import EquipoEditor from '@/components/proyectos/EquipoEditor'
import { useSistema } from '@/context/SistemaContext'
import { erroresDeCampos, notificarError } from '@/utils/errores'

/** Cambiar el equipo de un proyecto. */
export function ModalEquipo({ abierto, proyecto, opciones, onCerrar, onGuardado }) {
  const { e } = useSistema()
  const [equipo, setEquipo] = useState(null)
  const [errores, setErrores] = useState({})
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (!abierto) return
    setErrores({})
    setEquipo({ jefe_principal_id: proyecto.equipo.jefe_principal_id || '', co_jefe_id: proyecto.equipo.co_jefe_id || '', consultores: proyecto.equipo.consultores })
  }, [abierto, proyecto])

  const guardar = async () => {
    setGuardando(true)
    try {
      const { data } = await api.put(`proyectos/${proyecto.id}/equipo`, {
        jefe_principal_id: equipo.jefe_principal_id || null,
        co_jefe_id: equipo.co_jefe_id || null,
        consultores: equipo.consultores.filter((c) => c.user_id).map((c) => ({ user_id: c.user_id, principal: !!c.principal })),
      })
      toast.success(data.message)
      onGuardado()
    } catch (error) {
      // La API devuelve las claves sin el prefijo "equipo."; el editor las espera con el.
      setErrores(Object.fromEntries(Object.entries(erroresDeCampos(error)).map(([k, v]) => [k.startsWith('equipo.') ? k : `equipo.${k}`, v])))
      notificarError(error, 'No se pudo guardar el equipo.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} bloquearCierre={guardando} tamano="xl" icono={Users} titulo="Equipo del proyecto"
      descripcion="Quien sale del equipo queda en el historial. Un jefe nuevo deberá declarar si tiene conflicto de interés."
      pie={<><Boton variante="secundario" onClick={onCerrar} disabled={guardando}>Cancelar</Boton><Boton icono={Save} cargando={guardando} onClick={guardar}>Guardar equipo</Boton></>}>
      {equipo && opciones && (
        <EquipoEditor equipo={equipo} onChange={setEquipo} jefes={opciones.jefes} consultores={opciones.consultores} areaId={proyecto.area_id} errores={errores} />
      )}
      {!opciones && <p className="text-xs text-slate-500">Cargando listas de {e('rol.jefe', 'plural').toLowerCase()} y {e('rol.consultor', 'plural').toLowerCase()}...</p>}
    </Modal>
  )
}

/** El jefe declara si tiene conflicto de interes. */
export function ModalDeclaracion({ abierto, proyecto, onCerrar, onGuardado }) {
  const { e } = useSistema()
  const [tiene, setTiene] = useState(null)
  const [descripcion, setDescripcion] = useState('')
  const [errores, setErrores] = useState({})
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (abierto) {
      setTiene(null)
      setDescripcion('')
      setErrores({})
    }
  }, [abierto])

  const enviar = async () => {
    setGuardando(true)
    try {
      const { data } = await api.post(`proyectos/${proyecto.id}/conflicto`, { tiene_conflicto: tiene, descripcion: tiene ? descripcion : null })
      toast.success(data.message)
      onGuardado()
    } catch (error) {
      setErrores(erroresDeCampos(error))
      notificarError(error, 'No se pudo registrar su declaración.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} bloquearCierre={guardando} icono={ShieldCheck} titulo={`Declaración de ${e('termino.conflicto').toLowerCase()}`}
      descripcion={`${proyecto?.codigo} · ${proyecto?.entidad}`}
      pie={<><Boton variante="secundario" onClick={onCerrar} disabled={guardando}>Cancelar</Boton><Boton cargando={guardando} disabled={tiene === null} onClick={enviar}>Enviar declaración</Boton></>}>
      <div className="space-y-3 text-xs">
        <p className="text-slate-600 dark:text-slate-300">
          Indique si tiene alguna relación con la entidad o con el equipo que pueda afectar su imparcialidad
          (por ejemplo, trabajar en la entidad o tener parentesco con un integrante). La declaración no se puede cambiar después.
        </p>
        <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
          <input type="radio" name="decl" checked={tiene === false} onChange={() => setTiene(false)} className="mt-0.5 accent-[var(--primario)]" />
          <span><span className="font-medium">No tengo conflicto de interés</span></span>
        </label>
        <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
          <input type="radio" name="decl" checked={tiene === true} onChange={() => setTiene(true)} className="mt-0.5 accent-[var(--primario)]" />
          <span><span className="font-medium">Sí tengo un conflicto de interés</span><span className="block text-slate-500">Un administrador lo revisará y decidirá si se le reasigna.</span></span>
        </label>
        {tiene && (
          <Campo etiqueta="Describa el conflicto" requerido error={errores.descripcion}>
            <textarea value={descripcion} onChange={(ev) => setDescripcion(ev.target.value)} rows={3} maxLength={2000} className={`${claseControl(errores.descripcion)} h-auto py-2`} />
          </Campo>
        )}
      </div>
    </Modal>
  )
}

/** El administrador deja constancia de lo decidido sobre un conflicto. */
export function ModalAtenderConflicto({ abierto, proyecto, integrante, onCerrar, onGuardado }) {
  const [resolucion, setResolucion] = useState('')
  const [error, setError] = useState(null)
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (abierto) {
      setResolucion('')
      setError(null)
    }
  }, [abierto])

  const enviar = async () => {
    setGuardando(true)
    try {
      const { data } = await api.post(`proyectos/${proyecto.id}/conflictos/${integrante.declaracion.id}/atender`, { resolucion })
      toast.success(data.message)
      onGuardado()
    } catch (err) {
      setError(erroresDeCampos(err).resolucion)
      notificarError(err)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} bloquearCierre={guardando} icono={ShieldAlert} titulo="Atender conflicto de interés" descripcion={integrante?.nombre}
      pie={<><Boton variante="secundario" onClick={onCerrar} disabled={guardando}>Cancelar</Boton><Boton cargando={guardando} onClick={enviar}>Marcar como atendido</Boton></>}>
      <div className="space-y-3">
        <Aviso tono="aviso" icono={ShieldAlert} titulo="Conflicto declarado">{integrante?.declaracion?.descripcion}</Aviso>
        <p className="text-xs text-slate-500">Si decide reasignar, cambie primero el equipo con el botón "Editar equipo".</p>
        <Campo etiqueta="Decisión tomada" requerido error={error}>
          <textarea value={resolucion} onChange={(ev) => setResolucion(ev.target.value)} rows={3} maxLength={500}
            placeholder="Por ejemplo: se reasigna a la Dra. Salas como jefa principal." className={`${claseControl(error)} h-auto py-2`} />
        </Campo>
      </div>
    </Modal>
  )
}

/** Suspender, reanudar o archivar un proyecto, con motivo. */
export function ModalEstado({ abierto, proyecto, onCerrar, onGuardado }) {
  const opciones = {
    en_ejecucion: [['suspendido', 'Suspender']],
    suspendido: [['en_ejecucion', 'Reanudar'], ['archivado', 'Archivar']],
    borrador: [['archivado', 'Archivar']],
    culminado: [['archivado', 'Archivar']],
  }[proyecto?.estado] || []
  const [estado, setEstado] = useState('')
  const [motivo, setMotivo] = useState('')
  const [errores, setErrores] = useState({})
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (abierto) {
      setEstado(opciones[0]?.[0] || '')
      setMotivo('')
      setErrores({})
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto])

  const enviar = async () => {
    setGuardando(true)
    try {
      const { data } = await api.put(`proyectos/${proyecto.id}/estado`, { estado, motivo })
      toast.success(data.message)
      onGuardado()
    } catch (error) {
      setErrores(erroresDeCampos(error))
      notificarError(error)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} bloquearCierre={guardando} icono={ToggleLeft} titulo="Cambiar estado" descripcion={`Estado actual: ${proyecto?.estado_nombre}`}
      pie={<><Boton variante="secundario" onClick={onCerrar} disabled={guardando}>Cancelar</Boton><Boton cargando={guardando} disabled={!estado} onClick={enviar}>Confirmar</Boton></>}>
      {opciones.length === 0 ? (
        <p className="text-xs text-slate-500">En este estado no hay cambios disponibles. La culminación se registra al aprobar la última fase.</p>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {opciones.map(([valor, texto]) => (
              <button key={valor} type="button" onClick={() => setEstado(valor)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${estado === valor ? 'border-primario bg-primario-suave text-primario' : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'}`}>
                {texto}
              </button>
            ))}
          </div>
          <Campo etiqueta="Motivo" requerido error={errores.motivo} ayuda="Queda registrado en el historial del proyecto.">
            <textarea value={motivo} onChange={(ev) => setMotivo(ev.target.value)} rows={3} maxLength={500} className={`${claseControl(errores.motivo)} h-auto py-2`} />
          </Campo>
          {estado === 'archivado' && <Aviso tono="aviso">Un proyecto archivado ya no se puede editar ni reanudar.</Aviso>}
        </div>
      )}
    </Modal>
  )
}

/** Visibilidad en el portal publico. */
export function ModalPublicacion({ abierto, proyecto, campos = [], onCerrar, onGuardado }) {
  const [publicado, setPublicado] = useState(false)
  const [visibles, setVisibles] = useState([])
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (abierto) {
      setPublicado(!!proyecto.publicado)
      setVisibles(proyecto.visibilidad_publica || [])
    }
  }, [abierto, proyecto])

  const guardar = async () => {
    setGuardando(true)
    try {
      const { data } = await api.put(`proyectos/${proyecto.id}/publicacion`, { publicado, visibilidad_publica: visibles })
      toast.success(data.message)
      onGuardado()
    } catch (error) {
      notificarError(error)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} bloquearCierre={guardando} icono={Globe} titulo="Visibilidad en el portal público"
      pie={<><Boton variante="secundario" onClick={onCerrar} disabled={guardando}>Cancelar</Boton><Boton icono={Save} cargando={guardando} onClick={guardar}>Guardar</Boton></>}>
      <div className="space-y-3">
        <Casilla id="mp-pub" etiqueta="Publicar este proyecto en el portal" checked={publicado} onChange={setPublicado} />
        <div className="grid gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-2 dark:border-slate-700">
          {campos.map((c) => (
            <Casilla key={c.valor} id={`mp-${c.valor}`} etiqueta={c.nombre} disabled={!publicado} checked={visibles.includes(c.valor)}
              onChange={(v) => setVisibles(v ? [...visibles, c.valor] : visibles.filter((x) => x !== c.valor))} />
          ))}
        </div>
        <Aviso>Nunca se publican documentos de identidad, correos, teléfonos ni documentos internos.</Aviso>
      </div>
    </Modal>
  )
}
