import { useEffect, useState } from 'react'
import { MapPin, NotebookPen, Plus, Search } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import Campo, { claseControl } from '@/components/common/Campo'
import { Cargando, EstadoVacio, Tarjeta } from '@/components/common/Estados'
import Modal from '@/components/common/Modal'
import PageHeader from '@/components/common/PageHeader'
import Paginador from '@/components/common/Paginador'
import SelectBuscable from '@/components/common/SelectBuscable'
import { ModalActa, ModalVerActa } from '@/components/actas/ModalesActa'
import TablaActas from '@/components/actas/TablaActas'
import { useSistema } from '@/context/SistemaContext'
import { notificarError } from '@/utils/errores'
import useListado from '@/utils/useListado'

/** Actas de reunion de todos los proyectos que la persona puede ver. */
export default function ActasPage() {
  const { e } = useSistema()
  const listado = useListado('actas', { q: '', proyecto_id: '', desde: '', hasta: '', lectura: '', tipo: '' })
  const [elegir, setElegir] = useState(false)
  const [tipoNuevo, setTipoNuevo] = useState('reunion')
  const [proyectoNuevo, setProyectoNuevo] = useState('')
  const [opciones, setOpciones] = useState(null)
  const [nueva, setNueva] = useState(false)
  const [ver, setVer] = useState(null)
  const f = listado.filtros
  const proyectos = listado.respuesta?.proyectos || []
  const registrables = proyectos.filter((p) => p.puede_registrar)
  const visitas = !!listado.respuesta?.visitas_activo
  const abrirNueva = (tipo) => { setTipoNuevo(tipo); setProyectoNuevo(registrables.length === 1 ? registrables[0].id : ''); setElegir(true) }

  // Al elegir el proyecto se cargan su equipo y contactos para el formulario.
  useEffect(() => {
    if (!nueva || !proyectoNuevo) return
    setOpciones(null)
    api.get(`proyectos/${proyectoNuevo}/actas`).then(({ data }) => setOpciones(data)).catch((error) => { notificarError(error); setNueva(false) })
  }, [nueva, proyectoNuevo])

  return (
    <>
      <PageHeader icono={NotebookPen} titulo={e('menu.actas')}
        descripcion={visitas ? 'Reuniones de monitoreo y visitas de campo de sus proyectos, con participantes, acuerdos y lectura.' : 'Reuniones de monitoreo de sus proyectos, con participantes, acuerdos y lectura.'}
        acciones={registrables.length > 0 && <>
          {visitas && <Boton variante="secundario" icono={MapPin} onClick={() => abrirNueva('visita')}>Registrar {e('modulo.visitas').toLowerCase()}</Boton>}
          <Boton icono={Plus} onClick={() => abrirNueva('reunion')}>Registrar {e('termino.acta').toLowerCase()}</Boton>
        </>} />

      <Tarjeta>
        <div className={`grid gap-2 border-b border-slate-100 p-3 sm:grid-cols-2 dark:border-slate-800 ${visitas ? 'lg:grid-cols-[1fr_220px_160px_165px_165px_170px]' : 'lg:grid-cols-[1fr_240px_175px_175px_190px]'}`}>
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input value={f.q} onChange={(ev) => listado.cambiarFiltro('q', ev.target.value)} placeholder={`N.º de acta, lugar o ${e('termino.proyecto').toLowerCase()}`}
              aria-label="Buscar actas" className={`${claseControl()} pl-9`} />
          </div>
          <SelectBuscable opciones={proyectos.map((p) => ({ valor: p.id, etiqueta: p.nombre }))} valor={f.proyecto_id}
            onChange={(v) => listado.cambiarFiltro('proyecto_id', v)} placeholder={`Todos los ${e('termino.proyecto', 'plural').toLowerCase()}`} permitirVacio />
          {visitas && (
            <select value={f.tipo} onChange={(ev) => listado.cambiarFiltro('tipo', ev.target.value)} aria-label="Tipo de acta" className={claseControl()}>
              <option value="">Reuniones y visitas</option>
              <option value="reunion">Solo reuniones</option>
              <option value="visita">Solo visitas</option>
            </select>
          )}
          <label className="flex items-center gap-1.5 text-xs text-slate-500">
            Desde <input type="date" value={f.desde} onChange={(ev) => listado.cambiarFiltro('desde', ev.target.value)} className={claseControl()} />
          </label>
          <label className="flex items-center gap-1.5 text-xs text-slate-500">
            Hasta <input type="date" value={f.hasta} onChange={(ev) => listado.cambiarFiltro('hasta', ev.target.value)} className={claseControl()} />
          </label>
          <select value={f.lectura} onChange={(ev) => listado.cambiarFiltro('lectura', ev.target.value)} aria-label="Lectura" className={claseControl()}>
            <option value="">Todas</option>
            <option value="pendiente">Con lecturas pendientes</option>
          </select>
        </div>
        {listado.cargando && !listado.respuesta ? <Cargando /> : listado.datos.length === 0 ? (
          <EstadoVacio icono={NotebookPen} titulo="No se encontraron actas" descripcion="Pruebe con otros filtros." />
        ) : (
          <div className={listado.cargando ? 'opacity-60' : ''}>
            <TablaActas actas={listado.datos} conProyecto onAbrir={(a) => setVer(a.id)} />
          </div>
        )}
        <Paginador pagina={listado.respuesta} onCambiar={listado.setPagina} onPorPagina={listado.setPorPagina} />
      </Tarjeta>

      <Modal abierto={elegir} onCerrar={() => setElegir(false)} icono={tipoNuevo === 'visita' ? MapPin : NotebookPen}
        titulo={tipoNuevo === 'visita' ? `Registrar ${e('modulo.visitas').toLowerCase()}` : `Registrar ${e('termino.acta').toLowerCase()}`}
        pie={<><Boton variante="secundario" onClick={() => setElegir(false)}>Cancelar</Boton>
          <Boton disabled={!proyectoNuevo} onClick={() => { setElegir(false); setNueva(true) }}>Continuar</Boton></>}>
        <Campo etiqueta={e('termino.proyecto')} requerido>
          <SelectBuscable opciones={registrables.map((p) => ({ valor: p.id, etiqueta: p.nombre }))} valor={proyectoNuevo} onChange={setProyectoNuevo} />
        </Campo>
      </Modal>
      <ModalActa abierto={nueva} proyectoId={proyectoNuevo} opciones={opciones} tipo={tipoNuevo} onCerrar={() => setNueva(false)}
        onGuardado={(id) => { setNueva(false); listado.recargar(); if (id) setVer(id) }} />
      <ModalVerActa abierto={!!ver} actaId={ver} onCerrar={() => setVer(null)} onCambio={listado.recargar} />
    </>
  )
}
