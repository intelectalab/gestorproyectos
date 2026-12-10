import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { ArchiveRestore, Award, ClipboardList, MessageSquarePlus, RotateCcw, Save, Send } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import Campo, { Casilla, claseControl } from '@/components/common/Campo'
import { Aviso } from '@/components/common/Estados'
import Modal from '@/components/common/Modal'
import SelectBuscable from '@/components/common/SelectBuscable'
import EditorTexto from '@/components/editor/EditorTexto'
import { errorAdjuntos, SelectorAdjuntos } from '@/components/entregables/Comunes'
import { faseActiva } from '@/components/proyectos/Comunes'
import { useSistema } from '@/context/SistemaContext'
import { datosPapelera, erroresDeCampos, notificarError } from '@/utils/errores'

/**
 * Crear o editar un entregable.
 * fases: [{ id, orden, nombre, estado, fecha_fin }] (solo para crear).
 */
export function ModalEntregable({ abierto, proyectoId, entregable, fases = [], faseInicial, consultores = [], tipos = [], tieneRubrica, onCerrar, onGuardado }) {
  const { e, modulo } = useSistema()
  const [datos, setDatos] = useState(null)
  const [errores, setErrores] = useState({})
  const [papelera, setPapelera] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const editando = !!entregable
  const fasesAbiertas = fases.filter((f) => f.estado !== 'aprobada')

  useEffect(() => {
    if (!abierto) return
    setErrores({})
    setPapelera(null)
    if (entregable) {
      setDatos({
        titulo: entregable.titulo, tipo_entregable_id: entregable.tipo_entregable_id || '', instrucciones: entregable.instrucciones || '',
        fecha_limite: entregable.fecha_limite || '', obligatorio: entregable.obligatorio, calificable: entregable.calificable,
        requiere_conformidad: !!entregable.requiere_conformidad, asignados: entregable.asignados_ids || [],
      })
    } else {
      const fase = fasesAbiertas.find((f) => f.id === faseInicial) || fasesAbiertas.find((f) => faseActiva(f)) || fasesAbiertas[0]
      setDatos({
        titulo: '', proyecto_fase_id: fase?.id || '', tipo_entregable_id: '', instrucciones: '', fecha_limite: fase?.fecha_fin || '',
        obligatorio: true, calificable: !!tieneRubrica, requiere_conformidad: false, asignados: consultores.map((c) => c.id),
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto, entregable])

  const poner = (campo, valor) => {
    setDatos((d) => ({ ...d, [campo]: valor }))
    setErrores((x) => ({ ...x, [campo]: undefined }))
  }

  const guardar = async () => {
    setGuardando(true)
    setPapelera(null)
    try {
      const cuerpo = { ...datos, tipo_entregable_id: datos.tipo_entregable_id || null }
      const { data } = editando ? await api.put(`entregables/${entregable.id}`, cuerpo) : await api.post(`proyectos/${proyectoId}/entregables`, cuerpo)
      toast.success(data.message)
      onGuardado(data.entregable?.id)
    } catch (error) {
      setErrores(erroresDeCampos(error))
      if (datosPapelera(error)) setPapelera(error.response.data.message)
      notificarError(error, 'No se pudo guardar el entregable.')
    } finally {
      setGuardando(false)
    }
  }

  const errorAsignados = errores.asignados || Object.entries(errores).find(([k]) => k.startsWith('asignados.'))?.[1]

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} bloquearCierre={guardando} tamano="lg" icono={ClipboardList}
      titulo={editando ? `Editar ${e('termino.entregable').toLowerCase()}` : `Nuevo ${e('termino.entregable').toLowerCase()}`}
      descripcion={editando && entregable.de_plantilla ? 'Viene de la plantilla de la fase: puede ajustarlo, pero no eliminarlo.' : undefined}
      pie={<><Boton variante="secundario" onClick={onCerrar} disabled={guardando}>Cancelar</Boton><Boton icono={Save} cargando={guardando} onClick={guardar}>Guardar</Boton></>}>
      {datos && (
        <div className="space-y-3">
          {papelera && <Aviso tono="aviso" icono={ArchiveRestore}>{papelera}</Aviso>}
          <Campo etiqueta="Título" requerido error={errores.titulo}>
            <input value={datos.titulo} onChange={(ev) => poner('titulo', ev.target.value)} maxLength={200} placeholder="Mapa de actores de la comunidad"
              className={claseControl(errores.titulo)} />
          </Campo>
          <div className="grid gap-3 sm:grid-cols-2">
            {!editando && (
              <Campo etiqueta={e('termino.fase')} requerido error={errores.proyecto_fase_id}>
                <select value={datos.proyecto_fase_id} onChange={(ev) => poner('proyecto_fase_id', Number(ev.target.value))} className={claseControl(errores.proyecto_fase_id)}>
                  {fasesAbiertas.map((f) => <option key={f.id} value={f.id}>{f.orden}. {f.nombre}{faseActiva(f) ? ' (actual)' : ''}</option>)}
                </select>
              </Campo>
            )}
            <Campo etiqueta="Tipo" error={errores.tipo_entregable_id}>
              <SelectBuscable opciones={tipos.map((t) => ({ valor: t.id, etiqueta: t.nombre }))} valor={datos.tipo_entregable_id}
                onChange={(v) => poner('tipo_entregable_id', v)} permitirVacio />
            </Campo>
            <Campo etiqueta="Fecha límite" requerido error={errores.fecha_limite}>
              <input type="date" value={datos.fecha_limite} onChange={(ev) => poner('fecha_limite', ev.target.value)} className={claseControl(errores.fecha_limite)} />
            </Campo>
          </div>
          <Campo etiqueta="Instrucciones" error={errores.instrucciones}>
            <EditorTexto valor={datos.instrucciones} onChange={(v) => poner('instrucciones', v)} etiqueta="Instrucciones"
              placeholder={`Qué debe entregar el ${e('rol.consultor').toLowerCase()}, formato y criterios.`} error={errores.instrucciones} />
          </Campo>
          <Campo etiqueta={`${e('rol.consultor', 'plural')} responsables`} requerido error={errorAsignados}>
            <SelectBuscable multiple opciones={consultores.map((c) => ({ valor: c.id, etiqueta: c.nombre }))} valor={datos.asignados}
              onChange={(v) => poner('asignados', v)} placeholder={`Elija ${e('rol.consultor', 'plural').toLowerCase()} del equipo`} />
          </Campo>
          <div className="grid gap-2 sm:grid-cols-2">
            <Casilla id="ent-obligatorio" etiqueta="Obligatorio" descripcion="Cuenta para el avance y debe completarse para aprobar la fase."
              checked={datos.obligatorio} onChange={(v) => poner('obligatorio', v)} />
            <Casilla id="ent-calificable" etiqueta="Se califica con la rúbrica" disabled={!tieneRubrica || (editando && entregable.estado === 'completado')}
              descripcion={tieneRubrica ? 'Al completarlo, el jefe pone una nota por criterio.' : 'El proyecto no tiene rúbrica.'}
              checked={datos.calificable} onChange={(v) => poner('calificable', v)} />
          </div>
          {modulo('contraparte') && (
            <Casilla id="ent-conformidad" etiqueta={`Requiere conformidad de la ${e('rol.contraparte').toLowerCase()}`}
              descripcion={`Al completarlo, se le puede pedir a la ${e('rol.contraparte').toLowerCase()} que lo otorgue u observe. Solo verá los archivos entregados.`}
              checked={!!datos.requiere_conformidad} onChange={(v) => poner('requiere_conformidad', v)} />
          )}
          {errores.calificable && <p className="text-xs text-red-600">{errores.calificable}</p>}
        </div>
      )}
    </Modal>
  )
}

/** Nivel de logro cuyo rango contiene la nota. */
function nivelDe(rubrica, nota) {
  return [...(rubrica?.niveles || [])].sort((a, b) => a.nota_min - b.nota_min).filter((n) => n.nota_min <= nota).pop()?.nombre
}

/**
 * Calificar con la rubrica (completar un entregable o aprobar una fase).
 * Sin rubrica solo pide el comentario.
 */
export function ModalCalificar({ abierto, titulo, descripcion, rubrica, url, textoBoton = 'Completar', icono = Award, aviso, onCerrar, onGuardado }) {
  const [notas, setNotas] = useState({})
  const [comentario, setComentario] = useState('')
  const [errores, setErrores] = useState({})
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (abierto) {
      setNotas({})
      setComentario('')
      setErrores({})
    }
  }, [abierto])

  const final = useMemo(() => {
    if (!rubrica) return null
    const completas = rubrica.criterios.every((c) => notas[c.id] !== undefined && notas[c.id] !== '')
    if (!completas) return null
    return Math.round(rubrica.criterios.reduce((s, c) => s + Number(notas[c.id]) * c.peso / 100, 0) * 100) / 100
  }, [notas, rubrica])

  const enviar = async () => {
    setGuardando(true)
    try {
      const { data } = await api.post(url, { notas: rubrica ? notas : undefined, comentario: comentario || null })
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
    <Modal abierto={abierto} onCerrar={onCerrar} bloquearCierre={guardando} tamano="lg" icono={icono} titulo={titulo} descripcion={descripcion}
      pie={<><Boton variante="secundario" onClick={onCerrar} disabled={guardando}>Cancelar</Boton><Boton icono={icono} cargando={guardando} onClick={enviar}>{textoBoton}</Boton></>}>
      <div className="space-y-3">
        {aviso}
        {rubrica ? (
          <>
            <p className="text-xs text-slate-500">{rubrica.nombre} · escala de {rubrica.escala_min} a {rubrica.escala_max}</p>
            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
              <table className="w-full min-w-[460px] text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-800/40">
                  <tr><th className="px-3 py-2 font-medium">Criterio</th><th className="px-3 py-2 text-right font-medium">Peso</th><th className="w-28 px-3 py-2 font-medium">Nota</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {rubrica.criterios.map((c) => (
                    <tr key={c.id}>
                      <td className="px-3 py-2">
                        <div className="font-medium text-slate-700 dark:text-slate-200">{c.nombre}</div>
                        {c.descripcion && <div className="text-slate-400">{c.descripcion}</div>}
                        {errores[`notas.${c.id}`] && <div className="text-red-600 dark:text-red-400">{errores[`notas.${c.id}`]}</div>}
                      </td>
                      <td className="px-3 py-2 text-right text-slate-500">{c.peso} %</td>
                      <td className="px-3 py-2">
                        <input type="number" inputMode="decimal" step="0.5" min={rubrica.escala_min} max={rubrica.escala_max} value={notas[c.id] ?? ''}
                          aria-label={`Nota de ${c.nombre}`} onChange={(ev) => setNotas((n) => ({ ...n, [c.id]: ev.target.value }))}
                          className={claseControl(errores[`notas.${c.id}`])} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/50">
              <span className="text-xs text-slate-500">Nota final ponderada</span>
              <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                {final === null ? '—' : final.toFixed(2)}
                {final !== null && nivelDe(rubrica, final) && <span className="ml-2 text-xs font-normal text-slate-500">{nivelDe(rubrica, final)}</span>}
              </span>
            </div>
          </>
        ) : (
          <Aviso>Sin rúbrica: se completa sin nota.</Aviso>
        )}
        <Campo etiqueta="Comentario" error={errores.comentario}>
          <textarea value={comentario} onChange={(ev) => setComentario(ev.target.value)} rows={3} maxLength={2000}
            className={`${claseControl(errores.comentario)} h-auto py-2`} placeholder="Retroalimentación general (opcional)" />
        </Campo>
      </div>
    </Modal>
  )
}

/** Pide un motivo y lo envia (reabrir una fase o un entregable). */
export function ModalMotivo({ abierto, titulo, descripcion, url, minimo = 5, maximo = 500, textoBoton = 'Reabrir', aviso, onCerrar, onGuardado }) {
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState(null)
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (abierto) {
      setMotivo('')
      setError(null)
    }
  }, [abierto])

  const enviar = async () => {
    setGuardando(true)
    try {
      const { data } = await api.post(url, { motivo })
      toast.success(data.message)
      onGuardado()
    } catch (err) {
      setError(erroresDeCampos(err).motivo || null)
      notificarError(err)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} bloquearCierre={guardando} icono={RotateCcw} titulo={titulo} descripcion={descripcion}
      pie={<><Boton variante="secundario" onClick={onCerrar} disabled={guardando}>Cancelar</Boton><Boton variante="acento" icono={RotateCcw} cargando={guardando} onClick={enviar}>{textoBoton}</Boton></>}>
      <div className="space-y-3">
        {aviso}
        <Campo etiqueta="Motivo" requerido error={error} ayuda={`Al menos ${minimo} caracteres. Queda en el historial.`}>
          <textarea value={motivo} onChange={(ev) => { setMotivo(ev.target.value); setError(null) }} rows={3} maxLength={maximo}
            className={`${claseControl(error)} h-auto py-2`} />
        </Campo>
      </div>
    </Modal>
  )
}

/** Nueva consulta para el equipo del proyecto. */
export function ModalConsulta({ abierto, proyectoId, onCerrar, onGuardado }) {
  const { e } = useSistema()
  const [titulo, setTitulo] = useState('')
  const [contenido, setContenido] = useState('')
  const [adjuntos, setAdjuntos] = useState([])
  const [errores, setErrores] = useState({})
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (abierto) {
      setTitulo('')
      setContenido('')
      setAdjuntos([])
      setErrores({})
    }
  }, [abierto])

  const enviar = async () => {
    const formulario = new FormData()
    formulario.append('titulo', titulo)
    formulario.append('contenido', contenido)
    adjuntos.forEach((a) => formulario.append('adjuntos[]', a))
    setGuardando(true)
    try {
      const { data } = await api.post(`proyectos/${proyectoId}/consultas`, formulario)
      toast.success(data.message)
      onGuardado(data.entregable?.id)
    } catch (error) {
      setErrores(erroresDeCampos(error))
      notificarError(error, 'No se pudo enviar la consulta.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} bloquearCierre={guardando} tamano="lg" icono={MessageSquarePlus} titulo={`Nueva ${e('termino.consulta').toLowerCase()}`}
      descripcion="La verá todo el equipo del proyecto. No cuenta para el avance."
      pie={<><Boton variante="secundario" onClick={onCerrar} disabled={guardando}>Cancelar</Boton><Boton icono={Send} cargando={guardando} onClick={enviar}>Enviar</Boton></>}>
      <div className="space-y-3">
        <Campo etiqueta="Asunto" requerido error={errores.titulo}>
          <input value={titulo} onChange={(ev) => setTitulo(ev.target.value)} maxLength={200} className={claseControl(errores.titulo)} />
        </Campo>
        <Campo etiqueta="Mensaje" requerido error={errores.contenido}>
          <EditorTexto valor={contenido} onChange={setContenido} etiqueta="Mensaje de la consulta" error={errores.contenido} />
        </Campo>
        <SelectorAdjuntos archivos={adjuntos} onChange={setAdjuntos} error={errorAdjuntos(errores)} />
      </div>
    </Modal>
  )
}
