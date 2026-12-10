import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import toast from 'react-hot-toast'
import {
  ArrowLeft,
  Bot,
  CheckCircle2,
  Clock,
  FileWarning,
  Globe,
  HelpCircle,
  Pencil,
  ShieldAlert,
  ShieldCheck,
  Star,
  ToggleLeft,
  Trash2,
  Users,
} from 'lucide-react'
import api from '@/api/axios'
import { useAsistente } from '@/components/asistente/AsistenteContext'
import Avatar from '@/components/common/Avatar'
import Boton from '@/components/common/Boton'
import { Aviso, Cargando, EstadoVacio, Tarjeta } from '@/components/common/Estados'
import Insignia from '@/components/common/Insignia'
import Modal from '@/components/common/Modal'
import { BarraAvance, EstadoProyecto, FranjaFases, TONO_FASE } from '@/components/proyectos/Comunes'
import { ModalAtenderConflicto, ModalDeclaracion, ModalEquipo, ModalEstado, ModalPublicacion } from '@/components/proyectos/ModalesProyecto'
import CambiosEquipo from '@/components/proyectos/CambiosEquipo'
import TabDocumentos from '@/components/proyectos/TabDocumentos'
import TabActas from '@/components/proyectos/TabActas'
import TabConstancia from '@/components/proyectos/TabConstancia'
import TabCronograma from '@/components/proyectos/TabCronograma'
import TabEntregables, { TabCalificaciones, TabConsultas } from '@/components/proyectos/TabEntregables'
import TabIndicadores from '@/components/proyectos/TabIndicadores'
import TabResultados from '@/components/proyectos/TabResultados'
import TabConformidades from '@/components/proyectos/TabConformidades'
import { Semaforo } from '@/components/entregables/Comunes'
import { useAuth } from '@/context/AuthContext'
import { useAyuda } from '@/context/AyudaContext'
import { useSistema } from '@/context/SistemaContext'
import { notificarError } from '@/utils/errores'
import { formatearFecha, formatearFechaHora } from '@/utils/fechas'

const PESTANAS = [
  ['resumen', 'Resumen'], ['fases', 'Fases y entregables'], ['cronograma', 'Cronograma'], ['consultas', 'Consultas', 'entregables'],
  ['calificaciones', 'Calificaciones', 'entregables'], ['actas', 'Actas', 'actas'], ['indicadores', 'Indicadores'], ['resultados', 'Resultados'], ['constancia', 'Constancia'],
  ['equipo', 'Equipo y contactos'], ['documentos', 'Documentos'], ['conformidades', 'Conformidades'], ['historial', 'Historial'],
]

/** Pestanas que ve la contraparte: lo que la entidad necesita, sin el trabajo interno del equipo. */
const PESTANAS_CONTRAPARTE = ['resumen', 'cronograma', 'resultados', 'documentos', 'conformidades']

function Dato({ titulo, children }) {
  return (
    <div className="grid gap-0.5 sm:grid-cols-[170px_1fr] sm:gap-3">
      <dt className="text-xs text-slate-500">{titulo}</dt>
      <dd className="whitespace-pre-line text-xs text-slate-800 dark:text-slate-100">{children || '—'}</dd>
    </div>
  )
}

/** Estado de la declaracion de conflicto de un jefe. */
function EstadoDeclaracion({ declaracion }) {
  if (!declaracion) return null
  const mapa = {
    pendiente: ['aviso', 'Declaración pendiente'],
    sin_conflicto: ['exito', 'Sin conflicto'],
    con_conflicto: ['peligro', 'Conflicto por atender'],
    atendido: ['neutro', 'Conflicto atendido'],
  }
  const [tono, texto] = mapa[declaracion.estado] || ['neutro', declaracion.estado]
  return <Insignia tono={tono}>{texto}</Insignia>
}

export default function ProyectoDetallePage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { e, modulo } = useSistema()
  const { puede } = useAuth()
  const { registrarSubarea, abrirAyuda } = useAyuda()
  const { abrirConProyecto } = useAsistente()
  const [parametros, setParametros] = useSearchParams()
  const [proyecto, setProyecto] = useState(null)
  const [opciones, setOpciones] = useState(null)
  // La constancia solo aplica a proyectos culminados (o archivados despues de culminar).
  const contraparte = !!proyecto?.es_contraparte
  const pestanas = PESTANAS.filter(([clave, , moduloPermiso]) => (!moduloPermiso || puede(moduloPermiso))
    && (clave !== 'constancia' || ['culminado', 'archivado'].includes(proyecto?.estado))
    && (clave !== 'conformidades' || modulo('contraparte'))
    && (!contraparte || PESTANAS_CONTRAPARTE.includes(clave)))
  const pestana = pestanas.some(([clave]) => clave === parametros.get('pestana')) ? parametros.get('pestana') : 'resumen'
  // La pestana va en la direccion (?pestana=fases) para volver a ella desde un entregable.
  const setPestana = (clave) => setParametros(clave === 'resumen' ? {} : { pestana: clave }, { replace: true })

  useEffect(() => {
    registrarSubarea(pestana)
  }, [pestana, registrarSubarea])

  const [historial, setHistorial] = useState(null)
  const [modal, setModal] = useState(null)
  const [atender, setAtender] = useState(null)
  const [eliminando, setEliminando] = useState(false)

  const cargar = useCallback(async () => {
    try {
      const { data } = await api.get(`proyectos/${id}`)
      setProyecto(data)
    } catch (error) {
      notificarError(error)
      if (error.response?.status === 404) navigate('/proyectos', { replace: true })
    }
  }, [id, navigate])

  useEffect(() => {
    cargar()
    api.get('proyectos/opciones').then(({ data }) => setOpciones(data)).catch(() => {})
  }, [cargar])

  useEffect(() => {
    if (pestana !== 'historial') return
    setHistorial(null)
    api.get(`proyectos/${id}/historial`).then(({ data }) => setHistorial(data)).catch((err) => { notificarError(err); setHistorial([]) })
  }, [pestana, id])

  const alGuardar = () => {
    setModal(null)
    setAtender(null)
    cargar()
  }

  const eliminar = async () => {
    setEliminando(true)
    try {
      const { data } = await api.delete(`proyectos/${id}`)
      toast.success(data.message)
      navigate('/proyectos')
    } catch (error) {
      notificarError(error)
      setEliminando(false)
    }
  }

  if (!proyecto) return <Cargando />
  const p = proyecto
  const permisos = p.permisos
  const faltanDocumentos = (p.documentos_obligatorios?.lista || []).filter((d) => !d.documento_id)

  return (
    <>
      <div className="mb-3">
        <button type="button" onClick={() => navigate('/proyectos')} className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-primario">
          <ArrowLeft className="size-3.5" /> {e('menu.proyectos')}
        </button>
      </div>

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-slate-500">{p.codigo}</span>
            <EstadoProyecto estado={p.estado} nombre={p.estado_nombre} />
            {p.publicado && <Insignia icono={Globe}>Público</Insignia>}
          </div>
          <h1 className="mt-1 text-base font-semibold text-slate-800 dark:text-slate-100">{p.titulo}</h1>
          <p className="text-xs text-slate-500">{p.entidad} · {p.tipo_entidad}{p.categoria && ` · ${p.categoria}`}</p>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <button
            type="button"
            onClick={() => abrirAyuda('proyectos', pestana)}
            title="Ver ayuda de esta pantalla"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 hover:text-primario dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <HelpCircle className="size-3.5 text-amber-500" />
            <span>Ayuda</span>
          </button>
          <button
            type="button"
            onClick={() => abrirConProyecto({ id: p.id, codigo: p.codigo, titulo: p.titulo })}
            title="Abrir el asistente con el contexto de este proyecto"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 hover:text-primario dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Bot className="size-3.5 text-primario" />
            <span>Preguntar al asistente</span>
          </button>
          {permisos.editar && <Boton variante="secundario" icono={Pencil} onClick={() => navigate(`/proyectos/${p.id}/editar`)}>Editar</Boton>}
          {permisos.publicar && <Boton variante="secundario" icono={Globe} onClick={() => setModal('publicacion')}>Visibilidad</Boton>}
          {permisos.cambiar_estado && <Boton variante="secundario" icono={ToggleLeft} onClick={() => setModal('estado')}>Estado</Boton>}
          {permisos.eliminar && <Boton variante="fantasma" icono={Trash2} onClick={() => setModal('eliminar')}>Eliminar</Boton>}
        </div>
      </div>

      {permisos.declarar_conflicto && !contraparte && (
        <Aviso tono="aviso" icono={ShieldCheck} titulo={`Debe declarar si tiene ${e('termino.conflicto').toLowerCase()}`} className="mb-4">
          <p>Fue asignado como {e('rol.jefe').toLowerCase()} de este proyecto. Antes de revisar entregables, indique si tiene alguna relación con la entidad o el equipo.</p>
          <button type="button" onClick={() => setModal('declarar')} className="mt-1 font-semibold underline underline-offset-2">Declarar ahora</button>
        </Aviso>
      )}
      {p.estado === 'borrador' && permisos.editar && p.documentos_obligatorios?.exigidos && faltanDocumentos.length > 0 && (
        <Aviso tono="aviso" icono={FileWarning} titulo="Faltan documentos para activar el proyecto" className="mb-4">
          <p>Para pasar a "En ejecución" suba: {faltanDocumentos.map((d) => d.nombre).join(', ')}.</p>
          <button type="button" onClick={() => setPestana('documentos')} className="mt-1 font-semibold underline underline-offset-2">Ir a Documentos</button>
        </Aviso>
      )}
      {permisos.atender_conflictos && p.conflicto_pendiente && (
        <Aviso tono="peligro" icono={ShieldAlert} className="mb-4">Un {e('rol.jefe').toLowerCase()} declaró un conflicto de interés. Revíselo en la pestaña "Equipo y contactos".</Aviso>
      )}

      <FranjaFases fases={p.fases} culminado={p.estado === 'culminado'} />

      <div className="my-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-slate-200 dark:border-slate-800" role="tablist">
        {pestanas.map(([clave, nombre]) => (
          <button key={clave} type="button" role="tab" aria-selected={pestana === clave} onClick={() => setPestana(clave)}
            className={`-mb-px inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-xs font-medium ${pestana === clave ? 'border-primario text-primario' : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-200'}`}>
            {clave === 'conformidades' ? e('termino.conformidad', 'plural') : nombre}
            {clave === 'conformidades' && p.conformidades?.pendientes > 0 && (
              <span className="rounded-full bg-amber-100 px-1.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">{p.conformidades.pendientes}</span>
            )}
          </button>
        ))}
      </div>

      {pestana === 'resumen' && (
        <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
          <Tarjeta className="p-4">
            <dl className="space-y-2.5">
              <Dato titulo={e('termino.tipo_proyecto')}>{p.tipo_proyecto}</Dato>
              <Dato titulo={e('campo.linea_investigacion')}>{p.linea_investigacion}</Dato>
              <Dato titulo={e('campo.resumen')}>{p.resumen}</Dato>
              <Dato titulo={e('campo.objetivo_general')}>{p.objetivo_general}</Dato>
              <Dato titulo={e('campo.objetivos_especificos')}>{p.objetivos_especificos}</Dato>
              <Dato titulo="Descripción">{p.descripcion}</Dato>
              <Dato titulo="Periodo">{p.fecha_inicio ? `${formatearFecha(p.fecha_inicio)} al ${formatearFecha(p.fecha_fin)}` : null}</Dato>
              <Dato titulo={e('termino.entidad')}>{p.entidad} {p.entidad_ruc && <span className="text-slate-400">· RUC {p.entidad_ruc}</span>}</Dato>
              <Dato titulo="Contacto principal">{p.contacto_principal ? `${p.contacto_principal.nombres}${p.contacto_principal.cargo ? ` · ${p.contacto_principal.cargo}` : ''}` : null}</Dato>
              <Dato titulo={e('campo.area')}>{p.area}</Dato>
              <Dato titulo={e('termino.rubrica')}>{p.rubrica}</Dato>
              {modulo('etica') && <Dato titulo="Involucra personas">{p.involucra_personas ? 'Sí: se aplican los entregables de ética' : 'No'}</Dato>}
              {modulo('trl') && (
                <Dato titulo="TRL (nivel de madurez tecnológica)">
                  {p.trl_inicial || p.trl_meta || p.trl_actual ? `Inicial ${p.trl_inicial ?? '—'} · Meta ${p.trl_meta ?? '—'} · Actual ${p.trl_actual ?? '—'}` : null}
                </Dato>
              )}
              <Dato titulo={e('cargo.jefe_principal')}>{p.jefe_principal}</Dato>
              <Dato titulo={e('rol.consultor', 'plural')}>{p.integrantes.filter((i) => i.tipo === 'consultor').map((i) => i.nombre).join(', ')}</Dato>
            </dl>
          </Tarjeta>
          <Tarjeta className="h-fit p-4">
            <p className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-200">Avance</p>
            <BarraAvance valor={p.avance} />
            <p className="mb-1 mt-3 text-xs text-slate-500">Planificado a hoy</p>
            <BarraAvance valor={p.avance_detalle?.planificado} />
            <div className="mt-3 flex items-center justify-between gap-2">
              <span className="text-xs text-slate-500">{e('termino.semaforo')}</span>
              <Semaforo valor={p.semaforo} />
            </div>
            <p className="mt-2 text-xs text-slate-400">Fase aprobada = 100 %; fase en curso = parte de sus {e('termino.entregable', 'plural').toLowerCase()} obligatorios completados (hasta 90 % mientras no se apruebe).</p>
          </Tarjeta>
        </div>
      )}

      {pestana === 'fases' && puede('entregables') && <TabEntregables proyectoId={p.id} onCambio={cargar} />}
      {pestana === 'consultas' && <TabConsultas proyectoId={p.id} />}
      {pestana === 'calificaciones' && <TabCalificaciones proyectoId={p.id} />}
      {pestana === 'cronograma' && <TabCronograma proyectoId={p.id} />}
      {pestana === 'actas' && <TabActas proyectoId={p.id} />}
      {pestana === 'indicadores' && <TabIndicadores proyectoId={p.id} />}
      {pestana === 'resultados' && <TabResultados proyectoId={p.id} />}
      {pestana === 'constancia' && <TabConstancia proyectoId={p.id} />}
      {pestana === 'conformidades' && <TabConformidades proyecto={p} onCambio={cargar} />}

      {pestana === 'fases' && !puede('entregables') && (
        <Tarjeta>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-800/40">
                <tr>
                  <th className="px-4 py-2.5 font-medium">{e('termino.fase')}</th>
                  <th className="px-4 py-2.5 text-right font-medium">Peso</th>
                  <th className="px-4 py-2.5 font-medium">Inicio</th>
                  <th className="px-4 py-2.5 font-medium">Fin</th>
                  <th className="px-4 py-2.5 font-medium">Inicio y fin reales</th>
                  <th className="px-4 py-2.5 font-medium">Estado</th>
                  <th className="px-4 py-2.5 font-medium">Ciclo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {p.fases.map((f) => (
                  <tr key={f.id}>
                    <td className="px-4 py-2.5 font-medium text-slate-700 dark:text-slate-200">{f.orden}. {f.nombre}</td>
                    <td className="px-4 py-2.5 text-right text-slate-500">{Number(f.peso)} %</td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{formatearFecha(f.fecha_inicio)}</td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{formatearFecha(f.fecha_fin)}</td>
                    <td className="px-4 py-2.5 text-slate-500">{f.fecha_inicio_real ? `${formatearFecha(f.fecha_inicio_real)} - ${f.fecha_fin_real ? formatearFecha(f.fecha_fin_real) : '...'}` : '—'}</td>
                    <td className="px-4 py-2.5"><Insignia tono={TONO_FASE[f.estado] || 'neutro'}>{f.estado_nombre}</Insignia></td>
                    <td className="px-4 py-2.5 text-slate-500">{f.ciclo}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Tarjeta>
      )}

      {pestana === 'equipo' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Tarjeta>
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Equipo del proyecto</h2>
              {permisos.editar && <Boton tamano="sm" variante="secundario" icono={Users} onClick={() => setModal('equipo')}>Editar equipo</Boton>}
            </div>
            {p.integrantes.length === 0 ? <EstadoVacio titulo="Sin equipo asignado" /> : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {p.integrantes.map((i) => (
                  <li key={i.id} className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Avatar usuarioId={i.user_id} fotoId={i.foto_id} nombre={i.nombre} />
                      <span className="text-xs font-medium text-slate-800 dark:text-slate-100">{i.nombre}</span>
                      <Insignia tono={i.tipo === 'jefe' ? 'primario' : 'neutro'} icono={i.cargo.endsWith('principal') ? Star : undefined}>{i.cargo_nombre}</Insignia>
                      <EstadoDeclaracion declaracion={i.declaracion} />
                    </div>
                    <p className="text-xs text-slate-500">{i.email ? `${i.email} · ` : ''}desde {formatearFecha(i.desde)}</p>
                    {(i.cti_vitae_url || i.orcid) && (
                      <p className="mt-0.5 flex flex-wrap gap-3 text-xs">
                        {i.cti_vitae_url && <a href={i.cti_vitae_url} target="_blank" rel="noreferrer" className="text-primario hover:underline">CTI Vitae</a>}
                        {i.orcid && <a href={`https://orcid.org/${i.orcid}`} target="_blank" rel="noreferrer" className="font-mono text-primario hover:underline">ORCID {i.orcid}</a>}
                      </p>
                    )}
                    {i.declaracion?.descripcion && (
                      <p className="mt-1 rounded-md bg-slate-50 px-2 py-1.5 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                        <ShieldAlert className="mr-1 inline size-3.5 text-red-500" />{i.declaracion.descripcion}
                      </p>
                    )}
                    {i.declaracion?.resolucion && (
                      <p className="mt-1 text-xs text-slate-500">
                        <CheckCircle2 className="mr-1 inline size-3.5 text-emerald-600" />{i.declaracion.resolucion} ({i.declaracion.atendido_por}, {formatearFechaHora(i.declaracion.atendido_at)})
                      </p>
                    )}
                    {permisos.atender_conflictos && i.declaracion?.estado === 'con_conflicto' && (
                      <Boton tamano="sm" variante="secundario" icono={ShieldAlert} className="mt-2" onClick={() => setAtender(i)}>Atender conflicto</Boton>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Tarjeta>
          <Tarjeta>
            <div className="border-b border-slate-100 px-4 py-3 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{e('termino.contacto', 'plural')} de la {e('termino.entidad').toLowerCase()}</h2>
            </div>
            {p.contactos_entidad.length === 0 ? <EstadoVacio titulo="Sin contactos registrados" /> : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {p.contactos_entidad.map((c) => (
                  <li key={c.id} className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-slate-800 dark:text-slate-100">{c.nombres}</span>
                      {c.id === p.contacto_principal_id && <Insignia tono="primario">Contacto del proyecto</Insignia>}
                    </div>
                    <p className="text-xs text-slate-500">{[c.cargo, c.email, c.celular || c.telefono].filter(Boolean).join(' · ') || '—'}</p>
                  </li>
                ))}
              </ul>
            )}
          </Tarjeta>
          <div className="lg:col-span-2">
            <CambiosEquipo proyecto={p} onCambio={cargar} />
          </div>
        </div>
      )}

      {pestana === 'documentos' && <TabDocumentos proyecto={p} tiposDocumento={opciones?.tipos_documento || []} onCambio={cargar} />}

      {pestana === 'historial' && (
        <Tarjeta>
          {!historial ? <Cargando /> : historial.length === 0 ? <EstadoVacio icono={Clock} titulo="Sin movimientos" /> : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {historial.map((h) => (
                <li key={h.id} className="flex flex-col gap-0.5 px-4 py-2.5 sm:flex-row sm:items-start sm:gap-3">
                  <span className="shrink-0 text-xs tabular-nums text-slate-400 sm:w-32">{formatearFechaHora(h.fecha)}</span>
                  <span className="text-xs text-slate-700 dark:text-slate-200"><span className="font-medium">{h.usuario}</span> · {h.descripcion}</span>
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>
      )}

      <ModalEquipo abierto={modal === 'equipo'} proyecto={p} opciones={opciones} onCerrar={() => setModal(null)} onGuardado={alGuardar} />
      <ModalDeclaracion abierto={modal === 'declarar'} proyecto={p} onCerrar={() => setModal(null)} onGuardado={alGuardar} />
      <ModalEstado abierto={modal === 'estado'} proyecto={p} onCerrar={() => setModal(null)} onGuardado={alGuardar} />
      <ModalPublicacion abierto={modal === 'publicacion'} proyecto={p} campos={opciones?.campos_publicos || []} onCerrar={() => setModal(null)} onGuardado={alGuardar} />
      <ModalAtenderConflicto abierto={!!atender} proyecto={p} integrante={atender} onCerrar={() => setAtender(null)} onGuardado={alGuardar} />
      <Modal
        abierto={modal === 'eliminar'}
        onCerrar={() => setModal(null)}
        bloquearCierre={eliminando}
        icono={Trash2}
        titulo="Enviar proyecto a la Papelera"
        tamano="sm"
        pie={
          <>
            <Boton
              variante="secundario"
              onClick={() => setModal(null)}
              disabled={eliminando}
            >
              Cancelar
            </Boton>
            <Boton
              variante="peligro"
              onClick={eliminar}
              cargando={eliminando}
              icono={Trash2}
            >
              Enviar a la Papelera
            </Boton>
          </>
        }
      >
        <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300">
          <p>
            ¿Desea enviar el proyecto <strong className="text-slate-900 dark:text-white">{p.codigo}</strong> a la Papelera?
          </p>
          <p className="text-slate-500">
            {p.codigo} dejará de verse en el listado de proyectos activos. Un administrador podrá restaurarlo desde la Papelera.
          </p>
        </div>
      </Modal>
    </>
  )
}
