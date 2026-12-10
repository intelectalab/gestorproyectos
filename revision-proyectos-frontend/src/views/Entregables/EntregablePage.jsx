import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import toast from 'react-hot-toast'
import {
  ArrowLeft, Award, CheckCheck, CheckCircle2, CircleDot, CornerDownRight, Download, FileText, History, Lock, MessageSquare, Pencil, Quote, Reply,
  RotateCcw, Send, Star, Trash2, X,
} from 'lucide-react'
import api from '@/api/axios'
import Avatar from '@/components/common/Avatar'
import Boton, { BotonIcono } from '@/components/common/Boton'
import { Casilla } from '@/components/common/Campo'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { Aviso, Cargando, EstadoVacio, Tarjeta } from '@/components/common/Estados'
import Insignia from '@/components/common/Insignia'
import ContenidoHtml from '@/components/editor/ContenidoHtml'
import EditorTexto, { htmlVacio } from '@/components/editor/EditorTexto'
import { errorAdjuntos, EstadoEntregable, SelectorAdjuntos, Vencimiento } from '@/components/entregables/Comunes'
import { ModalCalificar, ModalEntregable, ModalMotivo } from '@/components/entregables/Modales'
import { InsigniaConformidad } from '@/components/proyectos/Comunes'
import { useSistema } from '@/context/SistemaContext'
import { descargarArchivo, leerErrorBlob, tamanoLegible } from '@/utils/archivos'
import { erroresDeCampos, notificarError } from '@/utils/errores'
import { formatearFecha, formatearFechaHora, tiempoRelativo } from '@/utils/fechas'

function Dato({ titulo, children }) {
  return (
    <div>
      <dt className="text-xs text-slate-400">{titulo}</dt>
      <dd className="text-xs text-slate-700 dark:text-slate-200">{children || '—'}</dd>
    </div>
  )
}

/** Texto plano de un mensaje para citarlo (sin etiquetas, recortado). */
function textoParaCita(html) {
  const div = document.createElement('div')
  div.innerHTML = html || ''
  const texto = (div.textContent || '').replace(/\s+/g, ' ').trim()
  return texto.length > 500 ? `${texto.slice(0, 500)}…` : texto
}

function escaparHtml(texto) {
  return texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/** Bloque de cita que se inserta en el editor. */
function htmlCita(m) {
  return `<blockquote><p><strong>${escaparHtml(m.autor || '')} escribió:</strong></p><p>${escaparHtml(textoParaCita(m.contenido))}</p></blockquote><p></p>`
}

/** Un mensaje del hilo con sus adjuntos. */
function Mensaje({ m, e, onResponder, onCitar, onDescargar, puedeResponder, respuesta = false }) {
  const tono = m.autor_rol === 'jefe' ? 'primario' : m.autor_rol === 'consultor' ? 'neutro' : 'aviso'
  const rol = m.autor_rol === 'jefe' ? e('rol.jefe') : m.autor_rol === 'consultor' ? e('rol.consultor') : 'Administrador'
  return (
    <div className={`rounded-lg border px-3 py-2.5 ${respuesta ? 'border-slate-100 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/30' : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'}`}>
      <div className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
        <Avatar usuarioId={m.autor_id} fotoId={m.autor_foto_id} nombre={m.autor} tamano="xs" />
        <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">{m.autor}</span>
        <Insignia tono={tono}>{rol}</Insignia>
        {m.estado_resultante && (
          <Insignia tono={m.estado_resultante === 'observado' ? 'aviso' : m.estado_resultante === 'revision' ? 'primario' : 'exito'} icono={CircleDot}>
            {m.estado_resultante === 'revision' ? 'Entregado para revisión' : m.estado_resultante === 'observado' ? 'Observación' : m.estado_resultante_nombre}
          </Insignia>
        )}
        {m.nuevo && <Insignia tono="peligro">Nuevo</Insignia>}
        <span className="ml-auto text-xs text-slate-400" title={formatearFechaHora(m.fecha)}>{tiempoRelativo(m.fecha)}</span>
      </div>
      {!htmlVacio(m.contenido) && <ContenidoHtml html={m.contenido} />}
      {m.adjuntos.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {m.adjuntos.map((a) => (
            <li key={a.id}>
              <button type="button" onClick={() => onDescargar(a)}
                className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 hover:border-primario hover:text-primario dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                <FileText className="size-3.5 shrink-0" />
                <span className="truncate">{a.nombre}</span>
                <span className="text-slate-400">v{a.version} · {tamanoLegible(a.tamano)}</span>
                <Download className="size-3.5 shrink-0" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-3">
        {puedeResponder && !respuesta && (
          <button type="button" onClick={() => onResponder(m)} className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-primario">
            <Reply className="size-3.5" /> Responder
          </button>
        )}
        {puedeResponder && !htmlVacio(m.contenido) && (
          <button type="button" onClick={() => onCitar(m)} className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-primario">
            <Quote className="size-3.5" /> Citar
          </button>
        )}
        {Array.isArray(m.leido_por) && (
          <span className="ml-auto inline-flex items-center gap-1 text-xs text-slate-400"
            title={m.leido_por.map((l) => `${l.nombre} · ${formatearFechaHora(l.fecha)}`).join('\n') || undefined}>
            <CheckCheck className={`size-3.5 ${m.leido_por.length ? 'text-emerald-500' : ''}`} />
            {m.leido_por.length ? `Leído por ${m.leido_por.length === 1 ? m.leido_por[0].nombre : `${m.leido_por.length} personas`}` : 'Aún sin leer'}
          </span>
        )}
      </div>
    </div>
  )
}

export default function EntregablePage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { e } = useSistema()
  const [d, setD] = useState(null)
  const [modal, setModal] = useState(null)
  const [contenido, setContenido] = useState('')
  const [adjuntos, setAdjuntos] = useState([])
  const [accion, setAccion] = useState(false)
  const [cerrandoConsulta, setCerrandoConsulta] = useState(false)
  const [respondiendo, setRespondiendo] = useState(null)
  const [errores, setErrores] = useState({})
  const [enviando, setEnviando] = useState(false)
  const [eliminando, setEliminando] = useState(false)

  const cargar = useCallback(async () => {
    try {
      const { data } = await api.get(`entregables/${id}`)
      setD(data)
    } catch (error) {
      notificarError(error)
      if (error.response?.status === 404) navigate('/entregables', { replace: true })
    }
  }, [id, navigate])

  useEffect(() => {
    setD(null)
    setContenido('')
    setAdjuntos([])
    setRespondiendo(null)
    cargar()
  }, [cargar])

  // La casilla empieza sin marcar: una pregunta no debe entregar ni cambiar el estado.
  useEffect(() => {
    if (d) setAccion(false)
  }, [d])

  // Al adjuntar el primer archivo, el consultor entrega por defecto (puede desmarcarlo).
  const cambiarAdjuntos = (lista) => {
    if (d?.permisos.entregar && adjuntos.length === 0 && lista.length > 0) setAccion(true)
    setAdjuntos(lista)
  }

  // Agrega la cita al final de lo que se esta escribiendo.
  const citar = (m) => {
    setContenido((actual) => `${htmlVacio(actual) ? '' : actual}${htmlCita(m)}`)
    document.getElementById('editor-respuesta')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  const descargar = async (adjunto) => {
    try {
      await descargarArchivo(`entregables/${id}/adjuntos/${adjunto.id}`, adjunto.nombre)
    } catch (error) {
      notificarError(await leerErrorBlob(error), 'No se pudo descargar el archivo.')
    }
  }

  const enviar = async () => {
    const formulario = new FormData()
    formulario.append('contenido', contenido)
    if (respondiendo) formulario.append('parent_id', respondiendo.id)
    if (accion && d.permisos.entregar) formulario.append('accion', 'entregar')
    if (accion && d.permisos.observar && !d.permisos.entregar) formulario.append('accion', 'observar')
    adjuntos.forEach((a) => formulario.append('adjuntos[]', a))
    setEnviando(true)
    try {
      const { data } = await api.post(`entregables/${id}/mensajes`, formulario)
      toast.success(data.message)
      setContenido('')
      setAdjuntos([])
      setRespondiendo(null)
      setErrores({})
      cargar()
    } catch (error) {
      setErrores(erroresDeCampos(error))
      notificarError(error, 'No se pudo enviar el mensaje.')
    } finally {
      setEnviando(false)
    }
  }

  const eliminar = async () => {
    setEliminando(true)
    try {
      const { data } = await api.delete(`entregables/${id}`)
      toast.success(data.message)
      navigate(`/proyectos/${d.proyecto.id}?pestana=${d.tipo === 'consulta' ? 'consultas' : 'fases'}`)
    } catch (error) {
      notificarError(error)
      setEliminando(false)
    }
  }

  const alGuardar = () => {
    setModal(null)
    cargar()
  }

  if (!d) return <Cargando />
  const p = d.permisos
  const esConsulta = d.tipo === 'consulta'
  const principales = d.mensajes.filter((m) => !m.parent_id)
  const respuestas = (padre) => d.mensajes.filter((m) => m.parent_id === padre.id)
  const consultor = e('rol.consultor').toLowerCase()

  return (
    <>
      <div className="mb-3 flex flex-wrap gap-3">
        <button type="button" onClick={() => navigate(-1)} className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-primario">
          <ArrowLeft className="size-3.5" /> Volver
        </button>
        <Link to={`/proyectos/${d.proyecto.id}?pestana=${esConsulta ? 'consultas' : 'fases'}`} className="text-xs text-slate-500 hover:text-primario">
          {d.proyecto.codigo} · {d.fase?.orden}. {d.fase?.nombre}
        </Link>
      </div>

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Insignia tono={esConsulta ? 'primario' : 'neutro'} icono={esConsulta ? MessageSquare : FileText}>
              {esConsulta ? e('termino.consulta') : (d.tipo_entregable || e('termino.entregable'))}
            </Insignia>
            <EstadoEntregable item={d} />
            {!esConsulta && d.obligatorio && <Insignia tono="aviso" icono={Star}>Obligatorio</Insignia>}
            {!esConsulta && d.requiere_conformidad && <InsigniaConformidad estado={d.conformidad_estado} />}
            {d.ciclo > 1 && <Insignia>Ciclo {d.ciclo}</Insignia>}
            {!d.ciclo_abierto && <Insignia icono={Lock}>Solo lectura</Insignia>}
          </div>
          <h1 className="mt-1 text-base font-semibold text-slate-800 dark:text-slate-100">{d.titulo}</h1>
          <p className="text-xs text-slate-500">{d.proyecto.titulo}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {p.completar && (esConsulta
            ? <Boton variante="secundario" icono={CheckCircle2} onClick={() => setModal('cerrar')}>Cerrar consulta</Boton>
            : <Boton icono={Award} onClick={() => setModal('completar')}>{d.calificable ? 'Completar y calificar' : 'Completar'}</Boton>)}
          {p.reabrir && <Boton variante="secundario" icono={RotateCcw} onClick={() => setModal('reabrir')}>Reabrir</Boton>}
          {p.editar && !esConsulta && <Boton variante="secundario" icono={Pencil} onClick={() => setModal('editar')}>Editar</Boton>}
          {p.eliminar && <Boton variante="fantasma" icono={Trash2} onClick={() => setModal('eliminar')}>Eliminar</Boton>}
        </div>
      </div>

      {d.proyecto.estado !== 'en_ejecucion' && (
        <Aviso tono="aviso" icono={Lock} className="mb-4">El proyecto no está en ejecución: este hilo solo se puede consultar.</Aviso>
      )}
      {d.proyecto.estado === 'en_ejecucion' && !d.ciclo_abierto && (
        <Aviso icono={Lock} className="mb-4">
          {d.ciclo < (d.fase?.ciclo_actual ?? d.ciclo) ? 'Pertenece a un ciclo anterior de la fase (antes de que se reabriera).' : 'La fase ya fue aprobada.'} Se conserva como historial.
        </Aviso>
      )}
      {!esConsulta && d.estado === 'observado' && p.entregar && (
        <Aviso tono="aviso" className="mb-4">El {e('rol.jefe').toLowerCase()} dejó observaciones. Corrija y vuelva a entregar desde el cuadro de mensaje.</Aviso>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <div className="min-w-0 space-y-4">
          {!esConsulta && (
            <Tarjeta className="p-4">
              <h2 className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-200">Instrucciones</h2>
              {d.instrucciones ? <ContenidoHtml html={d.instrucciones} /> : <p className="text-xs text-slate-400">Sin instrucciones adicionales.</p>}
            </Tarjeta>
          )}

          <Tarjeta>
            <div className="border-b border-slate-100 px-4 py-3 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{esConsulta ? 'Conversación' : 'Hilo de revisión'}</h2>
            </div>
            <div className="space-y-3 p-4">
              {principales.length === 0 ? (
                <EstadoVacio icono={MessageSquare} titulo="Aún no hay mensajes"
                  descripcion={p.entregar ? 'Adjunte su trabajo y entréguelo para revisión.' : `Cuando el ${consultor} entregue, aparecerá aquí.`} />
              ) : principales.map((m) => (
                <div key={m.id} className="space-y-2">
                  <Mensaje m={m} e={e} onDescargar={descargar} onResponder={setRespondiendo} onCitar={citar} puedeResponder={p.responder} />
                  {respuestas(m).map((r) => (
                    <div key={r.id} className="flex gap-1.5 pl-3 sm:pl-6">
                      <CornerDownRight className="mt-3 size-3.5 shrink-0 text-slate-300" />
                      <div className="min-w-0 flex-1"><Mensaje m={r} e={e} onDescargar={descargar} onCitar={citar} puedeResponder={p.responder} respuesta /></div>
                    </div>
                  ))}
                </div>
              ))}
            </div>

            {p.responder && (
              <div id="editor-respuesta" className="space-y-2 border-t border-slate-100 p-4 dark:border-slate-800">
                {respondiendo && (
                  <div className="flex items-center gap-2 rounded-md bg-primario-suave px-2 py-1.5 text-xs text-slate-600 dark:text-slate-300">
                    <Reply className="size-3.5 text-primario" />
                    <span className="min-w-0 flex-1 truncate">Respondiendo a {respondiendo.autor}</span>
                    <button type="button" aria-label="Cancelar respuesta" onClick={() => setRespondiendo(null)} className="rounded p-0.5 hover:bg-white/60 dark:hover:bg-slate-800">
                      <X className="size-3.5" />
                    </button>
                  </div>
                )}
                <EditorTexto valor={contenido} onChange={(v) => { setContenido(v); setErrores((x) => ({ ...x, contenido: undefined })) }}
                  etiqueta="Mensaje" error={errores.contenido} placeholder={p.observar && !p.entregar ? 'Escriba su revisión u observación...' : 'Escriba un mensaje...'} />
                {errores.contenido && <p className="text-xs text-red-600 dark:text-red-400">{errores.contenido}</p>}
                <SelectorAdjuntos archivos={adjuntos} onChange={cambiarAdjuntos} error={errorAdjuntos(errores)} deshabilitado={enviando} />
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    {p.entregar && (
                      <Casilla id="msg-entregar" etiqueta="Entregar para revisión" checked={accion} onChange={setAccion}
                        descripcion={`El entregable pasará a "En revisión" y el ${e('rol.jefe').toLowerCase()} lo verá en su bandeja.`} />
                    )}
                    {p.observar && !p.entregar && (
                      <Casilla id="msg-observar" etiqueta="Enviar como observación" checked={accion} onChange={setAccion}
                        descripcion={`El entregable vuelve al ${consultor} como "Observado" para que lo corrija.`} />
                    )}
                  </div>
                  <Boton icono={Send} cargando={enviando} onClick={enviar}>
                    {accion && p.entregar ? 'Entregar' : accion && p.observar ? 'Enviar observación' : 'Enviar'}
                  </Boton>
                </div>
              </div>
            )}
          </Tarjeta>
        </div>

        <div className="space-y-4">
          <Tarjeta className="p-4">
            <dl className="space-y-2.5">
              {!esConsulta && <Dato titulo="Fecha límite">{d.fecha_limite ? <>{formatearFecha(d.fecha_limite)} <span className="ml-1"><Vencimiento item={d} /></span></> : null}</Dato>}
              {!esConsulta && <Dato titulo={`${e('rol.consultor', 'plural')} responsables`}>{d.asignados.join(', ')}</Dato>}
              <Dato titulo={esConsulta ? 'Abierta' : 'Creado'}>{formatearFechaHora(d.created_at)}{d.creado_por && <span className="block text-slate-400">{d.creado_por}</span>}</Dato>
              {d.completado_at && <Dato titulo={esConsulta ? 'Cerrada' : 'Completado'}>{formatearFechaHora(d.completado_at)}</Dato>}
              {!esConsulta && <Dato titulo={e('termino.calificacion')}>{d.calificable ? (d.rubrica?.nombre || 'Con rúbrica') : 'Sin nota'}</Dato>}
            </dl>
          </Tarjeta>

          {d.calificacion && (
            <Tarjeta className="p-4">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-700 dark:text-slate-200">{e('termino.calificacion')}</h2>
                <span className="text-base font-semibold text-slate-800 dark:text-slate-100">{Number(d.calificacion.nota).toFixed(2)}</span>
              </div>
              {d.calificacion.nivel && <Insignia tono="exito">{d.calificacion.nivel}</Insignia>}
              <ul className="mt-2 space-y-1">
                {d.calificacion.detalles.map((x) => (
                  <li key={x.criterio} className="flex justify-between gap-2 text-xs">
                    <span className="text-slate-500">{x.criterio} <span className="text-slate-400">({x.peso} %)</span></span>
                    <span className="font-medium text-slate-700 dark:text-slate-200">{x.nota}</span>
                  </li>
                ))}
              </ul>
              {d.calificacion.comentario && <p className="mt-2 border-t border-slate-100 pt-2 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">{d.calificacion.comentario}</p>}
              <p className="mt-2 text-xs text-slate-400">{d.calificacion.evaluador} · {formatearFechaHora(d.calificacion.fecha)}</p>
            </Tarjeta>
          )}

          <Tarjeta>
            <h2 className="border-b border-slate-100 px-4 py-3 text-xs font-semibold text-slate-700 dark:border-slate-800 dark:text-slate-200">Archivos y versiones</h2>
            {d.archivos.length === 0 ? <p className="px-4 py-3 text-xs text-slate-400">Sin archivos adjuntos.</p> : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {d.archivos.map((g) => (
                  <li key={g.nombre} className="px-4 py-2.5">
                    <p className="truncate text-xs font-medium text-slate-700 dark:text-slate-200" title={g.nombre}>{g.nombre}</p>
                    <ul className="mt-1 space-y-0.5">
                      {g.versiones.map((v, i) => (
                        <li key={v.id} className="flex items-center gap-2 text-xs">
                          <span className={`font-semibold ${i === 0 ? 'text-primario' : 'text-slate-400'}`}>v{v.version}</span>
                          <span className="min-w-0 flex-1 truncate text-slate-500">{v.subido_por} · {formatearFechaHora(v.subido_at)}</span>
                          <BotonIcono icono={Download} titulo={`Descargar v${v.version}`} onClick={() => descargar(v)} />
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            )}
          </Tarjeta>

          {d.estados.length > 0 && (
            <Tarjeta>
              <h2 className="flex items-center gap-1.5 border-b border-slate-100 px-4 py-3 text-xs font-semibold text-slate-700 dark:border-slate-800 dark:text-slate-200">
                <History className="size-3.5" /> Cambios de estado
              </h2>
              <ol className="space-y-2 px-4 py-3">
                {[...d.estados].reverse().map((x, i) => (
                  <li key={i} className="text-xs">
                    <p className="text-slate-700 dark:text-slate-200">{x.anterior} <span className="text-slate-400">a</span> <span className="font-medium">{x.nuevo}</span></p>
                    <p className="text-slate-400">{x.usuario} · {formatearFechaHora(x.fecha)}</p>
                    {x.comentario && <p className="mt-0.5 line-clamp-2 text-slate-500">{x.comentario}</p>}
                  </li>
                ))}
              </ol>
            </Tarjeta>
          )}
        </div>
      </div>

      <ModalEntregable abierto={modal === 'editar'} entregable={d} consultores={d.consultores} tipos={d.tipos_entregable}
        tieneRubrica={d.proyecto_tiene_rubrica} onCerrar={() => setModal(null)} onGuardado={alGuardar} />
      <ModalCalificar abierto={modal === 'completar'} titulo={d.calificable ? 'Completar y calificar' : 'Completar entregable'} descripcion={d.titulo}
        rubrica={d.calificable ? d.rubrica : null} url={`entregables/${id}/completar`} textoBoton={d.calificable ? 'Completar y calificar' : 'Completar'}
        onCerrar={() => setModal(null)} onGuardado={alGuardar} />
      <ModalMotivo abierto={modal === 'reabrir'} titulo={esConsulta ? 'Reabrir consulta' : 'Reabrir entregable'} descripcion={d.titulo}
        url={`entregables/${id}/reabrir`} aviso={!esConsulta && <Aviso tono="aviso">Volverá a "Observado" y se quitará su nota; la calificación anterior queda en el historial.</Aviso>}
        onCerrar={() => setModal(null)} onGuardado={alGuardar} />
      <ConfirmDialog abierto={modal === 'cerrar'} titulo="Cerrar consulta" textoConfirmar="Cerrar consulta"
        mensaje="Ya no se podrán agregar mensajes. Un jefe puede reabrirla si hace falta."
        cargando={cerrandoConsulta}
        onConfirmar={async () => {
          setCerrandoConsulta(true)
          try {
            const { data } = await api.post(`entregables/${id}/completar`, {})
            toast.success(data.message)
            alGuardar()
          } catch (error) {
            notificarError(error)
          } finally {
            setCerrandoConsulta(false)
          }
        }} onCancelar={() => setModal(null)} />
      <ConfirmDialog abierto={modal === 'eliminar'} titulo={`Enviar ${esConsulta ? 'consulta' : 'entregable'} a la Papelera`} tono="peligro" textoConfirmar="Enviar a la Papelera"
        cargando={eliminando} mensaje={`"${d.titulo}" dejará de verse. Un administrador puede restaurarlo desde la Papelera.`}
        onConfirmar={eliminar} onCancelar={() => setModal(null)} />
    </>
  )
}
