import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { BadgeCheck, ChevronDown, ExternalLink, Flag, Handshake, MessageSquareWarning, Paperclip, Send, Trophy } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import Campo, { claseControl } from '@/components/common/Campo'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { Aviso, Cargando, EstadoVacio, Tarjeta } from '@/components/common/Estados'
import Insignia from '@/components/common/Insignia'
import Modal from '@/components/common/Modal'
import { InsigniaConformidad } from '@/components/proyectos/Comunes'
import { useSistema } from '@/context/SistemaContext'
import { descargarArchivo, leerErrorBlob, tamanoLegible } from '@/utils/archivos'
import { erroresDeCampos, notificarError } from '@/utils/errores'
import { formatearFechaHora } from '@/utils/fechas'

/**
 * Conformidades de la contraparte (modulo opcional): entregables y resultados marcados y el
 * cierre del proyecto. El administrador o un jefe la pide; la contraparte la otorga u observa.
 * La contraparte solo ve los archivos entregados, nunca el hilo interno.
 */
export default function TabConformidades({ proyecto, onCambio }) {
  const { e } = useSistema()
  const [datos, setDatos] = useState(null)
  const [accion, setAccion] = useState(null)
  const [texto, setTexto] = useState('')
  const [errores, setErrores] = useState({})
  const [enviando, setEnviando] = useState(false)
  const contraparte = e('rol.contraparte').toLowerCase()

  const cargar = useCallback(async () => {
    try {
      const { data } = await api.get(`proyectos/${proyecto.id}/conformidades`)
      setDatos(data)
    } catch (error) {
      notificarError(error)
      setDatos(false)
    }
  }, [proyecto.id])

  useEffect(() => {
    cargar()
  }, [cargar])

  const abrir = (tipo, item) => {
    setAccion({ tipo, item })
    setTexto('')
    setErrores({})
  }

  const ejecutar = async () => {
    const { tipo, item } = accion
    setEnviando(true)
    try {
      const { data } = tipo === 'solicitar'
        ? await api.post(`proyectos/${proyecto.id}/conformidades`, { tipo: item.tipo, id: item.id ?? null, mensaje: texto || null })
        : tipo === 'culminar'
          ? await api.post(`proyectos/${proyecto.id}/culminar`)
          : await api.post(`conformidades/${item.historial[0].id}/responder`, { estado: tipo === 'otorgar' ? 'otorgada' : 'observada', comentario: texto || null })
      toast.success(data.message)
      setAccion(null)
      cargar()
      onCambio?.()
    } catch (error) {
      setErrores(erroresDeCampos(error))
      notificarError(error)
    } finally {
      setEnviando(false)
    }
  }

  const descargar = async (item, archivo) => {
    const url = item.tipo === 'resultado'
      ? `resultados/${item.id}/evidencias/${archivo.id}`
      : `entregables/${item.id}/conformidad/archivos/${archivo.id}`
    try {
      await descargarArchivo(url, archivo.nombre)
    } catch (error) {
      notificarError(await leerErrorBlob(error), 'No se pudo descargar el archivo.')
    }
  }

  if (datos === null) return <Tarjeta><Cargando /></Tarjeta>
  if (datos === false) return <EstadoVacio titulo={`No se pudieron cargar las ${e('termino.conformidad', 'plural').toLowerCase()}`} />
  const { permisos, cierre } = datos

  // Entregables agrupados por fase (detalle).
  const grupos = datos.entregables.reduce((acc, item) => {
    const clave = item.detalle || 'Sin fase'
    ;(acc[clave] ||= []).push(item)
    return acc
  }, {})

  const tarjeta = (item) => (
    <ItemConformidad key={`${item.tipo}-${item.id}`} item={item} permisos={permisos} onAccion={abrir} onDescargar={descargar} />
  )

  return (
    <div className="space-y-4">
      {!datos.tiene_contraparte && (
        <Aviso tono="aviso" icono={Handshake}>
          La {e('termino.entidad').toLowerCase()} no tiene {contraparte} con acceso: dé acceso a un contacto desde {e('menu.entidades')}.
        </Aviso>
      )}

      <Tarjeta>
        <Encabezado titulo={e('termino.entregable', 'plural')} descripcion={`Solo los marcados con "Requiere conformidad". La ${contraparte} ve los archivos entregados, no el hilo de revisión.`} />
        {datos.entregables.length === 0 ? (
          <EstadoVacio titulo="Ningún entregable pide conformidad" descripcion='Márquelo al crearlo o en la plantilla de fases ("Requiere conformidad").' />
        ) : (
          Object.entries(grupos).map(([fase, items]) => (
            <div key={fase} className="border-b border-slate-100 last:border-b-0 dark:border-slate-800">
              <p className="bg-slate-50/80 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:bg-slate-800/40">{fase}</p>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">{items.map(tarjeta)}</ul>
            </div>
          ))
        )}
      </Tarjeta>

      <Tarjeta>
        <Encabezado titulo={e('termino.resultado', 'plural')} descripcion="Productos del proyecto marcados para conformidad, con sus evidencias." />
        {datos.resultados.length === 0 ? (
          <EstadoVacio icono={Trophy} titulo="Ningún resultado pide conformidad" />
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">{datos.resultados.map(tarjeta)}</ul>
        )}
      </Tarjeta>

      <Tarjeta>
        <Encabezado titulo="Cierre del proyecto" descripcion={`Con ${contraparte}, el proyecto culmina cuando ella otorga la conformidad de cierre.`} />
        <div className="space-y-3 px-4 py-3 text-xs">
          {cierre.espera ? (
            <>
              {cierre.estado === 'pendiente' && <Aviso tono="aviso" icono={Flag}>Todas las fases están aprobadas. Esperando la conformidad de cierre de la {contraparte}.</Aviso>}
              {cierre.estado === 'observada' && (
                <Aviso tono="peligro" icono={MessageSquareWarning} titulo="La conformidad de cierre fue observada">
                  {cierre.historial[0]?.comentario && <p className="whitespace-pre-line">{cierre.historial[0].comentario}</p>}
                  <p className="mt-1">El {e('rol.jefe').toLowerCase()} puede reabrir una fase para corregir o volver a pedir la conformidad.</p>
                </Aviso>
              )}
              {!cierre.estado && <p className="text-slate-600 dark:text-slate-300">Todas las fases están aprobadas y el proyecto sigue en ejecución.</p>}
              <div className="flex flex-wrap gap-2">
                {permisos.solicitar && cierre.estado !== 'pendiente' && (
                  <Boton tamano="sm" icono={Send} onClick={() => abrir('solicitar', { tipo: 'cierre', titulo: 'el cierre del proyecto' })}>Pedir conformidad de cierre</Boton>
                )}
                {permisos.responder && cierre.estado === 'pendiente' && (
                  <>
                    <Boton tamano="sm" icono={BadgeCheck} onClick={() => abrir('otorgar', { tipo: 'cierre', titulo: 'el cierre del proyecto', historial: cierre.historial })}>Otorgar</Boton>
                    <Boton tamano="sm" variante="secundario" icono={MessageSquareWarning} onClick={() => abrir('observar', { tipo: 'cierre', titulo: 'el cierre del proyecto', historial: cierre.historial })}>Observar</Boton>
                  </>
                )}
                {permisos.culminar && <Boton tamano="sm" variante="secundario" icono={Flag} onClick={() => abrir('culminar', { titulo: proyecto.codigo })}>Culminar proyecto</Boton>}
              </div>
            </>
          ) : proyecto.estado === 'culminado' && cierre.estado === 'otorgada' ? (
            <p className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300"><BadgeCheck className="size-4" />Cierre otorgado por la {contraparte}: el proyecto culminó.</p>
          ) : proyecto.estado === 'culminado' ? (
            <p className="text-slate-600 dark:text-slate-300">El proyecto culminó.</p>
          ) : (
            <p className="text-slate-500">El cierre se pide cuando todas las fases estén aprobadas.</p>
          )}
          <Historial historial={cierre.historial} />
        </div>
      </Tarjeta>

      <Modal
        abierto={['solicitar', 'observar'].includes(accion?.tipo)}
        onCerrar={() => setAccion(null)}
        bloquearCierre={enviando}
        icono={accion?.tipo === 'observar' ? MessageSquareWarning : Send}
        titulo={accion?.tipo === 'observar' ? 'Observar' : 'Pedir conformidad'}
        descripcion={accion?.item?.titulo}
        tamano="sm"
        pie={
          <>
            <Boton variante="secundario" onClick={() => setAccion(null)} disabled={enviando}>Cancelar</Boton>
            <Boton icono={accion?.tipo === 'observar' ? MessageSquareWarning : Send} cargando={enviando} onClick={ejecutar}>
              {accion?.tipo === 'observar' ? 'Enviar observación' : 'Pedir conformidad'}
            </Boton>
          </>
        }
      >
        {accion?.tipo === 'observar' ? (
          <Campo etiqueta="¿Qué observa?" requerido error={errores.comentario} ayuda="El equipo necesita saber qué corregir.">
            <textarea value={texto} onChange={(ev) => setTexto(ev.target.value)} rows={4} maxLength={2000} className={`${claseControl(errores.comentario)} h-auto py-2`} />
          </Campo>
        ) : (
          <Campo etiqueta="Mensaje para la contraparte" error={errores.mensaje} ayuda={`Opcional. La ${contraparte} recibirá un aviso.`}>
            <textarea value={texto} onChange={(ev) => setTexto(ev.target.value)} rows={3} maxLength={1000} className={`${claseControl(errores.mensaje)} h-auto py-2`} />
          </Campo>
        )}
      </Modal>
      <ConfirmDialog
        abierto={accion?.tipo === 'otorgar'}
        titulo="Otorgar conformidad"
        mensaje={accion?.item?.tipo === 'cierre'
          ? 'Confirma que da su conformidad al cierre: el proyecto culminará.'
          : `Confirma que da su conformidad a "${accion?.item?.titulo}".`}
        textoConfirmar="Otorgar"
        cargando={enviando}
        onConfirmar={ejecutar}
        onCancelar={() => setAccion(null)}
      />
      <ConfirmDialog
        abierto={accion?.tipo === 'culminar'}
        titulo="Culminar proyecto"
        mensaje={`La ${e('termino.entidad').toLowerCase()} no tiene ${contraparte} con acceso. El proyecto ${proyecto.codigo} pasará a "Culminado".`}
        textoConfirmar="Culminar"
        cargando={enviando}
        onConfirmar={ejecutar}
        onCancelar={() => setAccion(null)}
      />
    </div>
  )
}

function Encabezado({ titulo, descripcion }) {
  return (
    <div className="border-b border-slate-100 px-4 py-3 dark:border-slate-800">
      <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{titulo}</h2>
      <p className="text-xs text-slate-500">{descripcion}</p>
    </div>
  )
}

function ItemConformidad({ item, permisos, onAccion, onDescargar }) {
  const pendiente = item.conformidad_estado === 'pendiente'
  const puedePedir = permisos.solicitar && item.listo && !['pendiente', 'otorgada'].includes(item.conformidad_estado)

  return (
    <li className="flex flex-col gap-2 px-4 py-3 text-xs sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-slate-800 dark:text-slate-100">{item.titulo}</span>
          <InsigniaConformidad estado={item.conformidad_estado} />
          {/* Estado del trabajo (no de la conformidad): se aclara para no confundirlos. */}
          {item.tipo === 'entregable' && <Insignia tono={item.listo ? 'exito' : 'neutro'}>Trabajo: {item.estado_item_nombre.toLowerCase()}</Insignia>}
        </div>
        {item.tipo === 'resultado' && item.detalle && <p className="text-slate-500">{item.detalle}</p>}
        {item.tipo_entregable && <p className="text-slate-500">{item.tipo_entregable}</p>}
        {item.descripcion && <p className="mt-0.5 text-slate-600 dark:text-slate-300">{item.descripcion}</p>}
        {item.enlace && (
          <a href={item.enlace} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 text-primario hover:underline">Enlace <ExternalLink className="size-3" /></a>
        )}
        {!item.listo && <p className="mt-0.5 text-slate-500">Se podrá pedir conformidad cuando esté completado.</p>}
        {item.archivos.length > 0 && (
          <ul className="mt-1 space-y-0.5">
            {item.archivos.map((a) => (
              <li key={a.id} className="flex min-w-0 items-center gap-1 text-slate-600 dark:text-slate-300">
                <Paperclip className="size-3 shrink-0 text-slate-400" />
                <button type="button" onClick={() => onDescargar(item, a)} className="truncate hover:text-primario hover:underline">{a.nombre}</button>
                <span className="shrink-0 text-slate-400">({a.version > 1 ? `v${a.version}, ` : ''}{tamanoLegible(a.tamano)})</span>
              </li>
            ))}
          </ul>
        )}
        <Historial historial={item.historial} />
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        {puedePedir && <Boton tamano="sm" variante="secundario" icono={Send} onClick={() => onAccion('solicitar', item)}>Pedir conformidad</Boton>}
        {permisos.responder && pendiente && (
          <>
            <Boton tamano="sm" icono={BadgeCheck} onClick={() => onAccion('otorgar', item)}>Otorgar</Boton>
            <Boton tamano="sm" variante="secundario" icono={MessageSquareWarning} onClick={() => onAccion('observar', item)}>Observar</Boton>
          </>
        )}
      </div>
    </li>
  )
}

function Historial({ historial = [] }) {
  const [abierto, setAbierto] = useState(false)
  if (historial.length === 0) return null

  return (
    <div className="mt-1.5">
      <button type="button" onClick={() => setAbierto((v) => !v)} aria-expanded={abierto}
        className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-primario">
        <ChevronDown className={`size-3.5 transition-transform ${abierto ? 'rotate-180' : ''}`} />
        Historial ({historial.length})
      </button>
      {abierto && (
        <ol className="mt-1 space-y-1.5 border-l-2 border-slate-100 pl-3 dark:border-slate-800">
          {historial.map((h) => (
            <li key={h.id} className="text-[11px] text-slate-600 dark:text-slate-300">
              <div className="flex flex-wrap items-center gap-1.5">
                <InsigniaConformidad estado={h.estado} />
                <span className="text-slate-500">Pedida por {h.solicitada_por} · {formatearFechaHora(h.solicitada_at)}</span>
              </div>
              {h.mensaje && <p className="mt-0.5 whitespace-pre-line">{h.mensaje}</p>}
              {h.respondida_at && (
                <p className="mt-0.5 text-slate-500">
                  Respondida por {h.respondida_por} · {formatearFechaHora(h.respondida_at)}
                  {h.comentario && <span className="block whitespace-pre-line text-slate-600 dark:text-slate-300">{h.comentario}</span>}
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
