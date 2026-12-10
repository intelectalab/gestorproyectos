import { useCallback, useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { ListChecks, Pencil, Plus, Trash2 } from 'lucide-react'
import api from '@/api/axios'
import Boton, { BotonIcono } from '@/components/common/Boton'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { Cargando, EstadoVacio, Tarjeta } from '@/components/common/Estados'
import Insignia from '@/components/common/Insignia'
import PageHeader from '@/components/common/PageHeader'
import ModalItemCatalogo from '@/components/catalogos/ModalItemCatalogo'
import { useAuth } from '@/context/AuthContext'
import { useSistema } from '@/context/SistemaContext'
import { notificarError } from '@/utils/errores'

/** Catalogos: listas usadas en formularios y filtros. Nada esta fijo en el codigo. */
export default function CatalogosPage() {
  const { puede } = useAuth()
  const { e } = useSistema()
  const [catalogos, setCatalogos] = useState(null)
  const [actual, setActual] = useState(null)
  const [items, setItems] = useState(null)
  const [modal, setModal] = useState({ abierto: false, item: null })
  const [eliminar, setEliminar] = useState(null)
  const [eliminando, setEliminando] = useState(false)

  const cargarCatalogos = useCallback(async () => {
    try {
      const { data } = await api.get('catalogos')
      setCatalogos(data.catalogos)
      setActual((a) => data.catalogos.find((c) => c.id === a?.id) || data.catalogos[0] || null)
    } catch (error) {
      notificarError(error, 'No se pudieron cargar los catálogos.')
      setCatalogos([])
    }
  }, [])

  // Si se cambia de catalogo rapido, solo cuenta la ultima respuesta (una tardia no pisa a la otra).
  const ultimaCarga = useRef(0)
  const cargarItems = useCallback(async (catalogo) => {
    if (!catalogo) return
    const carga = ++ultimaCarga.current
    setItems(null)
    try {
      const { data } = await api.get(`catalogos/${catalogo.id}/items`)
      if (carga === ultimaCarga.current) setItems(data.items)
    } catch (error) {
      if (carga !== ultimaCarga.current) return
      notificarError(error)
      setItems([])
    }
  }, [])

  useEffect(() => {
    cargarCatalogos()
  }, [cargarCatalogos])

  useEffect(() => {
    cargarItems(actual)
  }, [actual?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const refrescar = () => {
    cargarItems(actual)
    cargarCatalogos()
  }

  const confirmarEliminar = async () => {
    setEliminando(true)
    try {
      const { data } = await api.delete(`catalogo-items/${eliminar.id}`)
      toast.success(data.message)
      setEliminar(null)
      refrescar()
    } catch (error) {
      notificarError(error)
    } finally {
      setEliminando(false)
    }
  }

  return (
    <>
      <PageHeader
        icono={ListChecks}
        titulo={e('menu.catalogos')}
        descripcion="Listas que se usan en formularios y filtros. Puede agregar, renombrar, ordenar o desactivar sus elementos."
      />

      {!catalogos ? (
        <Cargando />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
          <Tarjeta className="h-fit">
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {catalogos.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => setActual(c)}
                    className={`flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-xs transition-colors first:rounded-t-xl last:rounded-b-xl
                      ${actual?.id === c.id ? 'bg-primario-suave font-semibold text-primario' : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/40'}`}
                  >
                    <span className="truncate">{c.nombre}</span>
                    <span className="shrink-0 text-slate-400">{c.activos_count}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Tarjeta>

          <Tarjeta>
            {actual && (
              <div className="flex flex-col gap-2 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
                <div>
                  <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{actual.nombre}</h2>
                  <p className="text-xs text-slate-500">{actual.descripcion}</p>
                </div>
                {puede('catalogos', 'crear') && (
                  <Boton tamano="sm" icono={Plus} onClick={() => setModal({ abierto: true, item: null })}>Agregar</Boton>
                )}
              </div>
            )}
            {!items ? (
              <Cargando />
            ) : items.length === 0 ? (
              <EstadoVacio titulo="Este catálogo no tiene elementos" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[480px] text-left text-xs">
                  <thead className="border-b border-slate-100 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-800/40">
                    <tr>
                      <th className="w-16 px-4 py-2.5 text-right font-medium">Orden</th>
                      <th className="px-4 py-2.5 font-medium">Nombre</th>
                      <th className="px-4 py-2.5 font-medium">Estado</th>
                      <th className="px-4 py-2.5 text-right font-medium">En uso</th>
                      <th className="px-4 py-2.5 text-right font-medium">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {items.map((it) => (
                      <tr key={it.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                        <td className="px-4 py-2.5 text-right text-slate-500">{it.orden}</td>
                        <td className="px-4 py-2.5 font-medium text-slate-800 dark:text-slate-100">{it.nombre}</td>
                        <td className="px-4 py-2.5">{it.activo ? <Insignia tono="exito">Activo</Insignia> : <Insignia>Inactivo</Insignia>}</td>
                        <td className="px-4 py-2.5 text-right text-slate-600 dark:text-slate-300">{it.en_uso}</td>
                        <td className="px-4 py-2.5">
                          <div className="flex justify-end gap-0.5">
                            {puede('catalogos', 'editar') && <BotonIcono icono={Pencil} titulo="Editar" onClick={() => setModal({ abierto: true, item: it })} />}
                            {puede('catalogos', 'eliminar') && (
                              <BotonIcono
                                icono={Trash2}
                                tono="peligro"
                                titulo={it.en_uso > 0 ? 'En uso: desactívelo en lugar de eliminarlo' : 'Enviar a la Papelera'}
                                disabled={it.en_uso > 0}
                                onClick={() => setEliminar(it)}
                              />
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Tarjeta>
        </div>
      )}

      <ModalItemCatalogo
        abierto={modal.abierto}
        catalogo={actual}
        item={modal.item}
        onCerrar={() => setModal({ abierto: false, item: null })}
        onGuardado={() => {
          setModal({ abierto: false, item: null })
          refrescar()
        }}
      />
      <ConfirmDialog
        abierto={!!eliminar}
        titulo="Enviar a la Papelera"
        mensaje={`"${eliminar?.nombre}" dejará de aparecer en ${actual?.nombre?.toLowerCase()}. Podrá restaurarlo desde la Papelera.`}
        textoConfirmar="Enviar a la Papelera"
        tono="peligro"
        cargando={eliminando}
        onConfirmar={confirmarEliminar}
        onCancelar={() => setEliminar(null)}
      />
    </>
  )
}
