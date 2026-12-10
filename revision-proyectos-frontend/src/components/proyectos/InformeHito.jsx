import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { ChevronDown, FileBarChart, MessageSquareWarning, Save, Send } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import Campo, { claseControl } from '@/components/common/Campo'
import { Aviso, Cargando } from '@/components/common/Estados'
import Insignia from '@/components/common/Insignia'
import Modal from '@/components/common/Modal'
import ContenidoHtml from '@/components/editor/ContenidoHtml'
import EditorTexto from '@/components/editor/EditorTexto'
import { BarraAvance } from '@/components/proyectos/Comunes'
import { useSistema } from '@/context/SistemaContext'
import { erroresDeCampos, notificarError } from '@/utils/errores'
import { formatearFechaHora } from '@/utils/fechas'

const TONO = { borrador: 'neutro', presentado: 'primario', observado: 'aviso', aprobado: 'exito' }

const numero = (v) => (v === null || v === undefined ? '—' : Number(v).toLocaleString('es-PE', { maximumFractionDigits: 2 }))

/**
 * Informe de hito de una fase (F7), dentro de la tarjeta de la fase: el consultor lo redacta y
 * presenta; el jefe principal lo observa. La fase solo se aprueba con el informe presentado y
 * un cumplimiento igual o mayor al umbral.
 */
export default function InformeHito({ fase, abiertoInicial, onCambio }) {
  const { e } = useSistema()
  const [abierto, setAbierto] = useState(abiertoInicial)
  const [datos, setDatos] = useState(null)
  const [form, setForm] = useState({ analisis: '', trl_alcanzado: '', comentarios: {} })
  const [procesando, setProcesando] = useState(null)
  const [observar, setObservar] = useState(false)
  const nombre = e('termino.informe_hito')
  const resumen = fase.informe

  const cargar = useCallback(async () => {
    try {
      const { data } = await api.get(`proyecto-fases/${fase.id}/informe`)
      setDatos(data)
      setForm({
        analisis: data.informe?.analisis || '',
        trl_alcanzado: data.informe?.trl_alcanzado ?? '',
        comentarios: Object.fromEntries(data.indicadores.map((i) => [i.indicador_id, i.comentario || ''])),
      })
    } catch (error) {
      notificarError(error)
      setDatos(false)
    }
  }, [fase.id])

  useEffect(() => {
    if (abierto && datos === null) cargar()
  }, [abierto, datos, cargar])

  const enviar = async (accion) => {
    setProcesando(accion)
    const cuerpo = { analisis: form.analisis, comentarios: form.comentarios, ...(datos.trl ? { trl_alcanzado: form.trl_alcanzado || null } : {}) }
    try {
      const { data } = accion === 'presentar'
        ? await api.post(`proyecto-fases/${fase.id}/informe/presentar`, cuerpo)
        : await api.put(`proyecto-fases/${fase.id}/informe`, cuerpo)
      toast.success(data.message)
      await cargar()
      onCambio?.()
    } catch (error) {
      notificarError(error, 'No se pudo guardar el informe.')
    } finally {
      setProcesando(null)
    }
  }

  const estado = datos?.informe?.estado || resumen?.estado
  const umbral = datos?.umbral
  const cumplimiento = datos ? (['presentado', 'aprobado'].includes(datos.informe?.estado) ? datos.informe.cumplimiento : datos.cumplimiento_estimado) : resumen?.cumplimiento

  return (
    <div className="border-t border-slate-100 dark:border-slate-800">
      <button type="button" onClick={() => setAbierto((a) => !a)} aria-expanded={abierto}
        className="flex w-full flex-wrap items-center gap-2 px-4 py-2.5 text-left text-xs hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
        <FileBarChart className="size-4 text-slate-400" />
        <span className="font-semibold text-slate-700 dark:text-slate-200">{nombre}</span>
        {estado ? <Insignia tono={TONO[estado]}>{datos?.informe?.estado_nombre || resumen?.estado_nombre}</Insignia> : <Insignia tono="neutro">Sin redactar</Insignia>}
        {cumplimiento !== null && cumplimiento !== undefined && <span className="text-slate-500">Cumplimiento {numero(cumplimiento)} %</span>}
        <ChevronDown className={`ml-auto size-3.5 text-slate-400 transition-transform ${abierto ? 'rotate-180' : ''}`} />
      </button>

      {abierto && (datos === null ? <Cargando /> : datos === false ? null : (
        <div className="space-y-3 px-4 pb-4">
          {datos.exigido && (
            <p className="text-xs text-slate-500">
              Para aprobar la fase, el informe debe estar presentado{datos.indicadores.length > 0 && ` y su cumplimiento llegar al ${numero(umbral)} %`}.
            </p>
          )}
          {datos.informe?.estado === 'observado' && (
            <Aviso tono="aviso" icono={MessageSquareWarning} titulo={`Observado por ${datos.informe.revisado_por}`}>
              {datos.informe.comentario_revision}
            </Aviso>
          )}

          {datos.indicadores.length === 0 ? (
            <p className="text-xs text-slate-400">Esta fase no tiene {e('termino.indicador', 'plural').toLowerCase()}. Se asignan en la pestaña Indicadores; sin ellos, el informe vale por su análisis.</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-100 dark:border-slate-800">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="bg-slate-50/80 text-slate-500 dark:bg-slate-800/40">
                  <tr>
                    <th className="px-3 py-2 font-medium">{e('termino.indicador')}</th>
                    <th className="px-3 py-2 text-right font-medium">Línea base</th>
                    <th className="px-3 py-2 text-right font-medium">Meta</th>
                    <th className="px-3 py-2 text-right font-medium">Logrado</th>
                    <th className="w-32 px-3 py-2 font-medium">Cumplimiento</th>
                    <th className="px-3 py-2 font-medium">Comentario</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {datos.indicadores.map((i) => (
                    <tr key={i.indicador_id}>
                      <td className="px-3 py-2 font-medium text-slate-700 dark:text-slate-200">{i.nombre} <span className="font-normal text-slate-400">({i.unidad})</span></td>
                      <td className="px-3 py-2 text-right tabular-nums">{numero(i.linea_base)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{numero(i.meta)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{i.logrado === null ? <span className="text-slate-400">Sin medir</span> : numero(i.logrado)}</td>
                      <td className="px-3 py-2"><BarraAvance valor={i.cumplimiento} /></td>
                      <td className="px-3 py-2">
                        {datos.permisos.editar ? (
                          <input value={form.comentarios[i.indicador_id] || ''} maxLength={255} aria-label={`Comentario de ${i.nombre}`}
                            onChange={(ev) => setForm((f) => ({ ...f, comentarios: { ...f.comentarios, [i.indicador_id]: ev.target.value } }))}
                            className={`${claseControl()} h-8 text-xs`} />
                        ) : <span className="text-slate-600 dark:text-slate-300">{i.comentario || '—'}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!['presentado', 'aprobado'].includes(datos.informe?.estado) && (
                <p className="border-t border-slate-100 px-3 py-1.5 text-xs text-slate-400 dark:border-slate-800">
                  Valores de hoy, tomados de la última medición de cada {e('termino.indicador').toLowerCase()}. Se fijan al presentar el informe.
                </p>
              )}
            </div>
          )}

          {datos.indicadores.length > 0 && cumplimiento !== null && (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="text-slate-500">Cumplimiento del informe</span>
              <div className="w-40"><BarraAvance valor={cumplimiento} /></div>
              <Insignia tono={cumplimiento >= umbral ? 'exito' : 'peligro'}>{cumplimiento >= umbral ? 'Alcanza el umbral' : `Bajo el umbral (${numero(umbral)} %)`}</Insignia>
            </div>
          )}

          {datos.permisos.editar ? (
            <>
              <Campo etiqueta="Análisis del avance de la fase" requerido>
                <EditorTexto valor={form.analisis} onChange={(v) => setForm((f) => ({ ...f, analisis: v }))} etiqueta="Análisis"
                  placeholder="Qué se logró, qué falta, dificultades y próximos pasos." />
              </Campo>
              {datos.trl && (
                <Campo etiqueta="TRL alcanzado" className="max-w-40">
                  <select value={form.trl_alcanzado} onChange={(ev) => setForm((f) => ({ ...f, trl_alcanzado: ev.target.value }))} className={claseControl()}>
                    <option value="">Sin indicar</option>
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => <option key={n} value={n}>TRL {n}</option>)}
                  </select>
                </Campo>
              )}
              <div className="flex flex-wrap justify-end gap-2">
                <Boton variante="secundario" icono={Save} cargando={procesando === 'guardar'} disabled={!!procesando} onClick={() => enviar('guardar')}>Guardar borrador</Boton>
                <Boton icono={Send} cargando={procesando === 'presentar'} disabled={!!procesando} onClick={() => enviar('presentar')}>Presentar informe</Boton>
              </div>
            </>
          ) : datos.informe?.analisis ? (
            <div>
              <p className="mb-1 text-xs font-medium text-slate-500">Análisis</p>
              <ContenidoHtml html={datos.informe.analisis} className="text-xs" />
              {datos.informe.trl_alcanzado && <p className="mt-1 text-xs text-slate-500">TRL alcanzado: {datos.informe.trl_alcanzado}</p>}
            </div>
          ) : (
            <p className="text-xs text-slate-400">El equipo aún no redacta el informe.</p>
          )}

          {datos.informe?.presentado_por && (
            <p className="text-xs text-slate-400">
              Presentado por {datos.informe.presentado_por} · {formatearFechaHora(datos.informe.presentado_at)}
              {datos.informe.estado === 'aprobado' && datos.informe.revisado_por && ` · Aprobado con la fase por ${datos.informe.revisado_por}`}
            </p>
          )}
          {datos.permisos.observar && (
            <div className="flex justify-end">
              <Boton tamano="sm" variante="secundario" icono={MessageSquareWarning} onClick={() => setObservar(true)}>Observar informe</Boton>
            </div>
          )}
        </div>
      ))}

      <ModalObservar abierto={observar} fase={fase} nombre={nombre} onCerrar={() => setObservar(false)}
        onGuardado={() => { setObservar(false); cargar(); onCambio?.() }} />
    </div>
  )
}

function ModalObservar({ abierto, fase, nombre, onCerrar, onGuardado }) {
  const [comentario, setComentario] = useState('')
  const [error, setError] = useState(null)
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (abierto) {
      setComentario('')
      setError(null)
    }
  }, [abierto])

  const guardar = async () => {
    setGuardando(true)
    try {
      const { data } = await api.post(`proyecto-fases/${fase.id}/informe/observar`, { comentario })
      toast.success(data.message)
      onGuardado()
    } catch (err) {
      setError(erroresDeCampos(err).comentario || null)
      notificarError(err, 'No se pudo observar el informe.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} bloquearCierre={guardando} icono={MessageSquareWarning} titulo={`Observar ${nombre.toLowerCase()}`} descripcion={`${fase.orden}. ${fase.nombre}`}
      pie={<><Boton variante="secundario" onClick={onCerrar} disabled={guardando}>Cancelar</Boton><Boton icono={MessageSquareWarning} cargando={guardando} onClick={guardar}>Observar</Boton></>}>
      <Campo etiqueta="Qué debe corregirse" requerido error={error}>
        <textarea value={comentario} onChange={(ev) => { setComentario(ev.target.value); setError(null) }} rows={4} maxLength={2000}
          className={`${claseControl(error)} h-auto py-2`} />
      </Campo>
    </Modal>
  )
}
