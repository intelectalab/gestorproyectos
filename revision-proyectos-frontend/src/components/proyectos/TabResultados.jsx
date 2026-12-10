import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { ExternalLink, Globe, Lock, Paperclip, Pencil, Plus, Trash2, Trophy, Upload } from 'lucide-react'
import api from '@/api/axios'
import Boton, { BotonIcono } from '@/components/common/Boton'
import Campo, { Casilla, claseControl } from '@/components/common/Campo'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { Aviso, Cargando, EstadoVacio, Tarjeta } from '@/components/common/Estados'
import Insignia from '@/components/common/Insignia'
import Modal from '@/components/common/Modal'
import { InsigniaConformidad } from '@/components/proyectos/Comunes'
import { useSistema } from '@/context/SistemaContext'
import { descargarArchivo, leerErrorBlob, tamanoLegible } from '@/utils/archivos'
import { erroresDeCampos, notificarError } from '@/utils/errores'
import { ahoraLima, formatearFecha } from '@/utils/fechas'

const ACEPTA = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.jpg,.jpeg,.png,.csv,.txt'

/**
 * Resultados del proyecto (F13): productos con sus evidencias. El administrador y el jefe
 * principal deciden cuales se publican; en el portal solo se ven el tipo, el titulo, la fecha y
 * el enlace, y solo si el proyecto esta publicado con "Resultados" visible.
 */
export default function TabResultados({ proyectoId }) {
  const { e } = useSistema()
  const [datos, setDatos] = useState(null)
  const [modal, setModal] = useState(null)
  const [procesando, setProcesando] = useState(null)

  const cargar = useCallback(async () => {
    try {
      const { data } = await api.get(`proyectos/${proyectoId}/resultados`)
      setDatos(data)
    } catch (error) {
      notificarError(error)
      setDatos(false)
    }
  }, [proyectoId])

  useEffect(() => {
    cargar()
  }, [cargar])

  const alGuardar = () => {
    setModal(null)
    cargar()
  }

  const descargar = async (r, a) => {
    try {
      await descargarArchivo(`resultados/${r.id}/evidencias/${a.id}`, a.nombre)
    } catch (error) {
      notificarError(await leerErrorBlob(error), 'No se pudo descargar la evidencia.')
    }
  }

  const subirEvidencias = async (r, archivos) => {
    if (!archivos?.length) return
    const formulario = new FormData()
    ;[...archivos].forEach((a) => formulario.append('evidencias[]', a))
    setProcesando(`ev-${r.id}`)
    try {
      const { data } = await api.post(`resultados/${r.id}/evidencias`, formulario)
      toast.success(data.message)
      cargar()
    } catch (error) {
      notificarError(error, 'No se pudo subir la evidencia.')
    } finally {
      setProcesando(null)
    }
  }

  const eliminar = async () => {
    setProcesando('eliminar')
    const { resultado, archivo } = modal
    try {
      const { data } = await api.delete(archivo ? `resultados/${resultado.id}/evidencias/${archivo.id}` : `resultados/${resultado.id}`)
      toast.success(data.message)
      alGuardar()
    } catch (error) {
      notificarError(error)
    } finally {
      setProcesando(null)
    }
  }

  if (datos === null) return <Tarjeta><Cargando /></Tarjeta>
  if (datos === false) return <EstadoVacio titulo="No se pudieron cargar los resultados" />
  const { resultados, permisos, portal } = datos
  const publicos = resultados.filter((r) => r.es_publico).length

  return (
    <Tarjeta>
      <div className="flex flex-col gap-2 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
        <div>
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{e('termino.resultado', 'plural')}</h2>
          <p className="text-xs text-slate-500">Productos del proyecto: artículos, prototipos, software, capacitaciones... con sus evidencias.</p>
        </div>
        {permisos.registrar && <Boton tamano="sm" icono={Plus} onClick={() => setModal({ tipo: 'resultado' })}>Registrar {e('termino.resultado').toLowerCase()}</Boton>}
      </div>

      {publicos > 0 && !(portal.publicado && portal.muestra_resultados) && (
        <Aviso tono="aviso" icono={Globe} className="m-4">
          Hay {publicos} {publicos === 1 ? 'resultado marcado como público' : 'resultados marcados como públicos'}, pero no se ven en el portal:
          {!portal.publicado ? ' el proyecto no está publicado.' : ' falta marcar "Resultados" en la Visibilidad del proyecto.'}
        </Aviso>
      )}

      {resultados.length === 0 ? (
        <EstadoVacio icono={Trophy} titulo={`Sin ${e('termino.resultado', 'plural').toLowerCase()}`}
          descripcion={permisos.registrar ? 'Registre los productos que deja el proyecto.' : 'Aún no se registran resultados.'} />
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {resultados.map((r) => (
            <li key={r.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-800 dark:text-slate-100">{r.titulo}</span>
                  <Insignia tono="primario">{r.tipo}</Insignia>
                  {r.es_publico ? <Insignia tono="exito" icono={Globe}>Público</Insignia> : <Insignia tono="neutro" icono={Lock}>Interno</Insignia>}
                  {r.requiere_conformidad && <InsigniaConformidad estado={r.conformidad_estado} />}
                </div>
                {r.descripcion && <p className="mt-0.5 text-slate-600 dark:text-slate-300">{r.descripcion}</p>}
                <p className="text-slate-500">
                  {formatearFecha(r.fecha)}{r.fase && ` · ${e('termino.fase')} ${r.fase}`} · {r.autor}
                  {r.enlace && <> · <a href={r.enlace} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 text-primario hover:underline">Enlace <ExternalLink className="size-3" /></a></>}
                </p>
                {r.evidencias.length > 0 && (
                  <ul className="mt-1 space-y-0.5">
                    {r.evidencias.map((a) => (
                      <li key={a.id} className="flex items-center gap-1 text-slate-600 dark:text-slate-300">
                        <Paperclip className="size-3 text-slate-400" />
                        <button type="button" onClick={() => descargar(r, a)} className="truncate hover:text-primario hover:underline">{a.nombre}</button>
                        <span className="text-slate-400">({tamanoLegible(a.tamano)})</span>
                        {r.puede_editar && <BotonIcono icono={Trash2} titulo="Enviar evidencia a la Papelera" tono="peligro" onClick={() => setModal({ tipo: 'eliminar', resultado: r, archivo: a })} />}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {r.puede_editar && (
                <div className="flex shrink-0 gap-0.5">
                  <label className={`inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 ${procesando === `ev-${r.id}` ? 'pointer-events-none opacity-50' : ''}`}
                    title="Agregar evidencia">
                    <Upload className="size-4" />
                    <input type="file" multiple accept={ACEPTA} className="hidden" aria-label="Agregar evidencia" onChange={(ev) => { subirEvidencias(r, ev.target.files); ev.target.value = '' }} />
                  </label>
                  <BotonIcono icono={Pencil} titulo="Editar" onClick={() => setModal({ tipo: 'resultado', resultado: r })} />
                  <BotonIcono icono={Trash2} titulo="Enviar a la Papelera" tono="peligro" onClick={() => setModal({ tipo: 'eliminar', resultado: r })} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <ModalResultado abierto={modal?.tipo === 'resultado'} proyectoId={proyectoId} resultado={modal?.resultado} tipos={datos.tipos} fases={datos.fases}
        puedePublicar={permisos.publicar} onCerrar={() => setModal(null)} onGuardado={alGuardar} />
      <ConfirmDialog abierto={modal?.tipo === 'eliminar'} tono="peligro" textoConfirmar="Enviar a la Papelera" cargando={procesando === 'eliminar'}
        titulo={modal?.archivo ? 'Enviar evidencia a la Papelera' : 'Enviar resultado a la Papelera'}
        mensaje={modal?.archivo ? `"${modal.archivo.nombre}" dejará de verse.` : `"${modal?.resultado?.titulo}" y sus evidencias dejarán de verse. Un administrador puede restaurarlo.`}
        onConfirmar={eliminar} onCancelar={() => setModal(null)} />
    </Tarjeta>
  )
}

function ModalResultado({ abierto, proyectoId, resultado, tipos, fases, puedePublicar, onCerrar, onGuardado }) {
  const { e, modulo } = useSistema()
  const [form, setForm] = useState(null)
  const [archivos, setArchivos] = useState([])
  const [errores, setErrores] = useState({})
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (!abierto) return
    setForm(resultado
      ? { tipo_resultado_id: resultado.tipo_resultado_id, titulo: resultado.titulo, descripcion: resultado.descripcion || '', fecha: resultado.fecha,
          enlace: resultado.enlace || '', proyecto_fase_id: resultado.proyecto_fase_id || '', es_publico: resultado.es_publico,
          requiere_conformidad: !!resultado.requiere_conformidad }
      : { tipo_resultado_id: '', titulo: '', descripcion: '', fecha: ahoraLima().slice(0, 10), enlace: '', proyecto_fase_id: '', es_publico: false,
          requiere_conformidad: false })
    setArchivos([])
    setErrores({})
  }, [abierto, resultado])

  const poner = (campo, valor) => {
    setForm((f) => ({ ...f, [campo]: valor }))
    setErrores((x) => ({ ...x, [campo]: undefined }))
  }

  const guardar = async () => {
    setGuardando(true)
    try {
      let respuesta
      const cuerpo = { ...form, descripcion: form.descripcion || null, enlace: form.enlace || null, proyecto_fase_id: form.proyecto_fase_id || null }
      if (resultado) {
        respuesta = await api.put(`resultados/${resultado.id}`, cuerpo)
      } else {
        const formulario = new FormData()
        Object.entries(cuerpo).forEach(([k, v]) => {
          if (v === null || v === '') return
          formulario.append(k, typeof v === 'boolean' ? (v ? '1' : '0') : v)
        })
        archivos.forEach((a) => formulario.append('evidencias[]', a))
        respuesta = await api.post(`proyectos/${proyectoId}/resultados`, formulario)
      }
      toast.success(respuesta.data.message)
      onGuardado()
    } catch (error) {
      setErrores(erroresDeCampos(error))
      notificarError(error, 'No se pudo guardar el resultado.')
    } finally {
      setGuardando(false)
    }
  }

  if (!form) return null
  const errorArchivos = Object.entries(errores).find(([k]) => k.startsWith('evidencias'))?.[1]

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} bloquearCierre={guardando} icono={Trophy} tamano="lg"
      titulo={resultado ? `Editar ${e('termino.resultado').toLowerCase()}` : `Registrar ${e('termino.resultado').toLowerCase()}`}
      pie={<><Boton variante="secundario" onClick={onCerrar} disabled={guardando}>Cancelar</Boton><Boton cargando={guardando} onClick={guardar}>Guardar</Boton></>}>
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo etiqueta="Tipo" requerido error={errores.tipo_resultado_id}>
            <select value={form.tipo_resultado_id} onChange={(ev) => poner('tipo_resultado_id', ev.target.value)} className={claseControl(errores.tipo_resultado_id)}>
              <option value="">Seleccione</option>
              {tipos.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
            </select>
          </Campo>
          <Campo etiqueta="Fecha" requerido error={errores.fecha}>
            <input type="date" value={form.fecha} onChange={(ev) => poner('fecha', ev.target.value)} className={claseControl(errores.fecha)} />
          </Campo>
        </div>
        <Campo etiqueta="Título" requerido error={errores.titulo}>
          <input value={form.titulo} onChange={(ev) => poner('titulo', ev.target.value)} maxLength={200} className={claseControl(errores.titulo)} />
        </Campo>
        <Campo etiqueta="Descripción" error={errores.descripcion}>
          <textarea value={form.descripcion} onChange={(ev) => poner('descripcion', ev.target.value)} rows={3} maxLength={1000} className={`${claseControl(errores.descripcion)} h-auto py-2`} />
        </Campo>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo etiqueta="Enlace" error={errores.enlace} ayuda="Publicación, repositorio o video (https://...).">
            <input type="url" value={form.enlace} onChange={(ev) => poner('enlace', ev.target.value)} maxLength={255} className={claseControl(errores.enlace)} />
          </Campo>
          <Campo etiqueta={e('termino.fase')} error={errores.proyecto_fase_id}>
            <select value={form.proyecto_fase_id} onChange={(ev) => poner('proyecto_fase_id', ev.target.value)} className={claseControl(errores.proyecto_fase_id)}>
              <option value="">Del proyecto en general</option>
              {fases.map((f) => <option key={f.id} value={f.id}>{f.nombre}</option>)}
            </select>
          </Campo>
        </div>
        {!resultado && (
          <Campo etiqueta="Evidencias" error={errorArchivos} ayuda="Hasta 10 archivos de 25 MB. Nunca se publican en el portal.">
            <input type="file" multiple accept={ACEPTA} onChange={(ev) => setArchivos([...(ev.target.files || [])])}
              className="block w-full text-xs file:mr-3 file:rounded-md file:border-0 file:bg-primario-suave file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-primario" />
          </Campo>
        )}
        {modulo('contraparte') && (
          <Casilla id="res-conformidad" etiqueta={`Requiere conformidad de la ${e('rol.contraparte').toLowerCase()}`} checked={!!form.requiere_conformidad}
            onChange={(v) => poner('requiere_conformidad', v)} descripcion={`Se podrá pedir a la ${e('rol.contraparte').toLowerCase()} que lo otorgue u observe.`} />
        )}
        {puedePublicar ? (
          <Casilla id="res-publico" etiqueta="Mostrar en el portal público" checked={!!form.es_publico} onChange={(v) => poner('es_publico', v)}
            descripcion='Se ve si el proyecto está publicado y tiene "Resultados" marcado en su Visibilidad. Solo título, tipo, fecha y enlace.' />
        ) : (
          <p className="flex items-center gap-1 text-xs text-slate-500"><Lock className="size-3.5" />Publicarlo en el portal lo decide el {e('cargo.jefe_principal').toLowerCase()} o el administrador.</p>
        )}
      </div>
    </Modal>
  )
}
