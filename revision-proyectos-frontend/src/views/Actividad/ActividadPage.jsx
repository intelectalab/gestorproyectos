import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Eye, EyeOff, FileSpreadsheet, History, Search } from 'lucide-react'
import api from '@/api/axios'
import Boton, { BotonIcono } from '@/components/common/Boton'
import { claseControl } from '@/components/common/Campo'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { Cargando, EstadoVacio, Tarjeta } from '@/components/common/Estados'
import Insignia from '@/components/common/Insignia'
import MenuAcciones from '@/components/common/MenuAcciones'
import Modal from '@/components/common/Modal'
import PageHeader from '@/components/common/PageHeader'
import Paginador from '@/components/common/Paginador'
import SelectBuscable from '@/components/common/SelectBuscable'
import ModalDetalleActividad from '@/components/actividad/ModalDetalleActividad'
import { useSistema } from '@/context/SistemaContext'
import { descargarArchivo, leerErrorBlob } from '@/utils/archivos'
import { notificarError } from '@/utils/errores'
import { formatearFechaHora, tiempoRelativo } from '@/utils/fechas'
import useListado from '@/utils/useListado'

const TONO_ACCION = {
  crear: 'exito', editar: 'primario', eliminar: 'peligro', restaurar: 'aviso',
  bloqueo: 'peligro', login: 'neutro', logout: 'neutro',
}

/**
 * Historial de actividad: quien hizo que y cuando. Solo lectura.
 * El superadministrador puede ocultar registros a los demas perfiles (no se borran).
 */
export default function ActividadPage() {
  const { e } = useSistema()
  const listado = useListado('actividad', { q: '', user_id: '', modulo: '', accion: '', desde: '', hasta: '', visibilidad: '' }, 20)
  const [filtros, setFiltros] = useState({ modulos: [], acciones: [], usuarios: [], puede_ocultar: false })
  const [detalle, setDetalle] = useState(null)
  const cerrarDetalle = useCallback(() => setDetalle(null), [])
  const [seleccion, setSeleccion] = useState([])
  // { ids: [...] } con la accion pendiente de confirmar.
  const [ocultar, setOcultar] = useState(null)
  const [motivo, setMotivo] = useState('')
  const [mostrar, setMostrar] = useState(null)
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    api.get('actividad/filtros').then(({ data }) => setFiltros(data)).catch((err) => notificarError(err))
  }, [])

  // Al cambiar de pagina o de filtros la seleccion se vacia: solo se eligen filas visibles.
  useEffect(() => setSeleccion([]), [listado.respuesta])

  const f = listado.filtros
  const puedeOcultar = !!filtros.puede_ocultar
  const datos = listado.datos
  const todosMarcados = datos.length > 0 && datos.every((r) => seleccion.includes(r.id))
  const elegidos = datos.filter((r) => seleccion.includes(r.id))
  const elegidosVisibles = elegidos.filter((r) => !r.oculto).map((r) => r.id)
  const elegidosOcultos = elegidos.filter((r) => r.oculto).map((r) => r.id)

  const alternar = (id) => setSeleccion((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))
  const alternarTodos = () => setSeleccion(todosMarcados ? [] : datos.map((r) => r.id))

  const abrirOcultar = (ids) => { setMotivo(''); setOcultar({ ids }) }

  const enviar = async (ruta, cuerpo, cerrar) => {
    setGuardando(true)
    try {
      const { data } = await api.post(ruta, cuerpo)
      toast.success(data.message)
      cerrar()
      listado.recargar()
    } catch (err) {
      notificarError(err)
    } finally {
      setGuardando(false)
    }
  }

  const confirmarOcultar = () => enviar('actividad/ocultar', { ids: ocultar.ids, motivo: motivo.trim() || null }, () => setOcultar(null))
  const confirmarMostrar = () => enviar('actividad/mostrar', { ids: mostrar.ids }, () => setMostrar(null))

  const [exportando, setExportando] = useState(false)
  // Exporta con los mismos filtros de la pantalla (hasta 10 000 registros).
  const exportar = async () => {
    setExportando(true)
    try {
      const params = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== '' && v !== null && v !== undefined))
      await descargarArchivo('actividad/exportar', 'Historial de actividad.xlsx', { params })
    } catch (error) {
      notificarError(await leerErrorBlob(error), 'No se pudo exportar el historial.')
    } finally {
      setExportando(false)
    }
  }

  const cantidad = (ids) => (ids.length === 1 ? 'el registro elegido' : `los ${ids.length} registros elegidos`)

  return (
    <>
      <PageHeader
        icono={History}
        titulo={e('menu.actividad')}
        descripcion="Registro de quién creó, editó, eliminó o restauró información, y de los ingresos al sistema."
        acciones={<Boton variante="secundario" icono={FileSpreadsheet} cargando={exportando} onClick={exportar}>Exportar a Excel</Boton>}
      />

      <Tarjeta>
        <div className={`grid gap-2 border-b border-slate-100 p-3 sm:grid-cols-2 dark:border-slate-800 ${puedeOcultar ? 'lg:grid-cols-7' : 'lg:grid-cols-6'}`}>
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input value={f.q} onChange={(ev) => listado.cambiarFiltro('q', ev.target.value)} placeholder="Buscar en la descripción"
              aria-label="Buscar en la descripción" className={`${claseControl()} pl-9`} />
          </div>
          <SelectBuscable
            opciones={filtros.usuarios.map((u) => ({ valor: u.id, etiqueta: u.nombre }))}
            valor={f.user_id}
            onChange={(v) => listado.cambiarFiltro('user_id', v)}
            placeholder="Todos los usuarios"
            permitirVacio
          />
          <select value={f.modulo} onChange={(ev) => listado.cambiarFiltro('modulo', ev.target.value)} aria-label="Módulo" className={claseControl()}>
            <option value="">Todos los módulos</option>
            {filtros.modulos.map((m) => <option key={m.valor} value={m.valor}>{m.nombre}</option>)}
          </select>
          <select value={f.accion} onChange={(ev) => listado.cambiarFiltro('accion', ev.target.value)} aria-label="Acción" className={claseControl()}>
            <option value="">Todas las acciones</option>
            {filtros.acciones.map((a) => <option key={a.valor} value={a.valor}>{a.nombre}</option>)}
          </select>
          {puedeOcultar && (
            <select value={f.visibilidad} onChange={(ev) => listado.cambiarFiltro('visibilidad', ev.target.value)} aria-label="Visibilidad" className={claseControl()}>
              <option value="">Visibles y ocultos</option>
              <option value="visibles">Solo visibles</option>
              <option value="ocultos">Solo ocultos</option>
            </select>
          )}
          <div className="grid grid-cols-2 gap-2">
            <input type="date" value={f.desde} onChange={(ev) => listado.cambiarFiltro('desde', ev.target.value)} aria-label="Desde" title="Desde" className={claseControl()} />
            <input type="date" value={f.hasta} onChange={(ev) => listado.cambiarFiltro('hasta', ev.target.value)} aria-label="Hasta" title="Hasta" className={claseControl()} />
          </div>
        </div>

        {puedeOcultar && seleccion.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2 text-xs dark:border-slate-800 dark:bg-slate-800/30">
            <span className="mr-auto text-slate-600 dark:text-slate-300">
              {seleccion.length === 1 ? '1 registro elegido' : `${seleccion.length} registros elegidos`}
            </span>
            <Boton tamano="sm" variante="secundario" icono={EyeOff} disabled={!elegidosVisibles.length} onClick={() => abrirOcultar(elegidosVisibles)}>
              Ocultar seleccionados{elegidosVisibles.length ? ` (${elegidosVisibles.length})` : ''}
            </Boton>
            <Boton tamano="sm" variante="secundario" icono={Eye} disabled={!elegidosOcultos.length} onClick={() => setMostrar({ ids: elegidosOcultos })}>
              Mostrar seleccionados{elegidosOcultos.length ? ` (${elegidosOcultos.length})` : ''}
            </Boton>
            <Boton tamano="sm" variante="fantasma" onClick={() => setSeleccion([])}>Quitar selección</Boton>
          </div>
        )}

        {listado.cargando && !listado.respuesta ? (
          <Cargando />
        ) : datos.length === 0 ? (
          <EstadoVacio titulo="Sin movimientos" descripcion="No hay registros con los filtros elegidos." />
        ) : (
          <div className={`overflow-x-auto ${listado.cargando ? 'opacity-60' : ''}`}>
            <table className="w-full min-w-[860px] text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-800/40">
                <tr>
                  {puedeOcultar && (
                    <th className="w-8 py-2.5 pl-4">
                      <input type="checkbox" checked={todosMarcados} onChange={alternarTodos} aria-label="Elegir todos los registros de la página"
                        className="size-3.5 cursor-pointer accent-primario" />
                    </th>
                  )}
                  <th className="px-4 py-2.5 font-medium">Fecha</th>
                  <th className="px-4 py-2.5 font-medium">Usuario</th>
                  <th className="px-4 py-2.5 font-medium">Módulo</th>
                  <th className="px-4 py-2.5 font-medium">Acción</th>
                  <th className="px-4 py-2.5 font-medium">Descripción</th>
                  <th className="px-4 py-2.5 font-medium">IP</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {datos.map((r) => (
                  <tr key={r.id} className={`hover:bg-slate-50/60 dark:hover:bg-slate-800/30 ${r.oculto ? 'bg-slate-50/50 dark:bg-slate-800/20' : ''}`}>
                    {puedeOcultar && (
                      <td className="py-2.5 pl-4">
                        <input type="checkbox" checked={seleccion.includes(r.id)} onChange={() => alternar(r.id)} aria-label={`Elegir el registro del ${formatearFechaHora(r.fecha)}`}
                          className="size-3.5 cursor-pointer accent-primario" />
                      </td>
                    )}
                    <td className="whitespace-nowrap px-4 py-2.5">
                      <div className="text-slate-700 dark:text-slate-200">{formatearFechaHora(r.fecha)}</div>
                      <div className="text-slate-400">{tiempoRelativo(r.fecha)}</div>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-slate-800 dark:text-slate-100">{r.usuario}</div>
                      {r.rol && <div className="text-slate-400">{r.rol}</div>}
                      {r.soporte_por && <div className="text-amber-600 dark:text-amber-400">Soporte: {r.soporte_por}</div>}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{r.modulo_nombre}</td>
                    <td className="px-4 py-2.5"><Insignia tono={TONO_ACCION[r.accion] || 'neutro'}>{r.accion_nombre}</Insignia></td>
                    <td className="max-w-md px-4 py-2.5 text-slate-600 dark:text-slate-300">
                      <div className={r.oculto ? 'opacity-70' : ''}>{r.descripcion}</div>
                      {r.oculto && (
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-slate-400"
                          title={r.oculto_motivo ? `Motivo: ${r.oculto_motivo}` : undefined}>
                          <Insignia tono="aviso" icono={EyeOff}>Oculto</Insignia>
                          <span>por {r.oculto_por || 'Sistema'}, {formatearFechaHora(r.oculto_at)}</span>
                          {r.oculto_motivo && <span className="italic">· {r.oculto_motivo}</span>}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-400">{r.ip || '—'}</td>
                    <td className="px-4 py-2.5 text-right">
                      {puedeOcultar ? (
                        <MenuAcciones items={[
                          { etiqueta: 'Ver detalle', icono: Eye, onClick: () => setDetalle(r.id) },
                          { separador: true },
                          { etiqueta: 'Ocultar', icono: EyeOff, oculto: r.oculto, onClick: () => abrirOcultar([r.id]) },
                          { etiqueta: 'Mostrar de nuevo', icono: Eye, colorIcono: 'text-emerald-600 dark:text-emerald-400', oculto: !r.oculto, onClick: () => setMostrar({ ids: [r.id] }) },
                        ]} />
                      ) : (
                        <BotonIcono icono={Eye} titulo="Ver detalle" onClick={() => setDetalle(r.id)} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Paginador pagina={listado.respuesta} onCambiar={listado.setPagina} onPorPagina={listado.setPorPagina} opcionesPorPagina={[20, 50, 100]} />
      </Tarjeta>

      <ModalDetalleActividad registroId={detalle} onCerrar={cerrarDetalle} />

      <Modal
        abierto={!!ocultar}
        onCerrar={() => setOcultar(null)}
        bloquearCierre={guardando}
        icono={EyeOff}
        titulo="Ocultar del historial"
        tamano="sm"
        pie={
          <>
            <Boton variante="secundario" onClick={() => setOcultar(null)} disabled={guardando}>Cancelar</Boton>
            <Boton onClick={confirmarOcultar} cargando={guardando} icono={EyeOff}>Ocultar</Boton>
          </>
        }
      >
        <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300">
          <p>
            Se ocultará {ocultar ? cantidad(ocultar.ids) : ''} para quien no es superadministrador.
            No se borra: usted lo seguirá viendo y podrá mostrarlo de nuevo.
          </p>
          <div>
            <label htmlFor="motivo-ocultar" className="mb-1 block font-medium text-slate-700 dark:text-slate-200">
              Motivo <span className="font-normal text-slate-400">(opcional)</span>
            </label>
            <textarea id="motivo-ocultar" rows={3} maxLength={255} value={motivo} onChange={(ev) => setMotivo(ev.target.value)}
              placeholder="Por ejemplo: acción de mantenimiento hecha por soporte" className={`${claseControl()} h-auto py-2`} />
            <div className="mt-0.5 text-right text-[11px] text-slate-400">{motivo.length}/255</div>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        abierto={!!mostrar}
        titulo="Mostrar de nuevo"
        mensaje={mostrar ? `Se volverá a mostrar ${cantidad(mostrar.ids)} a los perfiles que pueden ver el historial.` : ''}
        textoConfirmar="Mostrar"
        cargando={guardando}
        onConfirmar={confirmarMostrar}
        onCancelar={() => setMostrar(null)}
      />
    </>
  )
}
