import { useState } from 'react'
import toast from 'react-hot-toast'
import { ArchiveRestore, Search, ShieldAlert, Trash2, TriangleAlert } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import { claseControl } from '@/components/common/Campo'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { Aviso, Cargando, EstadoVacio, Tarjeta } from '@/components/common/Estados'
import Insignia from '@/components/common/Insignia'
import Modal from '@/components/common/Modal'
import MenuAcciones from '@/components/common/MenuAcciones'
import PageHeader from '@/components/common/PageHeader'
import Paginador from '@/components/common/Paginador'
import { useAuth } from '@/context/AuthContext'
import { useSistema } from '@/context/SistemaContext'
import { notificarError } from '@/utils/errores'
import { formatearFechaHora, tiempoRelativo } from '@/utils/fechas'
import useListado from '@/utils/useListado'

/** Papelera: registros eliminados. Admin solo restaura (lógico). Superadmin puede borrar físico. */
export default function PapeleraPage() {
  const { puede, usuario } = useAuth()
  const { e } = useSistema()
  const listado = useListado('papelera', { q: '', tipo: '' })
  const [restaurar, setRestaurar] = useState(null)
  const [restaurando, setRestaurando] = useState(false)
  const [eliminarFisico, setEliminarFisico] = useState(null)
  const [eliminandoFisico, setEliminandoFisico] = useState(false)
  const [modalVaciar, setModalVaciar] = useState(false)
  const [vaciando, setVaciando] = useState(false)
  const tipos = listado.respuesta?.tipos || []
  // Total de toda la Papelera sin filtros: es lo que borraria "Vaciar".
  const totalPapelera = listado.respuesta?.total_papelera ?? 0

  const esSuperadmin = !!usuario?.es_superadmin

  const confirmarRestaurar = async () => {
    setRestaurando(true)
    try {
      const { data } = await api.post(`papelera/${restaurar.tipo}/${restaurar.id}/restaurar`)
      toast.success(data.message)
      setRestaurar(null)
      listado.recargar()
    } catch (error) {
      notificarError(error)
      listado.recargar()
    } finally {
      setRestaurando(false)
    }
  }

  const confirmarEliminarFisico = async () => {
    setEliminandoFisico(true)
    try {
      const { data } = await api.delete(`papelera/${eliminarFisico.tipo}/${eliminarFisico.id}`)
      toast.success(data.message)
      setEliminarFisico(null)
      listado.recargar()
    } catch (error) {
      notificarError(error)
    } finally {
      setEliminandoFisico(false)
    }
  }

  const confirmarVaciar = async () => {
    setVaciando(true)
    try {
      const { data } = await api.delete('papelera/vaciar')
      toast.success(data.message)
      // Los que otros registros usan no se borran: se avisa cuales quedaron.
      if (data.omitidos?.length > 0) {
        toast.error(
          `No se eliminaron ${data.omitidos.length} registro(s) porque otros los usan:\n${data.omitidos.slice(0, 5).join('\n')}${data.omitidos.length > 5 ? `\n... y ${data.omitidos.length - 5} más.` : ''}`,
          { duration: 10000 },
        )
      }
      setModalVaciar(false)
      listado.recargar()
    } catch (error) {
      notificarError(error)
    } finally {
      setVaciando(false)
    }
  }

  return (
    <>
      <PageHeader
        icono={Trash2}
        titulo={e('menu.papelera')}
        descripcion={
          esSuperadmin
            ? 'Registro de elementos eliminados de forma lógica. Como Superadmin, puede restaurarlos o eliminarlos de manera física definitiva (destruyendo registros y archivos del servidor).'
            : 'Registro de elementos eliminados de forma lógica que pueden restaurarse cuando sea necesario.'
        }
        acciones={
          esSuperadmin && totalPapelera > 0 && (
            <Boton
              variante="peligro"
              tamano="sm"
              icono={Trash2}
              onClick={() => setModalVaciar(true)}
            >
              Vaciar papelera
            </Boton>
          )
        }
      />

      <Tarjeta>
        <div className="grid gap-2 border-b border-slate-100 p-3 sm:grid-cols-[1fr_220px] dark:border-slate-800">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input
              value={listado.filtros.q}
              onChange={(ev) => listado.cambiarFiltro('q', ev.target.value)}
              placeholder="Buscar elemento"
              aria-label="Buscar elemento"
              className={`${claseControl()} pl-9`}
            />
          </div>
          <select
            value={listado.filtros.tipo}
            onChange={(ev) => listado.cambiarFiltro('tipo', ev.target.value)}
            aria-label="Tipo"
            className={claseControl()}
          >
            <option value="">Todos los tipos</option>
            {tipos.map((t) => (
              <option key={t.valor} value={t.valor}>
                {t.nombre}
              </option>
            ))}
          </select>
        </div>

        {listado.cargando && !listado.respuesta ? (
          <Cargando />
        ) : listado.datos.length === 0 ? (
          <EstadoVacio
            icono={Trash2}
            titulo="La Papelera está vacía"
            descripcion="Aquí aparecerán los registros que se eliminen."
          />
        ) : (
          <div className={`overflow-x-auto ${listado.cargando ? 'opacity-60' : ''}`}>
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-800/40">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Elemento</th>
                  <th className="px-4 py-2.5 font-medium">Tipo</th>
                  <th className="px-4 py-2.5 font-medium">Eliminado por</th>
                  <th className="px-4 py-2.5 font-medium">Fecha</th>
                  <th className="px-4 py-2.5 text-right font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {listado.datos.map((x) => (
                  <tr
                    key={`${x.tipo}-${x.id}`}
                    className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30"
                  >
                    <td className="px-4 py-2.5 font-medium text-slate-800 dark:text-slate-100">
                      {x.descripcion}
                    </td>
                    <td className="px-4 py-2.5">
                      <Insignia>{x.tipo_nombre}</Insignia>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">
                      {x.eliminado_por || '—'}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="text-slate-700 dark:text-slate-200">
                        {formatearFechaHora(x.eliminado_at)}
                      </div>
                      <div className="text-slate-400">{tiempoRelativo(x.eliminado_at)}</div>
                    </td>
                    <td className="px-4 py-2 text-right">
                      <div className="flex items-center justify-end">
                        <MenuAcciones
                          titulo={`Acciones para ${x.descripcion}`}
                          items={[
                            {
                              etiqueta: 'Restaurar registro',
                              icono: ArchiveRestore,
                              colorIcono: 'text-emerald-600 dark:text-emerald-400',
                              oculto: !puede('papelera', 'editar'),
                              onClick: () => setRestaurar(x),
                            },
                            {
                              separador: true,
                              oculto: !esSuperadmin || !puede('papelera', 'editar'),
                            },
                            {
                              etiqueta: 'Borrado físico definitivo',
                              icono: Trash2,
                              peligro: true,
                              oculto: !esSuperadmin,
                              onClick: () => setEliminarFisico(x),
                            },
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
        <Paginador
          pagina={listado.respuesta}
          onCambiar={listado.setPagina}
          onPorPagina={listado.setPorPagina}
        />
      </Tarjeta>

      <Aviso className="mt-4" icono={esSuperadmin ? ShieldAlert : ArchiveRestore}>
        {esSuperadmin
          ? 'Como Superadmin, tiene la opción de Restaurar (revertir borrado lógico) o Borrar físico (destrucción definitiva de datos y archivos físicos en disco).'
          : 'Los elementos enviados a la Papelera no se borran: permanecen aquí y pueden restaurarse en cualquier momento.'}
      </Aviso>

      {/* DIALOGO DE RESTAURAR */}
      <ConfirmDialog
        abierto={!!restaurar}
        titulo="Restaurar registro"
        mensaje={`Se restaurará "${restaurar?.descripcion}" (${restaurar?.tipo_nombre?.toLowerCase()}). Volverá a su módulo con los mismos datos que tenía.`}
        textoConfirmar="Restaurar"
        cargando={restaurando}
        onConfirmar={confirmarRestaurar}
        onCancelar={() => setRestaurar(null)}
      />

      {/* MODAL DE BORRADO FISICO INDIVIDUAL (SUPERADMIN) */}
      <Modal
        abierto={!!eliminarFisico}
        onCerrar={() => setEliminarFisico(null)}
        bloquearCierre={eliminandoFisico}
        icono={TriangleAlert}
        titulo="Borrado físico definitivo (Superadmin)"
        tamano="sm"
        pie={
          <>
            <Boton
              variante="secundario"
              onClick={() => setEliminarFisico(null)}
              disabled={eliminandoFisico}
            >
              Cancelar
            </Boton>
            <Boton
              variante="peligro"
              onClick={confirmarEliminarFisico}
              cargando={eliminandoFisico}
              icono={Trash2}
            >
              Eliminar físicamente
            </Boton>
          </>
        }
      >
        <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300">
          <p>
            ¿Está seguro de eliminar definitivamente{' '}
            <strong className="text-slate-900 dark:text-white">
              "{eliminarFisico?.descripcion}"
            </strong>{' '}
            ({eliminarFisico?.tipo_nombre?.toLowerCase()})?
          </p>
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
            <strong className="mb-0.5 flex items-center gap-1.5 font-semibold">
              <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />
              Acción irreversible:
            </strong>
            Esta operación borrará físicamente el registro de la base de datos y destruirá
            permanentemente todos los archivos asociados almacenados en el servidor. Si otros
            registros lo usan, no se eliminará y se indicará el motivo.
          </div>
        </div>
      </Modal>

      {/* MODAL DE VACIAR PAPELERA (SUPERADMIN) */}
      <Modal
        abierto={modalVaciar}
        onCerrar={() => setModalVaciar(false)}
        bloquearCierre={vaciando}
        icono={TriangleAlert}
        titulo="Vaciar Papelera (Borrado físico total)"
        tamano="sm"
        pie={
          <>
            <Boton
              variante="secundario"
              onClick={() => setModalVaciar(false)}
              disabled={vaciando}
            >
              Cancelar
            </Boton>
            <Boton
              variante="peligro"
              onClick={confirmarVaciar}
              cargando={vaciando}
              icono={Trash2}
            >
              Vaciar definitivamente
            </Boton>
          </>
        }
      >
        <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300">
          <p>
            Se eliminarán de forma <strong className="text-rose-600 dark:text-rose-400">física e irreversible</strong> los{' '}
            <strong className="text-slate-900 dark:text-white">{totalPapelera} registro(s)</strong> que hay en la Papelera
            (de todos los tipos, sin importar el filtro aplicado) y sus archivos.
          </p>
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
            <strong className="mb-0.5 flex items-center gap-1.5 font-semibold">
              <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />
              Advertencia crítica:
            </strong>
            No será posible recuperar ninguno de los elementos vaciados. Los registros que otros usan no se
            eliminan y se indicarán al terminar.
          </div>
        </div>
      </Modal>
    </>
  )
}
