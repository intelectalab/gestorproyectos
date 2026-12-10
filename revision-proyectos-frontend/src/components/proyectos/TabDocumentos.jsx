import { useCallback, useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import {
  CheckCircle2,
  CircleDashed,
  Download,
  Eye,
  FileText,
  Fingerprint,
  History,
  Lock,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react'
import api from '@/api/axios'
import Boton, { BotonIcono } from '@/components/common/Boton'
import Campo, { claseControl } from '@/components/common/Campo'
import { Aviso, Cargando, EstadoVacio, Tarjeta } from '@/components/common/Estados'
import Insignia from '@/components/common/Insignia'
import Modal from '@/components/common/Modal'
import SelectBuscable from '@/components/common/SelectBuscable'
import { useSistema } from '@/context/SistemaContext'
import { descargarArchivo, leerErrorBlob, tamanoLegible } from '@/utils/archivos'
import { erroresDeCampos, notificarError } from '@/utils/errores'
import { formatearFechaHora } from '@/utils/fechas'

const ACEPTA = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.jpg,.jpeg,.png'
const NIVELES = [
  { valor: 'interno', nombre: 'Interno', ayuda: 'Lo ve el equipo del proyecto y los administradores.' },
  { valor: 'confidencial', nombre: 'Confidencial', ayuda: 'Solo los administradores y el :jefe.' },
  { valor: 'publico', nombre: 'Público', ayuda: 'Lo ve el equipo del proyecto y, si el módulo está activo, la contraparte.' },
]
const TONO_NIVEL = { publico: 'exito', interno: 'neutro', confidencial: 'peligro' }

/** Insignia del nivel de acceso de un documento. */
function Nivel({ nivel, nombre }) {
  return <Insignia tono={TONO_NIVEL[nivel] || 'neutro'} icono={nivel === 'confidencial' ? Lock : undefined}>{nombre}</Insignia>
}

/** Documentos del proyecto: obligatorios para "En ejecucion", generales, versiones, nivel de acceso y descargas. */
export default function TabDocumentos({ proyecto, tiposDocumento = [], onCambio }) {
  const { e } = useSistema()
  const [datos, setDatos] = useState(null)
  const [modal, setModal] = useState(null)
  const [versiones, setVersiones] = useState(null)
  const [descargas, setDescargas] = useState(null)
  const [procesando, setProcesando] = useState(null)
  const entradaVersion = useRef(null)
  const documentoVersion = useRef(null)
  const base = `proyectos/${proyecto.id}/documentos`

  const cargar = useCallback(async () => {
    try {
      const { data } = await api.get(base)
      setDatos(data)
    } catch (error) {
      notificarError(error)
      setDatos({ documentos: [], obligatorios: { exigidos: false, lista: [] }, permisos: {} })
    }
  }, [base])

  useEffect(() => {
    cargar()
  }, [cargar])

  const alGuardar = () => {
    setModal(null)
    cargar()
    onCambio?.()
  }

  const descargar = async (doc, version) => {
    try {
      await descargarArchivo(`${base}/${doc.id}/descargar${version ? `?version=${version}` : ''}`, doc.nombre)
    } catch (error) {
      notificarError(await leerErrorBlob(error), 'No se pudo descargar el documento.')
    }
  }

  const subirVersion = async (archivo) => {
    const doc = documentoVersion.current
    if (!archivo || !doc) return
    const formulario = new FormData()
    formulario.append('archivo', archivo)
    setProcesando(doc.id)
    try {
      const { data } = await api.post(`${base}/${doc.id}/version`, formulario)
      toast.success(data.message)
      cargar()
    } catch (error) {
      notificarError(error, 'No se pudo subir la nueva versión.')
    } finally {
      setProcesando(null)
      if (entradaVersion.current) entradaVersion.current.value = ''
    }
  }

  const verVersiones = async (doc) => {
    try {
      const { data } = await api.get(`${base}/${doc.id}/versiones`)
      setVersiones({ doc, lista: data })
    } catch (error) {
      notificarError(error)
    }
  }

  const verDescargas = async (doc) => {
    try {
      const { data } = await api.get(`${base}/${doc.id}/descargas`)
      setDescargas({ doc, lista: data })
    } catch (error) {
      notificarError(error)
    }
  }

  const confirmarEliminar = async () => {
    setProcesando('eliminar')
    try {
      const { data } = await api.delete(`${base}/${modal.doc.id}`)
      toast.success(data.message)
      setModal(null)
      alGuardar()
    } catch (error) {
      notificarError(error)
    } finally {
      setProcesando(null)
    }
  }

  if (!datos) return <Tarjeta><Cargando /></Tarjeta>
  const { documentos, obligatorios, permisos } = datos
  const gestiona = !!permisos.gestionar
  const porClave = Object.fromEntries(documentos.filter((d) => d.obligatorio_tipo).map((d) => [d.obligatorio_tipo, d]))
  const faltan = obligatorios.lista.filter((o) => !o.documento_id)
  const generales = documentos.filter((d) => !d.obligatorio_tipo)

  const acciones = (d) => (
    <div className="flex justify-end gap-0.5">
      <BotonIcono icono={Download} titulo="Descargar versión vigente" onClick={() => descargar(d)} />
      <BotonIcono icono={History} titulo="Ver versiones" onClick={() => verVersiones(d)} />
      {permisos.ver_descargas && <BotonIcono icono={Eye} titulo="Quién lo descargó" onClick={() => verDescargas(d)} />}
      {gestiona && (
        <>
          <BotonIcono icono={Upload} titulo="Subir nueva versión" disabled={procesando === d.id}
            onClick={() => { documentoVersion.current = d; entradaVersion.current?.click() }} />
          <BotonIcono icono={Pencil} titulo="Editar datos y nivel" onClick={() => setModal({ tipo: 'editar', doc: d })} />
          <BotonIcono icono={Trash2} titulo="Enviar a la Papelera" tono="peligro" onClick={() => setModal({ tipo: 'eliminar', doc: d })} />
        </>
      )}
    </div>
  )

  return (
    <div className="space-y-4">
      {obligatorios.lista.length > 0 && (
        <Tarjeta>
          <div className="flex flex-col gap-1 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
            <div>
              <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Documentos obligatorios</h2>
              <p className="text-xs text-slate-500">
                {obligatorios.exigidos ? 'Se necesitan para pasar el proyecto a "En ejecución".' : 'La exigencia está desactivada en Configuración; se recomienda subirlos igual.'}
              </p>
            </div>
            {obligatorios.exigidos && (faltan.length === 0
              ? <Insignia tono="exito" icono={ShieldCheck}>Completos</Insignia>
              : <Insignia tono="aviso">Faltan {faltan.length}</Insignia>)}
          </div>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {obligatorios.lista.map((o) => {
              const d = porClave[o.clave]
              return (
                <li key={o.clave} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-start gap-2">
                    {o.documento_id
                      ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-label="Subido" />
                      : <CircleDashed className="mt-0.5 size-4 shrink-0 text-amber-500" aria-label="Falta" />}
                    <div className="min-w-0 text-xs">
                      <p className="font-medium text-slate-800 dark:text-slate-100">{o.nombre}</p>
                      {d ? (
                        <p className="text-slate-500">v{d.vigente?.version} · {d.vigente?.nombre} · {d.vigente?.subido_por}, {formatearFechaHora(d.vigente?.subido_at)} <Nivel nivel={d.nivel} nombre={d.nivel_nombre} /></p>
                      ) : o.documento_id ? (
                        <p className="text-slate-500">Subido. Es confidencial: solo lo ven los administradores y el {e('cargo.jefe_principal').toLowerCase()}.</p>
                      ) : (
                        <p className="text-amber-700 dark:text-amber-300">Falta subirlo.</p>
                      )}
                    </div>
                  </div>
                  {d ? acciones(d) : !o.documento_id && gestiona && (
                    <Boton tamano="sm" variante="secundario" icono={Upload} onClick={() => setModal({ tipo: 'nuevo', obligatorio: o })}>Subir</Boton>
                  )}
                </li>
              )
            })}
          </ul>
        </Tarjeta>
      )}

      <Tarjeta>
        <div className="flex flex-col gap-2 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          <div>
            <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{e('termino.documento', 'plural')} generales</h2>
            <p className="text-xs text-slate-500">Convenio, términos de referencia, plan de trabajo y anexos. Las versiones anteriores se conservan y cada descarga queda registrada.</p>
          </div>
          {gestiona && <Boton tamano="sm" icono={Plus} onClick={() => setModal({ tipo: 'nuevo' })}>Subir documento</Boton>}
        </div>

        {generales.length === 0 ? (
          <EstadoVacio icono={FileText} titulo="Sin documentos" descripcion={gestiona ? 'Suba el convenio u otros documentos del proyecto.' : 'Aún no se han subido documentos.'} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-800/40">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Documento</th>
                  <th className="px-4 py-2.5 font-medium">Tipo</th>
                  <th className="px-4 py-2.5 font-medium">Nivel</th>
                  <th className="px-4 py-2.5 font-medium">Versión</th>
                  <th className="px-4 py-2.5 font-medium">Subido</th>
                  <th className="px-4 py-2.5 text-right font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {generales.map((d) => (
                  <tr key={d.id}>
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-slate-800 dark:text-slate-100">{d.nombre}</div>
                      <div className="text-slate-500">{d.vigente ? `${d.vigente.extension} · ${tamanoLegible(d.vigente.tamano)} · ${d.vigente.nombre}` : 'Sin archivo'}</div>
                      {d.descripcion && <div className="text-slate-400">{d.descripcion}</div>}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{d.tipo || '—'}</td>
                    <td className="px-4 py-2.5"><Nivel nivel={d.nivel} nombre={d.nivel_nombre} /></td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">v{d.vigente?.version ?? '—'} {d.versiones > 1 && <span className="text-slate-400">({d.versiones} versiones)</span>}</td>
                    <td className="px-4 py-2.5 text-slate-500">{d.vigente ? <>{d.vigente.subido_por}<div>{formatearFechaHora(d.vigente.subido_at)}</div></> : '—'}</td>
                    <td className="px-4 py-2.5">{acciones(d)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Tarjeta>

      <input ref={entradaVersion} type="file" accept={ACEPTA} className="hidden" aria-label="Archivo de la nueva versión" onChange={(ev) => subirVersion(ev.target.files?.[0])} />

      <ModalDocumento abierto={modal?.tipo === 'nuevo' || modal?.tipo === 'editar'} base={base} tipos={tiposDocumento}
        documento={modal?.tipo === 'editar' ? modal.doc : null} obligatorio={modal?.obligatorio} onCerrar={() => setModal(null)} onGuardado={alGuardar} />

      <Modal abierto={!!versiones} onCerrar={() => setVersiones(null)} icono={History} titulo="Versiones" descripcion={versiones?.doc.nombre}
        pie={<Boton variante="secundario" onClick={() => setVersiones(null)}>Cerrar</Boton>}>
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {(versiones?.lista || []).map((v) => (
            <li key={v.id} className="flex items-center gap-3 py-2 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200">v{v.version}</span>
              <span className="min-w-0 flex-1 text-slate-600 dark:text-slate-300">
                <span className="block truncate">{v.nombre} · {tamanoLegible(v.tamano)}</span>
                <span className="block text-slate-400">{v.subido_por} · {formatearFechaHora(v.subido_at)}{v.descargas !== null && v.descargas !== undefined && ` · ${v.descargas} descarga${v.descargas === 1 ? '' : 's'}`}</span>
                {v.sha256 && (
                  <span className="flex items-center gap-1 font-mono text-[11px] text-slate-400" title={`SHA-256: ${v.sha256}`}>
                    <Fingerprint className="size-3" />{v.sha256.slice(0, 16)}…
                  </span>
                )}
              </span>
              <BotonIcono icono={Download} titulo={`Descargar v${v.version}`} onClick={() => descargar(versiones.doc, v.version)} />
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-slate-400">La huella SHA-256 identifica el contenido exacto de cada versión: si el archivo cambiara, la huella sería otra.</p>
      </Modal>

      <Modal abierto={!!descargas} onCerrar={() => setDescargas(null)} icono={Eye} titulo="Registro de descargas" descripcion={descargas?.doc.nombre}
        pie={<Boton variante="secundario" onClick={() => setDescargas(null)}>Cerrar</Boton>}>
        {(descargas?.lista || []).length === 0 ? <EstadoVacio titulo="Nadie lo ha descargado todavía" /> : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {descargas.lista.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                <span className="text-slate-700 dark:text-slate-200"><span className="font-medium">{r.usuario}</span> · v{r.version}</span>
                <span className="text-slate-400">{formatearFechaHora(r.fecha)}{r.ip && ` · IP ${r.ip}`}</span>
              </li>
            ))}
          </ul>
        )}
      </Modal>

      <Modal
        abierto={modal?.tipo === 'eliminar'}
        onCerrar={() => setModal(null)}
        bloquearCierre={procesando === 'eliminar'}
        icono={Trash2}
        titulo="Enviar documento a la Papelera"
        tamano="sm"
        pie={
          <>
            <Boton
              variante="secundario"
              onClick={() => setModal(null)}
              disabled={procesando === 'eliminar'}
            >
              Cancelar
            </Boton>
            <Boton
              variante="peligro"
              onClick={confirmarEliminar}
              cargando={procesando === 'eliminar'}
              icono={Trash2}
            >
              Enviar a la Papelera
            </Boton>
          </>
        }
      >
        <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300">
          <p>
            ¿Desea enviar el documento <strong className="text-slate-900 dark:text-white">"{modal?.doc?.nombre}"</strong> y todas sus versiones a la Papelera?
          </p>
          <p className="text-slate-500">
            El documento dejará de verse en el proyecto. Un administrador podrá restaurarlo desde la Papelera.
          </p>
        </div>
      </Modal>
    </div>
  )
}

/** Subir un documento (general u obligatorio) o editar sus datos y nivel de acceso. */
function ModalDocumento({ abierto, base, tipos, documento, obligatorio, onCerrar, onGuardado }) {
  const { e } = useSistema()
  const editando = !!documento
  const [datos, setDatos] = useState({ nombre: '', tipo_documento_id: '', descripcion: '', nivel: 'interno' })
  const [archivo, setArchivo] = useState(null)
  const [errores, setErrores] = useState({})
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (!abierto) return
    setDatos(documento
      ? { nombre: documento.nombre, tipo_documento_id: documento.tipo_documento_id || '', descripcion: documento.descripcion || '', nivel: documento.nivel }
      : { nombre: obligatorio?.nombre || '', tipo_documento_id: '', descripcion: '', nivel: obligatorio ? 'confidencial' : 'interno' })
    setArchivo(null)
    setErrores({})
  }, [abierto, documento, obligatorio])

  const poner = (campo, valor) => {
    setDatos((d) => ({ ...d, [campo]: valor }))
    setErrores((x) => ({ ...x, [campo]: undefined }))
  }

  const guardar = async () => {
    setGuardando(true)
    try {
      let respuesta
      if (editando) {
        respuesta = await api.put(`${base}/${documento.id}`, { ...datos, tipo_documento_id: datos.tipo_documento_id || null, descripcion: datos.descripcion || null })
      } else {
        const formulario = new FormData()
        formulario.append('nombre', datos.nombre)
        formulario.append('nivel', datos.nivel)
        if (obligatorio) formulario.append('obligatorio_tipo', obligatorio.clave)
        if (datos.tipo_documento_id) formulario.append('tipo_documento_id', datos.tipo_documento_id)
        if (datos.descripcion) formulario.append('descripcion', datos.descripcion)
        if (archivo) formulario.append('archivo', archivo)
        respuesta = await api.post(base, formulario)
      }
      toast.success(respuesta.data.message)
      onGuardado()
    } catch (error) {
      setErrores(erroresDeCampos(error))
      notificarError(error, 'No se pudo guardar el documento.')
    } finally {
      setGuardando(false)
    }
  }

  const nivelElegido = NIVELES.find((n) => n.valor === datos.nivel)

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} bloquearCierre={guardando} icono={FileText}
      titulo={editando ? 'Editar documento' : obligatorio ? `Subir ${obligatorio.nombre.toLowerCase()}` : 'Subir documento'}
      pie={<><Boton variante="secundario" onClick={onCerrar} disabled={guardando}>Cancelar</Boton><Boton icono={editando ? undefined : Upload} cargando={guardando} onClick={guardar}>{editando ? 'Guardar' : 'Subir'}</Boton></>}>
      <div className="space-y-3">
        {obligatorio && <Aviso icono={ShieldCheck}>Es uno de los documentos que se necesitan para pasar el proyecto a "En ejecución".</Aviso>}
        <Campo etiqueta="Nombre del documento" requerido error={errores.nombre}>
          <input value={datos.nombre} onChange={(ev) => poner('nombre', ev.target.value)} maxLength={200}
            placeholder="Convenio específico de cooperación" className={claseControl(errores.nombre)} />
        </Campo>
        {!obligatorio && !documento?.obligatorio_tipo && (
          <Campo etiqueta="Tipo" error={errores.tipo_documento_id}>
            <SelectBuscable opciones={tipos.map((t) => ({ valor: t.id, etiqueta: t.nombre }))} valor={datos.tipo_documento_id}
              onChange={(v) => poner('tipo_documento_id', v)} permitirVacio />
          </Campo>
        )}
        <Campo etiqueta="Nivel de acceso" requerido error={errores.nivel} ayuda={nivelElegido?.ayuda.replace(':jefe', e('cargo.jefe_principal').toLowerCase())}>
          <select value={datos.nivel} onChange={(ev) => poner('nivel', ev.target.value)} className={claseControl(errores.nivel)}>
            {NIVELES.map((n) => <option key={n.valor} value={n.valor}>{n.nombre}</option>)}
          </select>
        </Campo>
        <Campo etiqueta="Descripción" error={errores.descripcion}>
          <input value={datos.descripcion} onChange={(ev) => poner('descripcion', ev.target.value)} maxLength={500} className={claseControl(errores.descripcion)} />
        </Campo>
        {!editando && (
          <Campo etiqueta="Archivo" requerido error={errores.archivo} ayuda="PDF, Word, Excel, PowerPoint, ZIP o imagen. Máximo 25 MB.">
            <input type="file" accept={ACEPTA} onChange={(ev) => setArchivo(ev.target.files?.[0] || null)}
              className="block w-full text-xs file:mr-3 file:rounded-md file:border-0 file:bg-primario-suave file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-primario" />
          </Campo>
        )}
      </div>
    </Modal>
  )
}
