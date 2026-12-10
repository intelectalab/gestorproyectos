import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Building2, Handshake, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import api from '@/api/axios'
import Boton, { BotonIcono } from '@/components/common/Boton'
import { claseControl } from '@/components/common/Campo'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { Cargando, EstadoVacio, Tarjeta } from '@/components/common/Estados'
import Insignia from '@/components/common/Insignia'
import PageHeader from '@/components/common/PageHeader'
import Paginador from '@/components/common/Paginador'
import SelectBuscable from '@/components/common/SelectBuscable'
import ModalAccesosContraparte from '@/components/entidades/ModalAccesosContraparte'
import ModalEntidad from '@/components/entidades/ModalEntidad'
import { useAuth } from '@/context/AuthContext'
import { useSistema } from '@/context/SistemaContext'
import { notificarError } from '@/utils/errores'
import { useCatalogos } from '@/utils/opciones'
import useListado from '@/utils/useListado'

export default function EntidadesPage() {
  const { puede } = useAuth()
  const { e, modulo } = useSistema()
  const listado = useListado('entidades', { q: '', tipo_entidad_id: '', sector_id: '', departamento_id: '', activo: '' })
  const catalogos = useCatalogos(['tipos_entidad', 'sectores'])
  const [departamentos, setDepartamentos] = useState([])
  const [modal, setModal] = useState({ abierto: false, id: null })
  const [eliminar, setEliminar] = useState(null)
  const [accesos, setAccesos] = useState(null)
  const cerrarAccesos = useCallback(() => setAccesos(null), [])
  const gestionaAccesos = modulo('contraparte') && (puede('usuarios', 'crear') || puede('usuarios', 'editar'))
  const [eliminando, setEliminando] = useState(false)
  const cerrarModal = useCallback(() => setModal({ abierto: false, id: null }), [])

  useEffect(() => {
    api.get('ubigeo/departamentos').then(({ data }) => setDepartamentos(data)).catch((err) => notificarError(err))
  }, [])

  const confirmarEliminar = async () => {
    setEliminando(true)
    try {
      const { data } = await api.delete(`entidades/${eliminar.id}`)
      toast.success(data.message)
      setEliminar(null)
      listado.recargar()
    } catch (error) {
      notificarError(error)
    } finally {
      setEliminando(false)
    }
  }

  const f = listado.filtros

  return (
    <>
      <PageHeader
        icono={Building2}
        titulo={e('menu.entidades')}
        descripcion="Empresas, entidades del Estado e instituciones con las que se trabaja, y sus personas de contacto."
        acciones={puede('entidades', 'crear') && (
          <Boton icono={Plus} onClick={() => setModal({ abierto: true, id: null })}>Nueva {e('termino.entidad').toLowerCase()}</Boton>
        )}
      />

      <Tarjeta>
        <div className="grid gap-2 border-b border-slate-100 p-3 sm:grid-cols-2 lg:grid-cols-[1fr_180px_180px_180px_140px] dark:border-slate-800">
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input value={f.q} onChange={(ev) => listado.cambiarFiltro('q', ev.target.value)}
              placeholder={`Buscar por ${e('campo.ruc')} o ${e('campo.razon_social').toLowerCase()}`} aria-label="Buscar entidades"
              className={`${claseControl()} pl-9`} />
          </div>
          <SelectBuscable
            opciones={(catalogos.tipos_entidad || []).map((t) => ({ valor: t.id, etiqueta: t.nombre }))}
            valor={f.tipo_entidad_id} onChange={(v) => listado.cambiarFiltro('tipo_entidad_id', v)}
            placeholder="Todos los tipos" permitirVacio
          />
          <SelectBuscable
            opciones={(catalogos.sectores || []).map((t) => ({ valor: t.id, etiqueta: t.nombre }))}
            valor={f.sector_id} onChange={(v) => listado.cambiarFiltro('sector_id', v)}
            placeholder="Todos los sectores" permitirVacio
          />
          <SelectBuscable
            opciones={departamentos.map((d) => ({ valor: d.id, etiqueta: d.nombre }))}
            valor={f.departamento_id} onChange={(v) => listado.cambiarFiltro('departamento_id', v)}
            placeholder="Todos los departamentos" permitirVacio
          />
          <select value={f.activo} onChange={(ev) => listado.cambiarFiltro('activo', ev.target.value)} aria-label="Estado" className={claseControl()}>
            <option value="">Todas</option>
            <option value="1">Activas</option>
            <option value="0">Inactivas</option>
          </select>
        </div>

        {listado.cargando && !listado.respuesta ? (
          <Cargando />
        ) : listado.datos.length === 0 ? (
          <EstadoVacio icono={Building2} titulo="No se encontraron entidades" descripcion="Pruebe con otros filtros o registre una entidad nueva." />
        ) : (
          <div className={`overflow-x-auto ${listado.cargando ? 'opacity-60' : ''}`}>
            <table className="w-full min-w-[900px] text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-800/40">
                <tr>
                  <th className="px-4 py-2.5 font-medium">{e('campo.razon_social')}</th>
                  <th className="px-4 py-2.5 font-medium">{e('campo.tipo_entidad')}</th>
                  <th className="px-4 py-2.5 font-medium">{e('campo.ubicacion')}</th>
                  <th className="px-4 py-2.5 font-medium">Contacto principal</th>
                  <th className="px-4 py-2.5 font-medium">Estado</th>
                  <th className="px-4 py-2.5 text-right font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {listado.datos.map((en) => (
                  <tr key={en.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-slate-800 dark:text-slate-100">{en.razon_social}</div>
                      <div className="text-slate-500"><span className="font-mono">{en.ruc}</span>{en.nombre_comercial && ` · ${en.nombre_comercial}`}</div>
                    </td>
                    <td className="px-4 py-2.5">
                      <Insignia>{en.tipo_entidad}</Insignia>
                      {en.sector && <div className="mt-1 text-slate-500">{en.sector}</div>}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{en.ubicacion || '—'}</td>
                    <td className="px-4 py-2.5">
                      {en.contacto_principal ? (
                        <>
                          <div className="text-slate-700 dark:text-slate-200">{en.contacto_principal.nombres}</div>
                          <div className="text-slate-500">{[en.contacto_principal.cargo, en.contacto_principal.celular].filter(Boolean).join(' · ')}</div>
                        </>
                      ) : <span className="text-slate-400">Sin contactos</span>}
                      {en.contactos_count > 1 && <div className="text-slate-400">+{en.contactos_count - 1} más</div>}
                    </td>
                    <td className="px-4 py-2.5">{en.activo ? <Insignia tono="exito">Activa</Insignia> : <Insignia>Inactiva</Insignia>}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex justify-end gap-0.5">
                        {gestionaAccesos && <BotonIcono icono={Handshake} titulo={`Accesos de ${e('rol.contraparte').toLowerCase()}`} onClick={() => setAccesos(en.id)} />}
                        {puede('entidades', 'editar') && <BotonIcono icono={Pencil} titulo="Editar" onClick={() => setModal({ abierto: true, id: en.id })} />}
                        {puede('entidades', 'eliminar') && <BotonIcono icono={Trash2} titulo="Enviar a la Papelera" tono="peligro" onClick={() => setEliminar(en)} />}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Paginador pagina={listado.respuesta} onCambiar={listado.setPagina} onPorPagina={listado.setPorPagina} />
      </Tarjeta>

      <ModalEntidad
        abierto={modal.abierto}
        entidadId={modal.id}
        onCerrar={cerrarModal}
        onGuardado={() => {
          cerrarModal()
          listado.recargar()
        }}
      />
      <ModalAccesosContraparte abierto={!!accesos} entidadId={accesos} onCerrar={cerrarAccesos} />
      <ConfirmDialog
        abierto={!!eliminar}
        titulo="Enviar entidad a la Papelera"
        mensaje={`"${eliminar?.razon_social}" dejará de aparecer en las listas. Sus contactos se conservan y vuelven al restaurarla.`}
        textoConfirmar="Enviar a la Papelera"
        tono="peligro"
        cargando={eliminando}
        onConfirmar={confirmarEliminar}
        onCancelar={() => setEliminar(null)}
      />
    </>
  )
}
