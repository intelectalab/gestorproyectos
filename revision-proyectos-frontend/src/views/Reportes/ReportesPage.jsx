import { useEffect, useMemo, useState } from 'react'
import { Columns3, FileBarChart, FileDown, FileSpreadsheet, Play } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import Campo, { Casilla, claseControl } from '@/components/common/Campo'
import { Aviso, Cargando, ErrorCarga, EstadoVacio, Tarjeta } from '@/components/common/Estados'
import Modal from '@/components/common/Modal'
import PageHeader from '@/components/common/PageHeader'
import SelectBuscable from '@/components/common/SelectBuscable'
import { useSistema } from '@/context/SistemaContext'
import { descargarArchivo, leerErrorBlob } from '@/utils/archivos'
import { erroresDeCampos, mensajeError, notificarError } from '@/utils/errores'
import { formatearFecha } from '@/utils/fechas'

const FILTROS_VACIOS = { desde: '', hasta: '', q: '', estado: '', categoria_id: '', jefe_id: '', consultor_id: '' }

/** Valor de una celda segun el tipo de columna. */
function celda(valor, tipo) {
  if (valor === null || valor === undefined || valor === '') return '—'
  if (tipo === 'fecha') return formatearFecha(valor)
  if (tipo === 'porcentaje') return `${Number(valor).toLocaleString('es-PE', { maximumFractionDigits: 1 })} %`
  if (tipo === 'numero' && typeof valor === 'number') return valor.toLocaleString('es-PE', { maximumFractionDigits: 2 })
  return valor
}

/** Reportes predefinidos: filtros, vista previa y exportacion a Excel o PDF. */
export default function ReportesPage() {
  const { e } = useSistema()
  const [opciones, setOpciones] = useState(null)
  const [tipo, setTipo] = useState('general')
  const [filtros, setFiltros] = useState(FILTROS_VACIOS)
  const [reporte, setReporte] = useState(null)
  const [columnas, setColumnas] = useState(null)
  const [elegirColumnas, setElegirColumnas] = useState(false)
  const [errores, setErrores] = useState({})
  const [cargando, setCargando] = useState(false)
  const [exportando, setExportando] = useState(null)

  const [errorCarga, setErrorCarga] = useState(null)
  const [intento, setIntento] = useState(0)
  useEffect(() => {
    setErrorCarga(null)
    api.get('reportes/opciones').then(({ data }) => setOpciones(data))
      .catch((error) => setErrorCarga(mensajeError(error, 'No se pudieron cargar los reportes.')))
  }, [intento])

  const filtrosActuales = () => Object.fromEntries(Object.entries(filtros).filter(([, v]) => v !== '' && v !== null))

  const generar = async () => {
    setCargando(true)
    setErrores({})
    try {
      const usados = filtrosActuales()
      const { data } = await api.get(`reportes/${tipo}`, { params: usados })
      setReporte({ ...data, todasColumnas: data.columnas, tipo, filtros: usados })
      setColumnas(data.columnas.map((c) => c[0]))
    } catch (error) {
      setErrores(erroresDeCampos(error))
      notificarError(error, 'No se pudo generar el reporte.')
    } finally {
      setCargando(false)
    }
  }

  // Al cambiar el tipo de reporte se limpia el resultado anterior.
  const cambiarTipo = (t) => {
    setTipo(t)
    setReporte(null)
    setColumnas(null)
  }

  const exportar = async (formato) => {
    setExportando(formato)
    try {
      // Mismos filtros que la tabla en pantalla, aunque el formulario haya cambiado despues.
      const params = new URLSearchParams()
      Object.entries(reporte.filtros).forEach(([k, v]) => params.append(k, v))
      if (columnas && columnas.length < reporte.todasColumnas.length) columnas.forEach((c) => params.append('columnas[]', c))
      await descargarArchivo(`reportes/${tipo}/${formato}?${params.toString()}`, `${reporte.titulo}.${formato === 'excel' ? 'xlsx' : 'pdf'}`)
    } catch (error) {
      notificarError(await leerErrorBlob(error), 'No se pudo exportar el reporte.')
    } finally {
      setExportando(null)
    }
  }

  const visibles = useMemo(() => (reporte ? reporte.todasColumnas.filter((c) => columnas?.includes(c[0])) : []), [reporte, columnas])
  const poner = (campo, valor) => setFiltros((f) => ({ ...f, [campo]: valor }))

  if (errorCarga && !opciones) return <ErrorCarga mensaje={errorCarga} onReintentar={() => setIntento((n) => n + 1)} />
  if (!opciones) return <Cargando />

  return (
    <>
      <PageHeader icono={FileBarChart} titulo={e('menu.reportes')} descripcion={opciones.alcance} />
      <Tarjeta className="mb-4">
        <div className="flex flex-col gap-2 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Filtros</h2>
          <select value={tipo} onChange={(ev) => cambiarTipo(ev.target.value)} aria-label="Reporte" className={`${claseControl()} sm:w-72`}>
            {opciones.tipos.map((t) => <option key={t.valor} value={t.valor}>{t.nombre}</option>)}
          </select>
        </div>
        <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <Campo etiqueta="Desde" error={errores.desde}>
            <input type="date" value={filtros.desde} onChange={(ev) => poner('desde', ev.target.value)} className={claseControl(errores.desde)} />
          </Campo>
          <Campo etiqueta="Hasta" error={errores.hasta}>
            <input type="date" value={filtros.hasta} onChange={(ev) => poner('hasta', ev.target.value)} className={claseControl(errores.hasta)} />
          </Campo>
          <Campo etiqueta="Código, título o entidad">
            <input value={filtros.q} onChange={(ev) => poner('q', ev.target.value)} maxLength={100} className={claseControl()} />
          </Campo>
          <Campo etiqueta="Estado">
            <select value={filtros.estado} onChange={(ev) => poner('estado', ev.target.value)} className={claseControl()}>
              <option value="">Todos</option>
              <option value="en_ejecucion">En ejecución</option>
              <option value="suspendido">Suspendido</option>
              <option value="culminado">Culminado</option>
              <option value="borrador">Borrador</option>
              <option value="archivado">Archivado</option>
            </select>
          </Campo>
          <Campo etiqueta={e('campo.categoria')}>
            <SelectBuscable opciones={opciones.categorias.map((c) => ({ valor: c.id, etiqueta: c.nombre }))} valor={filtros.categoria_id}
              onChange={(v) => poner('categoria_id', v)} placeholder="Todas" permitirVacio />
          </Campo>
          {opciones.jefes.length > 0 && (
            <Campo etiqueta={e('rol.jefe')}>
              <SelectBuscable opciones={opciones.jefes.map((x) => ({ valor: x.id, etiqueta: x.nombre }))} valor={filtros.jefe_id}
                onChange={(v) => poner('jefe_id', v)} placeholder="Todos" permitirVacio />
            </Campo>
          )}
          <Campo etiqueta={e('rol.consultor')}>
            <SelectBuscable opciones={opciones.consultores.map((x) => ({ valor: x.id, etiqueta: x.nombre }))} valor={filtros.consultor_id}
              onChange={(v) => poner('consultor_id', v)} placeholder="Todos" permitirVacio />
          </Campo>
          <div className="flex items-end gap-2">
            <Boton icono={Play} cargando={cargando} onClick={generar}>Generar</Boton>
            <Boton variante="fantasma" onClick={() => { setFiltros(FILTROS_VACIOS); setErrores({}) }}>Limpiar</Boton>
          </div>
        </div>
      </Tarjeta>

      {!reporte ? (
        <Tarjeta><EstadoVacio icono={FileBarChart} titulo="Elija el reporte y los filtros, y pulse Generar" /></Tarjeta>
      ) : (
        <Tarjeta>
          <div className="flex flex-col gap-2 border-b border-slate-100 px-4 py-3 lg:flex-row lg:items-center lg:justify-between dark:border-slate-800">
            <div>
              <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{reporte.titulo} <span className="font-normal text-slate-400">· {reporte.total} registro(s)</span></h2>
              <p className="text-xs text-slate-500">{reporte.filtros_texto}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Boton tamano="sm" variante="secundario" icono={Columns3} onClick={() => setElegirColumnas(true)}>Columnas ({visibles.length})</Boton>
              <Boton tamano="sm" variante="secundario" icono={FileSpreadsheet} cargando={exportando === 'excel'} disabled={!visibles.length} onClick={() => exportar('excel')}>Exportar Excel</Boton>
              <Boton tamano="sm" variante="secundario" icono={FileDown} cargando={exportando === 'pdf'} disabled={!visibles.length} onClick={() => exportar('pdf')}>Exportar PDF</Boton>
            </div>
          </div>
          {reporte.recortado && <Aviso tono="aviso" className="m-3">Se muestran las primeras {reporte.filas.length} filas. Use filtros para acotar el reporte.</Aviso>}
          {reporte.filas.length === 0 ? <EstadoVacio titulo="No hay registros con estos filtros" /> : (
            <div className="max-h-[60vh] overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-slate-100 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-800">
                  <tr>{visibles.map((c) => <th key={c[0]} className={`whitespace-nowrap px-3 py-2.5 font-medium ${['numero', 'porcentaje'].includes(c[2]) ? 'text-right' : ''}`}>{c[1]}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {reporte.filas.map((f, i) => (
                    <tr key={i} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                      {visibles.map((c) => (
                        <td key={c[0]} className={`px-3 py-2 text-slate-700 dark:text-slate-200 ${['numero', 'porcentaje'].includes(c[2]) ? 'whitespace-nowrap text-right tabular-nums' : ''} ${c[0] === 'codigo' ? 'whitespace-nowrap font-mono' : c[2] === 'texto' ? 'min-w-[9rem]' : ''} ${c[2] === 'fecha' ? 'whitespace-nowrap' : ''}`}>
                          {celda(f[c[0]], c[2])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Tarjeta>
      )}

      <Modal abierto={elegirColumnas} onCerrar={() => setElegirColumnas(false)} icono={Columns3} titulo="Columnas a mostrar y exportar"
        pie={<Boton onClick={() => setElegirColumnas(false)}>Listo</Boton>}>
        {reporte && (
          <div className="space-y-1.5">
            <div className="mb-2 flex gap-3 text-xs">
              <button type="button" className="text-primario hover:underline" onClick={() => setColumnas(reporte.todasColumnas.map((c) => c[0]))}>Todas</button>
              <button type="button" className="text-primario hover:underline" onClick={() => setColumnas([])}>Ninguna</button>
            </div>
            {reporte.todasColumnas.map((c) => (
              <Casilla key={c[0]} id={`col-${c[0]}`} etiqueta={c[1]} checked={columnas.includes(c[0])}
                onChange={(v) => setColumnas((x) => (v ? reporte.todasColumnas.map((y) => y[0]).filter((k) => k === c[0] || x.includes(k)) : x.filter((k) => k !== c[0])))} />
            ))}
          </div>
        )}
      </Modal>
    </>
  )
}
