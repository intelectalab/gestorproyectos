import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import toast from 'react-hot-toast'
import {
  Archive,
  ArrowUpRight,
  Award,
  Database,
  Download,
  FileCheck2,
  FolderKanban,
  HardDrive,
  Loader2,
  Lock,
  RotateCcw,
  Sparkles,
  TrendingUp,
} from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import { Aviso, Cargando, EstadoVacio, Tarjeta } from '@/components/common/Estados'
import MenuAcciones from '@/components/common/MenuAcciones'
import Modal from '@/components/common/Modal'
import { useAuth } from '@/context/AuthContext'
import { descargarArchivo, leerErrorBlob } from '@/utils/archivos'
import { notificarError } from '@/utils/errores'

// Generar o restaurar una base grande tarda mas que el limite normal de 30 s.
const SIN_LIMITE = { timeout: 0 }

export default function PestanaRespaldos({ editable = true }) {
  const { usuario } = useAuth()
  const esSuperadmin = !!usuario?.es_superadmin
  const [estado, setEstado] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [respaldando, setRespaldando] = useState(false)
  const [copiando, setCopiando] = useState(false)
  const [limpiando, setLimpiando] = useState(false)
  const [restaurando, setRestaurando] = useState(false)
  const [exportando, setExportando] = useState(null)
  const [modalRestaurar, setModalRestaurar] = useState(false)
  const [archivoSeleccionado, setArchivoSeleccionado] = useState(null)
  const [respaldoAUsar, setRespaldoAUsar] = useState('')
  const inputArchivo = useRef(null)

  const cargar = useCallback(async () => {
    try {
      const { data } = await api.get('configuracion/mantenimiento/estado')
      setEstado(data)
    } catch (e) {
      notificarError(e, 'No se pudo cargar la información de respaldos.')
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  // El token va en la cabecera (axios), nunca en la URL: asi no queda en historiales ni registros.
  const descargarRespaldo = async (nombre) => {
    try {
      await descargarArchivo(`configuracion/mantenimiento/descargar/${encodeURIComponent(nombre)}`, nombre, SIN_LIMITE)
    } catch (e) {
      notificarError(await leerErrorBlob(e), 'No se pudo descargar el archivo de respaldo.')
    }
  }

  const generarRespaldo = async () => {
    setRespaldando(true)
    try {
      const { data } = await api.post('configuracion/mantenimiento/respaldo', null, SIN_LIMITE)
      toast.success(`${data.message} (${data.tamano})`)
      await cargar()
      if (data.nombre) {
        await descargarRespaldo(data.nombre)
      }
    } catch (e) {
      notificarError(e, 'No se pudo generar el respaldo de la base de datos.')
    } finally {
      setRespaldando(false)
    }
  }

  // Copia completa (base + archivos subidos) al equipo de quien la pide: es la copia fuera del servidor.
  const descargarCopiaCompleta = async () => {
    setCopiando(true)
    try {
      const fecha = new Date().toISOString().slice(0, 10)
      await descargarArchivo('configuracion/mantenimiento/copia-completa', `copia-completa-${fecha}.zip`, SIN_LIMITE)
      toast.success('Copia completa descargada en este equipo. Guárdela en un lugar seguro: contiene todos los datos del sistema.')
      await cargar()
    } catch (e) {
      notificarError(await leerErrorBlob(e), 'No se pudo descargar la copia completa.')
    } finally {
      setCopiando(false)
    }
  }

  const limpiarCache = async () => {
    setLimpiando(true)
    try {
      const { data } = await api.post('configuracion/mantenimiento/limpiar-cache')
      toast.success(data.message)
    } catch (e) {
      notificarError(e, 'No se pudo limpiar la caché del sistema.')
    } finally {
      setLimpiando(false)
    }
  }

  const exportarReporte = async (tipo, nombreArchivo) => {
    setExportando(tipo)
    try {
      await descargarArchivo(`reportes/${tipo}/excel`, `${nombreArchivo}.xlsx`)
      toast.success(`Reporte de ${nombreArchivo} exportado correctamente.`)
    } catch (e) {
      notificarError(e, `No se pudo exportar el reporte de ${nombreArchivo}.`)
    } finally {
      setExportando(null)
    }
  }

  const ejecutarRestauracion = async () => {
    if (!archivoSeleccionado && !respaldoAUsar) {
      toast.error('Debe seleccionar un archivo para restaurar.')
      return
    }

    setRestaurando(true)
    try {
      const form = new FormData()
      if (archivoSeleccionado) {
        form.append('archivo_sql', archivoSeleccionado)
      } else if (respaldoAUsar) {
        form.append('nombre_existente', respaldoAUsar)
      }

      const { data } = await api.post('configuracion/mantenimiento/restaurar', form, SIN_LIMITE)
      toast.success(data.message)
      setModalRestaurar(false)
      setArchivoSeleccionado(null)
      setRespaldoAUsar('')
      await cargar()
      setTimeout(() => window.location.reload(), 1500)
    } catch (e) {
      notificarError(e, 'Error al restaurar la base de datos.')
      await cargar()
    } finally {
      setRestaurando(false)
    }
  }

  const cerrarRestaurar = () => {
    setModalRestaurar(false)
    setArchivoSeleccionado(null)
    setRespaldoAUsar('')
  }

  if (cargando) return <Cargando texto="Cargando estado del mantenimiento..." />

  return (
    <div className="space-y-6">
      {/* TARJETA PRINCIPAL: RESPALDOS Y MANTENIMIENTO (IDENTICA AL REQUERIMIENTO) */}
      <div className="rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">
              Respaldos y Mantenimiento
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              {estado?.ultimo ? (
                <>
                  Último respaldo: <strong className="text-slate-700 dark:text-slate-200">{estado.ultimo.fecha}</strong> ({estado.ultimo.tamano})
                </>
              ) : (
                'No se ha generado ningún respaldo recientemente.'
              )}
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="flex items-center gap-1">
              <Database className="size-3.5 text-primario" />
              BD: <strong>{estado?.tamano_bd || '—'}</strong>
            </span>
            <span>·</span>
            <span>{estado?.tablas_total || 0} tablas</span>
          </div>
        </div>

        {/* BOTONES DE ACCION PRINCIPAL */}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          {/* Boton Respaldo ahora (verde como la referencia), solo superadministrador */}
          {esSuperadmin && (
          <button
            type="button"
            disabled={!editable || respaldando}
            onClick={generarRespaldo}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
          >
            <HardDrive className={`size-4 ${respaldando ? 'animate-spin' : ''}`} />
            {respaldando ? 'Generando respaldo...' : 'Respaldo ahora'}
          </button>
          )}

          {esSuperadmin && (
            <button
              type="button"
              disabled={copiando}
              onClick={descargarCopiaCompleta}
              title="Base de datos y archivos subidos en un ZIP que se descarga a este equipo"
              className="inline-flex items-center gap-2 rounded-xl bg-sky-700 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-sky-800 disabled:opacity-50"
            >
              {copiando ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
              {copiando ? 'Preparando la copia...' : 'Copia completa a este equipo'}
            </button>
          )}

          {/* Boton Restaurar (exclusivo para superadministrador) */}
          {esSuperadmin && (
            <button
              type="button"
              disabled={!editable}
              onClick={() => setModalRestaurar(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-amber-600 disabled:opacity-50"
            >
              <RotateCcw className="size-4" />
              Restaurar
            </button>
          )}

          {/* Boton Limpiar cache (rosa / magenta como la referencia) */}
          <button
            type="button"
            disabled={!editable || limpiando}
            onClick={limpiarCache}
            className="inline-flex items-center gap-2 rounded-xl bg-pink-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-pink-700 disabled:opacity-50"
          >
            <Sparkles className={`size-4 ${limpiando ? 'animate-spin' : ''}`} />
            {limpiando ? 'Limpiando caché...' : 'Limpiar caché'}
          </button>
        </div>

        {esSuperadmin && (
          <Aviso
            tono={!estado?.ultima_copia || estado.ultima_copia.dias >= (estado?.recordar_copia_dias ?? 7) ? 'aviso' : 'info'}
            icono={Download}
            className="mt-4"
          >
            {estado?.ultima_copia ? (
              <>
                Última copia completa descargada fuera del servidor: <strong>{estado.ultima_copia.fecha}</strong>
                {estado.ultima_copia.por ? ` por ${estado.ultima_copia.por}` : ''}
                {estado.ultima_copia.dias > 0 ? ` (hace ${estado.ultima_copia.dias} ${estado.ultima_copia.dias === 1 ? 'día' : 'días'})` : ' (hoy)'}.
                {estado.ultima_copia.dias >= (estado?.recordar_copia_dias ?? 7) && ' Conviene descargar una nueva.'}
              </>
            ) : (
              'Todavía no se ha descargado ninguna copia completa. Los respaldos diarios quedan en el mismo servidor: si el servidor falla, se pierden con él. Descargue una copia completa a este equipo con regularidad.'
            )}{' '}
            La copia trae la base de datos y los archivos subidos en un ZIP; en el servidor no queda nada.
          </Aviso>
        )}

        {!esSuperadmin && (
          <Aviso tono="info" icono={Lock} className="mt-4">
            El sistema genera un respaldo automático cada día. Generar, descargar o restaurar respaldos no está disponible para su perfil, porque contienen todos los datos del sistema, incluidas las cuentas.
          </Aviso>
        )}

        {/* ACCESOS DIRECTOS DE EXPORTACION */}
        <div className="mt-6 border-t border-slate-100 pt-4 dark:border-slate-800">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Exportar datos rápidos
            </p>
            <Link
              to="/reportes"
              className="inline-flex items-center gap-1 text-xs font-medium text-primario hover:underline"
            >
              Módulo de reportes
              <ArrowUpRight className="size-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {/* Proyectos */}
            <button
              type="button"
              disabled={exportando !== null}
              onClick={() => exportarReporte('general', 'Reporte_General_Proyectos')}
              className="group flex items-center gap-3 rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-left transition hover:border-blue-400 hover:bg-blue-100/70 hover:shadow-xs disabled:opacity-50 dark:border-blue-900/50 dark:bg-blue-950/20 dark:hover:bg-blue-950/40"
            >
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs transition-transform group-hover:scale-105">
                {exportando === 'general' ? (
                  <Loader2 className="size-4.5 animate-spin" />
                ) : (
                  <FolderKanban className="size-4.5" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-blue-950 dark:text-blue-200">
                  Proyectos
                </div>
                <div className="text-[11px] text-blue-700/80 dark:text-blue-300/80">
                  General · Excel
                </div>
              </div>
            </button>

            {/* Entregables */}
            <button
              type="button"
              disabled={exportando !== null}
              onClick={() => exportarReporte('entregables_vencidos', 'Reporte_Entregables')}
              className="group flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-left transition hover:border-emerald-400 hover:bg-emerald-100/70 hover:shadow-xs disabled:opacity-50 dark:border-emerald-900/50 dark:bg-emerald-950/20 dark:hover:bg-emerald-950/40"
            >
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-xs transition-transform group-hover:scale-105">
                {exportando === 'entregables_vencidos' ? (
                  <Loader2 className="size-4.5 animate-spin" />
                ) : (
                  <FileCheck2 className="size-4.5" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-emerald-950 dark:text-emerald-200">
                  Entregables
                </div>
                <div className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80">
                  Seguimiento · Excel
                </div>
              </div>
            </button>

            {/* Calificaciones */}
            <button
              type="button"
              disabled={exportando !== null}
              onClick={() => exportarReporte('calificaciones', 'Reporte_Calificaciones')}
              className="group flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-left transition hover:border-amber-400 hover:bg-amber-100/70 hover:shadow-xs disabled:opacity-50 dark:border-amber-900/50 dark:bg-amber-950/20 dark:hover:bg-amber-950/40"
            >
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-500 text-white shadow-xs transition-transform group-hover:scale-105">
                {exportando === 'calificaciones' ? (
                  <Loader2 className="size-4.5 animate-spin" />
                ) : (
                  <Award className="size-4.5" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-amber-950 dark:text-amber-200">
                  Calificaciones
                </div>
                <div className="text-[11px] text-amber-700/80 dark:text-amber-300/80">
                  Rúbricas · Excel
                </div>
              </div>
            </button>

            {/* Indicadores */}
            <button
              type="button"
              disabled={exportando !== null}
              onClick={() => exportarReporte('indicadores', 'Reporte_Indicadores')}
              className="group flex items-center gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 text-left transition hover:border-indigo-400 hover:bg-indigo-100/70 hover:shadow-xs disabled:opacity-50 dark:border-indigo-900/50 dark:bg-indigo-950/20 dark:hover:bg-indigo-950/40"
            >
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs transition-transform group-hover:scale-105">
                {exportando === 'indicadores' ? (
                  <Loader2 className="size-4.5 animate-spin" />
                ) : (
                  <TrendingUp className="size-4.5" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-indigo-950 dark:text-indigo-200">
                  Indicadores
                </div>
                <div className="text-[11px] text-indigo-700/80 dark:text-indigo-300/80">
                  Mediciones · Excel
                </div>
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* HISTORIAL DE RESPALDOS DISPONIBLES (solo superadministrador) */}
      {esSuperadmin && (
      <Tarjeta className="p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Archive className="size-4 text-primario" />
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Historial de respaldos disponibles ({estado?.lista?.length || 0})
            </h4>
          </div>
          <Boton variante="fantasma" tamano="sm" icono={RotateCcw} onClick={cargar}>
            Actualizar lista
          </Boton>
        </div>

        {estado?.lista?.length === 0 ? (
          <EstadoVacio
            icono={Archive}
            titulo="No hay respaldos almacenados"
            descripcion="Presione 'Respaldo ahora' para crear una copia de seguridad descargable de la base de datos."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-400 dark:border-slate-800 dark:bg-slate-800/50">
                <tr>
                  <th className="px-3 py-2">Archivo</th>
                  <th className="px-3 py-2">Fecha y hora</th>
                  <th className="px-3 py-2">Tamaño</th>
                  <th className="px-3 py-2 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {estado?.lista?.map((r) => (
                  <tr key={r.nombre} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                    <td className="px-3 py-2.5 font-mono text-[11px] font-medium text-slate-800 dark:text-slate-100">
                      {r.nombre}
                    </td>
                    <td className="px-3 py-2.5 text-slate-500">{r.fecha}</td>
                    <td className="px-3 py-2.5">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] dark:bg-slate-800">
                        {r.tamano}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <div className="flex items-center justify-end">
                        <MenuAcciones
                          titulo={`Acciones para ${r.nombre}`}
                          items={[
                            {
                              etiqueta: 'Descargar respaldo',
                              icono: Download,
                              colorIcono: 'text-sky-600 dark:text-sky-400',
                              onClick: () => descargarRespaldo(r.nombre),
                            },
                            ...(editable && esSuperadmin
                              ? [
                                  { separador: true },
                                  {
                                    etiqueta: 'Restaurar esta copia',
                                    icono: RotateCcw,
                                    colorIcono: 'text-amber-600 dark:text-amber-400',
                                    onClick: () => {
                                      setRespaldoAUsar(r.nombre)
                                      setArchivoSeleccionado(null)
                                      setModalRestaurar(true)
                                    },
                                  },
                                ]
                              : []),
                          ]}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Tarjeta>
      )}

      {/* MODAL DE RESTAURACION CON ADVERTENCIA DE SEGURIDAD */}
      <Modal
        abierto={modalRestaurar}
        onCerrar={cerrarRestaurar}
        bloquearCierre={restaurando}
        icono={RotateCcw}
        titulo="Restaurar base de datos"
        descripcion="La base de datos actual se reemplazará por la copia elegida."
        pie={
          <>
            <Boton variante="secundario" disabled={restaurando} onClick={cerrarRestaurar}>Cancelar</Boton>
            <Boton
              variante="peligro"
              icono={RotateCcw}
              cargando={restaurando}
              disabled={!archivoSeleccionado && !respaldoAUsar}
              onClick={ejecutarRestauracion}
            >
              {restaurando ? 'Restaurando base...' : 'Confirmar y restaurar'}
            </Boton>
          </>
        }
      >
        <div className="space-y-4">
          <Aviso tono="aviso">
            Antes de restaurar, el sistema guarda automáticamente un respaldo de seguridad de la base actual. Si la restauración falla, la base vuelve a ese estado.
            Solo se aceptan respaldos completos generados por este sistema (.sql o .sql.gz).
          </Aviso>

          {estado?.lista?.length > 0 && (
            <div>
              <label htmlFor="respaldo-existente" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Elegir un respaldo existente en el servidor:
              </label>
              <select
                id="respaldo-existente"
                value={respaldoAUsar}
                disabled={restaurando}
                onChange={(e) => {
                  setRespaldoAUsar(e.target.value)
                  setArchivoSeleccionado(null)
                  if (inputArchivo.current) inputArchivo.current.value = ''
                }}
                className="w-full rounded-lg border border-slate-200 bg-white p-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="">Seleccionar respaldo</option>
                {estado.lista.map((r) => (
                  <option key={r.nombre} value={r.nombre}>
                    {r.nombre} ({r.fecha} - {r.tamano})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="respaldo-archivo" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              O subir un archivo .sql o .sql.gz desde su computadora:
            </label>
            <input
              id="respaldo-archivo"
              ref={inputArchivo}
              type="file"
              accept=".sql,.gz"
              disabled={restaurando}
              onChange={(e) => {
                setArchivoSeleccionado(e.target.files?.[0] || null)
                setRespaldoAUsar('')
              }}
              className="w-full text-xs text-slate-500 file:mr-2 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-700 hover:file:bg-slate-200 dark:file:bg-slate-800 dark:file:text-slate-200"
            />
          </div>
        </div>
      </Modal>
    </div>
  )
}
