import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Copy, Handshake, KeyRound, RotateCcw, UserMinus, UserPlus } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import Campo, { claseControl } from '@/components/common/Campo'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { Aviso, Cargando, EstadoVacio } from '@/components/common/Estados'
import Insignia from '@/components/common/Insignia'
import Modal from '@/components/common/Modal'
import { useAuth } from '@/context/AuthContext'
import { useSistema } from '@/context/SistemaContext'
import { erroresDeCampos, notificarError } from '@/utils/errores'

/** Insignia del acceso de contraparte de un contacto. */
export function InsigniaAcceso({ acceso }) {
  if (!acceso) return null
  return acceso.activo
    ? <Insignia tono="exito" icono={Handshake}>Con acceso · {acceso.username}</Insignia>
    : <Insignia tono="neutro">Acceso quitado</Insignia>
}

/**
 * Accesos de contraparte de una entidad (modulo contraparte): por cada contacto, "Dar acceso"
 * crea su cuenta ligada a la entidad; luego se puede quitar o reactivar.
 */
export default function ModalAccesosContraparte({ abierto, entidadId, onCerrar }) {
  const { e } = useSistema()
  const { puede } = useAuth()
  const [entidad, setEntidad] = useState(null)
  const [formulario, setFormulario] = useState(null)
  const [quitar, setQuitar] = useState(null)
  const [creado, setCreado] = useState(null)
  const [procesando, setProcesando] = useState(null)
  const contraparte = e('rol.contraparte').toLowerCase()

  const cargar = useCallback(async () => {
    try {
      const { data } = await api.get(`entidades/${entidadId}`)
      setEntidad(data)
    } catch (error) {
      notificarError(error)
      onCerrar()
    }
  }, [entidadId, onCerrar])

  useEffect(() => {
    if (!abierto || !entidadId) return
    setEntidad(null)
    setCreado(null)
    cargar()
  }, [abierto, entidadId, cargar])

  const reactivar = async (c) => {
    setProcesando(`r-${c.id}`)
    try {
      const { data } = await api.post(`entidad-contactos/${c.id}/acceso`, {})
      toast.success(data.message)
      cargar()
    } catch (error) {
      notificarError(error)
    } finally {
      setProcesando(null)
    }
  }

  const confirmarQuitar = async () => {
    setProcesando('quitar')
    try {
      const { data } = await api.delete(`entidad-contactos/${quitar.id}/acceso`)
      toast.success(data.message)
      setQuitar(null)
      cargar()
    } catch (error) {
      notificarError(error)
    } finally {
      setProcesando(null)
    }
  }

  const contactos = entidad?.contactos || []

  return (
    <>
      <Modal
        abierto={abierto && !formulario}
        onCerrar={onCerrar}
        icono={Handshake}
        titulo={`Accesos de ${contraparte}`}
        descripcion={entidad?.razon_social}
        pie={<Boton variante="secundario" onClick={onCerrar}>Cerrar</Boton>}
      >
        {!entidad ? <Cargando /> : (
          <div className="space-y-3">
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Con acceso, el {e('termino.contacto').toLowerCase()} ingresa con el perfil {contraparte}: ve los proyectos en ejecución y culminados de esta {e('termino.entidad').toLowerCase()} y otorga u observa {e('termino.conformidad', 'plural').toLowerCase()}. No ve calificaciones ni el trabajo interno del equipo.
            </p>
            {creado && (
              <Aviso tono="exito" icono={KeyRound} titulo={`Acceso creado para ${creado.usuario?.nombre_completo || ''}`}>
                <p>Usuario: <strong>{creado.usuario?.username}</strong></p>
                {creado.password_temporal ? (
                  <>
                    <p className="mt-1 flex flex-wrap items-center gap-2">
                      Contraseña temporal: <code className="rounded bg-white px-1.5 py-0.5 font-mono text-slate-800 dark:bg-slate-900 dark:text-slate-100">{creado.password_temporal}</code>
                      <button type="button" className="inline-flex items-center gap-1 font-semibold underline underline-offset-2"
                        onClick={() => navigator.clipboard?.writeText(creado.password_temporal).then(() => toast.success('Contraseña copiada.'))}>
                        <Copy className="size-3.5" />Copiar
                      </button>
                    </p>
                    <p className="mt-1">Entréguela personalmente: se pedirá cambiarla en el primer ingreso.</p>
                  </>
                ) : <p className="mt-1">{creado.message}</p>}
              </Aviso>
            )}
            {contactos.length === 0 ? (
              <EstadoVacio titulo={`Sin ${e('termino.contacto', 'plural').toLowerCase()}`} descripcion="Agréguelos al editar la entidad." />
            ) : (
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
                {contactos.map((c) => (
                  <li key={c.id} className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-slate-800 dark:text-slate-100">{c.nombres}</span>
                        <InsigniaAcceso acceso={c.acceso} />
                      </div>
                      <p className="truncate text-slate-500">{[c.cargo, c.email].filter(Boolean).join(' · ') || '—'}</p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      {!c.acceso && puede('usuarios', 'crear') && (
                        <Boton tamano="sm" variante="secundario" icono={UserPlus} disabled={!c.email}
                          title={c.email ? undefined : 'El contacto necesita un correo: agréguelo al editar la entidad.'}
                          onClick={() => setFormulario(c)}>Dar acceso</Boton>
                      )}
                      {c.acceso?.activo && puede('usuarios', 'editar') && (
                        <Boton tamano="sm" variante="fantasma" icono={UserMinus} onClick={() => setQuitar(c)}>Quitar acceso</Boton>
                      )}
                      {c.acceso && !c.acceso.activo && puede('usuarios', 'crear') && (
                        <Boton tamano="sm" variante="secundario" icono={RotateCcw} cargando={procesando === `r-${c.id}`} onClick={() => reactivar(c)}>Reactivar acceso</Boton>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Modal>
      <ModalDarAcceso
        contacto={formulario}
        onCerrar={() => setFormulario(null)}
        onCreado={(data) => {
          setFormulario(null)
          setCreado(data)
          cargar()
        }}
      />
      <ConfirmDialog
        abierto={!!quitar}
        tono="peligro"
        titulo="Quitar acceso"
        mensaje={`${quitar?.nombres} ya no podrá ingresar y se cerrarán sus sesiones. Su historial de ${e('termino.conformidad', 'plural').toLowerCase()} se conserva.`}
        textoConfirmar="Quitar acceso"
        cargando={procesando === 'quitar'}
        onConfirmar={confirmarQuitar}
        onCancelar={() => setQuitar(null)}
      />
    </>
  )
}

function ModalDarAcceso({ contacto, onCerrar, onCreado }) {
  const { e } = useSistema()
  const [form, setForm] = useState(null)
  const [errores, setErrores] = useState({})
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (!contacto) return
    const [nombres, ...apellidos] = contacto.nombres.trim().split(/\s+/)
    setForm({
      tipo_documento: 'DNI', numero_documento: '', nombres, apellidos: apellidos.join(' '),
      email: contacto.email || '', username: (contacto.email || '').split('@')[0].replace(/[^A-Za-z0-9._-]/g, '').toLowerCase(),
    })
    setErrores({})
  }, [contacto])

  const poner = (campo, valor) => {
    setForm((f) => ({ ...f, [campo]: valor }))
    setErrores((x) => ({ ...x, [campo]: undefined }))
  }

  const guardar = async () => {
    setGuardando(true)
    try {
      const { data } = await api.post(`entidad-contactos/${contacto.id}/acceso`, form)
      toast.success(data.message)
      onCreado(data)
    } catch (error) {
      setErrores(erroresDeCampos(error))
      notificarError(error, 'No se pudo dar el acceso.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      abierto={!!contacto && !!form}
      onCerrar={onCerrar}
      bloquearCierre={guardando}
      icono={UserPlus}
      titulo="Dar acceso"
      descripcion={`Cuenta de ${e('rol.contraparte').toLowerCase()} para ${contacto?.nombres || ''}`}
      pie={<><Boton variante="secundario" onClick={onCerrar} disabled={guardando}>Cancelar</Boton><Boton icono={UserPlus} cargando={guardando} onClick={guardar}>Crear acceso</Boton></>}
    >
      {form && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo etiqueta={e('campo.tipo_documento')} requerido error={errores.tipo_documento}>
            <select value={form.tipo_documento} onChange={(ev) => poner('tipo_documento', ev.target.value)} className={claseControl(errores.tipo_documento)}>
              <option value="DNI">DNI</option>
              <option value="CE">Carné de extranjería</option>
              <option value="PASAPORTE">Pasaporte</option>
            </select>
          </Campo>
          <Campo etiqueta={e('campo.numero_documento')} requerido error={errores.numero_documento}>
            <input value={form.numero_documento} onChange={(ev) => poner('numero_documento', ev.target.value)} maxLength={20} className={claseControl(errores.numero_documento)} />
          </Campo>
          <Campo etiqueta="Nombres" requerido error={errores.nombres}>
            <input value={form.nombres} onChange={(ev) => poner('nombres', ev.target.value)} maxLength={100} className={claseControl(errores.nombres)} />
          </Campo>
          <Campo etiqueta="Apellidos" requerido error={errores.apellidos}>
            <input value={form.apellidos} onChange={(ev) => poner('apellidos', ev.target.value)} maxLength={150} className={claseControl(errores.apellidos)} />
          </Campo>
          <Campo etiqueta={e('campo.email')} requerido error={errores.email}>
            <input type="email" value={form.email} onChange={(ev) => poner('email', ev.target.value)} maxLength={150} className={claseControl(errores.email)} />
          </Campo>
          <Campo etiqueta={e('campo.username')} requerido error={errores.username} ayuda="Letras, números, punto, guion o guion bajo.">
            <input value={form.username} onChange={(ev) => poner('username', ev.target.value)} maxLength={50} className={claseControl(errores.username)} />
          </Campo>
        </div>
      )}
    </Modal>
  )
}
