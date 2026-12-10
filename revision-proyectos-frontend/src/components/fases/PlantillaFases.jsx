import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { FolderPlus, Pencil, Plus, Save, ShieldAlert, Trash2, TriangleAlert } from 'lucide-react'
import api from '@/api/axios'
import Boton, { BotonIcono } from '@/components/common/Boton'
import Campo, { Casilla, claseControl } from '@/components/common/Campo'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { Aviso, Cargando, ErrorCarga, Tarjeta } from '@/components/common/Estados'
import Insignia from '@/components/common/Insignia'
import Modal from '@/components/common/Modal'
import { useAuth } from '@/context/AuthContext'
import { useSistema } from '@/context/SistemaContext'
import { erroresDeCampos, mensajeError, notificarError } from '@/utils/errores'

/** Crear o editar un tipo de proyecto. Al crear, copia la plantilla de otro tipo o arma N fases. */
function ModalTipo({ abierto, tipo, tipos, onCerrar, onGuardado }) {
  const { e } = useSistema()
  const [datos, setDatos] = useState({})
  const [errores, setErrores] = useState({})
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (!abierto) return
    setErrores({})
    setDatos(tipo
      ? { nombre: tipo.nombre, descripcion: tipo.descripcion || '', activo: tipo.activo }
      : { nombre: '', descripcion: '', origen: 'copiar', copiar_de: tipos[0]?.id || '', numero_fases: 5 })
  }, [abierto, tipo, tipos])

  const poner = (campo, valor) => {
    setDatos((d) => ({ ...d, [campo]: valor }))
    setErrores((x) => ({ ...x, [campo]: undefined }))
  }

  const guardar = async (ev) => {
    ev.preventDefault()
    setGuardando(true)
    try {
      const cuerpo = tipo
        ? { nombre: datos.nombre, descripcion: datos.descripcion || null, activo: datos.activo }
        : { nombre: datos.nombre, descripcion: datos.descripcion || null,
            ...(datos.origen === 'copiar' ? { copiar_de: datos.copiar_de } : { numero_fases: Number(datos.numero_fases) }) }
      const { data } = tipo ? await api.put(`tipos-proyecto/${tipo.id}`, cuerpo) : await api.post('tipos-proyecto', cuerpo)
      toast.success(data.message)
      onGuardado(data.tipo)
    } catch (error) {
      setErrores(erroresDeCampos(error))
      notificarError(error, 'No se pudo guardar el tipo de proyecto.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} icono={FolderPlus} bloquearCierre={guardando}
      titulo={tipo ? `Editar ${e('termino.tipo_proyecto').toLowerCase()}` : `Nuevo ${e('termino.tipo_proyecto').toLowerCase()}`}
      pie={(
        <>
          <Boton variante="secundario" onClick={onCerrar} disabled={guardando}>Cancelar</Boton>
          <Boton type="submit" form="form-tipo-proyecto" icono={Save} cargando={guardando}>Guardar</Boton>
        </>
      )}>
      <form id="form-tipo-proyecto" onSubmit={guardar} noValidate className="space-y-3">
        <Campo etiqueta="Nombre" htmlFor="tp-nombre" requerido error={errores.nombre}>
          <input id="tp-nombre" value={datos.nombre || ''} maxLength={120} onChange={(ev) => poner('nombre', ev.target.value)} className={claseControl(errores.nombre)} />
        </Campo>
        <Campo etiqueta="Descripción" htmlFor="tp-desc" error={errores.descripcion}>
          <input id="tp-desc" value={datos.descripcion || ''} maxLength={255} onChange={(ev) => poner('descripcion', ev.target.value)} className={claseControl(errores.descripcion)} />
        </Campo>
        {tipo ? (
          <>
            <Casilla id="tp-activo" etiqueta="Activo" descripcion="Un tipo inactivo no se ofrece al crear proyectos; los proyectos que lo usan no cambian."
              checked={datos.activo} onChange={(v) => poner('activo', v)} />
            {errores.activo && <p className="text-xs text-red-600">{errores.activo}</p>}
          </>
        ) : (
          <div className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">Plantilla inicial</p>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
              <input type="radio" name="tp-origen" checked={datos.origen === 'copiar'} onChange={() => poner('origen', 'copiar')} className="accent-[var(--primario)]" />
              Copiar las fases y entregables de otro tipo
            </label>
            {datos.origen === 'copiar' && (
              <select value={datos.copiar_de} onChange={(ev) => poner('copiar_de', Number(ev.target.value))} aria-label="Tipo a copiar" className={claseControl(errores.copiar_de)}>
                {tipos.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
              </select>
            )}
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
              <input type="radio" name="tp-origen" checked={datos.origen === 'nuevo'} onChange={() => poner('origen', 'nuevo')} className="accent-[var(--primario)]" />
              Empezar con fases en blanco
            </label>
            {datos.origen === 'nuevo' && (
              <Campo etiqueta="Número de fases" htmlFor="tp-n" error={errores.numero_fases} ayuda="Entre 2 y 10. Los pesos se reparten en partes iguales y luego se ajustan.">
                <input id="tp-n" type="number" min={2} max={10} value={datos.numero_fases} onChange={(ev) => poner('numero_fases', ev.target.value)} className={`${claseControl(errores.numero_fases)} w-24`} />
              </Campo>
            )}
          </div>
        )}
      </form>
    </Modal>
  )
}

/** Plantilla de fases por tipo de proyecto. */
export default function PlantillaFases() {
  const { puede } = useAuth()
  const { e, modulo } = useSistema()
  const editable = puede('fases', 'editar')
  const [respuesta, setRespuesta] = useState(null)
  const [tipoId, setTipoId] = useState(null)
  const [fases, setFases] = useState(null)
  const [original, setOriginal] = useState('')
  const [errores, setErrores] = useState({})
  const [guardando, setGuardando] = useState(false)
  const [errorCarga, setErrorCarga] = useState(null)
  const [modalTipo, setModalTipo] = useState(null)
  const [eliminar, setEliminar] = useState(null)
  const [eliminando, setEliminando] = useState(false)

  const cargar = useCallback(async (id) => {
    setErrorCarga(null)
    try {
      const { data } = await api.get('fases', { params: id ? { tipo_proyecto_id: id } : {} })
      setRespuesta(data)
      setTipoId(data.tipo_proyecto_id)
      setFases(data.fases)
      setOriginal(JSON.stringify(data.fases))
      setErrores({})
    } catch (err) {
      setErrorCarga(mensajeError(err, 'No se pudo cargar la plantilla de fases.'))
    }
  }, [])

  useEffect(() => {
    cargar(null)
  }, [cargar])

  if (errorCarga && !respuesta) return <ErrorCarga mensaje={errorCarga} onReintentar={() => cargar(tipoId)} />
  if (!respuesta || !fases) return <Cargando />

  const tipo = respuesta.tipos.find((t) => t.id === tipoId)
  const sinGuardar = JSON.stringify(fases) !== original
  const suma = Math.round(fases.reduce((s, f) => s + (Number(f.peso) || 0), 0) * 100) / 100
  const ponerFase = (i, campo, valor) => setFases((fs) => fs.map((f, j) => (j === i ? { ...f, [campo]: valor } : f)))
  const ponerEntregable = (i, k, campo, valor) => setFases((fs) => fs.map((f, j) => (j !== i ? f
    : { ...f, entregables: f.entregables.map((en, m) => (m === k ? { ...en, [campo]: valor } : en)) })))

  const elegirTipo = (id) => {
    if (sinGuardar && !window.confirm('Hay cambios sin guardar en esta plantilla. ¿Cambiar de tipo y descartarlos?')) return
    cargar(id)
  }

  const guardar = async () => {
    setGuardando(true)
    try {
      const cuerpo = { fases: fases.map((f) => ({ ...f, peso: Number(f.peso), entregables: f.entregables.map((en) => ({ ...en, tipo_entregable_id: en.tipo_entregable_id || null })) })) }
      const { data } = await api.put(`tipos-proyecto/${tipoId}/fases`, cuerpo)
      toast.success(data.message)
      await cargar(tipoId)
    } catch (error) {
      setErrores(erroresDeCampos(error))
      notificarError(error, 'No se pudo guardar la plantilla.')
    } finally {
      setGuardando(false)
    }
  }

  const confirmarEliminar = async () => {
    setEliminando(true)
    try {
      const { data } = await api.delete(`tipos-proyecto/${eliminar.id}`)
      toast.success(data.message)
      setEliminar(null)
      await cargar(null)
    } catch (error) {
      notificarError(error)
    } finally {
      setEliminando(false)
    }
  }

  const agregarFase = () => setFases((fs) => [...fs, { id: null, orden: (fs[fs.length - 1]?.orden || 0) + 1, nombre: '', descripcion: '', peso: 0, entregables: [] }])

  return (
    <div className="space-y-4">
      {/* Selector y gestion de tipos */}
      <Tarjeta className="p-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label htmlFor="tipo-plantilla" className="shrink-0 text-xs font-medium text-slate-600 dark:text-slate-300">{e('termino.tipo_proyecto')}</label>
          <select id="tipo-plantilla" value={tipoId || ''} onChange={(ev) => elegirTipo(Number(ev.target.value))} className={`${claseControl()} sm:max-w-sm`}>
            {respuesta.tipos.map((t) => <option key={t.id} value={t.id}>{t.nombre}{t.activo ? '' : ' (inactivo)'}</option>)}
          </select>
          <div className="flex flex-wrap items-center gap-1 sm:ml-auto">
            {tipo && <Insignia>{tipo.proyectos_count} proyecto(s)</Insignia>}
            {tipo && !tipo.activo && <Insignia tono="aviso">Inactivo</Insignia>}
            {editable && tipo && <BotonIcono icono={Pencil} titulo="Editar el tipo" onClick={() => setModalTipo({ tipo })} />}
            {puede('fases', 'eliminar') && tipo && tipo.proyectos_count === 0 && (
              <BotonIcono icono={Trash2} titulo="Enviar el tipo a la Papelera" tono="peligro" onClick={() => setEliminar(tipo)} />
            )}
            {puede('fases', 'crear') && <Boton tamano="sm" variante="secundario" icono={Plus} onClick={() => setModalTipo({ tipo: null })}>Nuevo tipo</Boton>}
          </div>
        </div>
        {tipo?.descripcion && <p className="mt-1.5 text-xs text-slate-500">{tipo.descripcion}</p>}
      </Tarjeta>

      {errores.fases && <Aviso tono="peligro" icono={TriangleAlert}>{errores.fases}</Aviso>}
      <div className="grid gap-4 xl:grid-cols-2">
        {fases.map((f, i) => (
          <Tarjeta key={f.id || `nueva-${i}`} className="p-4">
            <div className="grid gap-2 sm:grid-cols-[1fr_90px]">
              <div>
                <label className="text-xs font-medium text-slate-500">{e('termino.fase')} {i + 1}{!f.id && <span className="ml-1 text-acento">(nueva)</span>}</label>
                <input value={f.nombre} onChange={(ev) => ponerFase(i, 'nombre', ev.target.value)} disabled={!editable} maxLength={100}
                  aria-label={`Nombre de la fase ${i + 1}`} className={claseControl(errores[`fases.${i}.nombre`])} />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-500">Peso (%)</label>
                <input type="number" min={1} max={100} step="0.5" value={f.peso} onChange={(ev) => ponerFase(i, 'peso', ev.target.value)} disabled={!editable}
                  aria-label={`Peso de la fase ${i + 1}`} className={`${claseControl(errores[`fases.${i}.peso`])} text-right`} />
              </div>
              <input value={f.descripcion || ''} onChange={(ev) => ponerFase(i, 'descripcion', ev.target.value)} disabled={!editable} maxLength={255}
                placeholder="Descripción" aria-label={`Descripción de la fase ${i + 1}`} className={`${claseControl()} sm:col-span-2`} />
            </div>
            <p className="mb-1.5 mt-3 text-xs font-semibold text-slate-600 dark:text-slate-300">{e('termino.entregable', 'plural')} de la plantilla</p>
            <ul className="space-y-1.5">
              {f.entregables.map((en, k) => (
                <li key={en.id || `n${k}`} className="flex flex-wrap items-center gap-2">
                  <input value={en.nombre} onChange={(ev) => ponerEntregable(i, k, 'nombre', ev.target.value)} disabled={!editable} maxLength={150}
                    aria-label="Nombre del entregable" className={`${claseControl(errores[`fases.${i}.entregables.${k}.nombre`])} min-w-40 flex-1`} />
                  <select value={en.tipo_entregable_id || ''} onChange={(ev) => ponerEntregable(i, k, 'tipo_entregable_id', ev.target.value)} disabled={!editable}
                    aria-label="Tipo de entregable" className={`${claseControl()} w-36`}>
                    <option value="">Sin tipo</option>
                    {respuesta.tipos_entregable.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
                  </select>
                  <label className="flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300">
                    <input type="checkbox" checked={en.obligatorio} disabled={!editable} onChange={(ev) => ponerEntregable(i, k, 'obligatorio', ev.target.checked)}
                      className="size-4 accent-[var(--primario)]" /> Obligatorio
                  </label>
                  {(modulo('contraparte') || en.requiere_conformidad) && (
                    <label className="flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300" title={`Al completarlo se le puede pedir conformidad a la ${e('rol.contraparte').toLowerCase()}`}>
                      <input type="checkbox" checked={!!en.requiere_conformidad} disabled={!editable} onChange={(ev) => ponerEntregable(i, k, 'requiere_conformidad', ev.target.checked)}
                        className="size-4 accent-[var(--primario)]" /> Requiere conformidad
                    </label>
                  )}
                  {(respuesta.etica_activa || en.solo_si_etica) && (
                    <label className="flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300" title="Se agrega solo si el proyecto involucra personas y el módulo de ética está encendido">
                      <input type="checkbox" checked={!!en.solo_si_etica} disabled={!editable} onChange={(ev) => ponerEntregable(i, k, 'solo_si_etica', ev.target.checked)}
                        className="size-4 accent-[var(--primario)]" /> Solo si ética
                    </label>
                  )}
                  {editable && <BotonIcono icono={Trash2} titulo="Quitar" tono="peligro"
                    onClick={() => setFases((fs) => fs.map((x, j) => (j === i ? { ...x, entregables: x.entregables.filter((_, m) => m !== k) } : x)))} />}
                </li>
              ))}
            </ul>
            {editable && (
              <Boton variante="fantasma" tamano="sm" icono={Plus} className="mt-1.5"
                onClick={() => setFases((fs) => fs.map((x, j) => (j === i ? { ...x, entregables: [...x.entregables, { id: null, nombre: '', tipo_entregable_id: '', obligatorio: true, requiere_conformidad: false, solo_si_etica: false }] } : x)))}>
                Agregar {e('termino.entregable').toLowerCase()}
              </Boton>
            )}
            {!f.id && editable && (
              <Boton variante="fantasma" tamano="sm" icono={Trash2} className="ml-1 mt-1.5 text-red-600" onClick={() => setFases((fs) => fs.filter((_, j) => j !== i))}>
                Descartar fase nueva
              </Boton>
            )}
          </Tarjeta>
        ))}
      </div>
      {!respuesta.etica_activa && fases.some((f) => f.entregables.some((en) => en.solo_si_etica)) && (
        <Aviso icono={ShieldAlert}>Los entregables "Solo si ética" no se agregan a los proyectos mientras el módulo de ética esté apagado.</Aviso>
      )}
      <div className="flex flex-wrap items-center justify-end gap-3">
        {editable && fases.length < 10 && <Boton variante="secundario" icono={Plus} onClick={agregarFase}>Agregar {e('termino.fase').toLowerCase()}</Boton>}
        <span className={`text-xs font-semibold ${Math.abs(suma - 100) < 0.001 ? 'text-emerald-600' : 'text-red-600'}`}>Total de pesos: {suma} %</span>
        {editable && <Boton icono={Save} cargando={guardando} disabled={!sinGuardar} onClick={guardar}>Guardar plantilla</Boton>}
      </div>
      <p className="text-right text-xs text-slate-400">Las fases guardadas no se pueden quitar: los proyectos conservan su origen.</p>

      <ModalTipo abierto={!!modalTipo} tipo={modalTipo?.tipo} tipos={respuesta.tipos} onCerrar={() => setModalTipo(null)}
        onGuardado={(t) => { setModalTipo(null); cargar(t?.id || tipoId) }} />
      <ConfirmDialog abierto={!!eliminar} titulo="Enviar tipo a la Papelera" tono="peligro" textoConfirmar="Enviar a la Papelera" cargando={eliminando}
        mensaje={<><p className="mb-1 font-medium">{eliminar?.nombre}</p><p>Ningún proyecto lo usa. Podrá restaurarlo desde la Papelera.</p></>}
        onConfirmar={confirmarEliminar} onCancelar={() => setEliminar(null)} />
    </div>
  )
}
