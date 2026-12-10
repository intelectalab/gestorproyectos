import { useCallback, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { Pencil, RotateCcw, Search, Tags } from 'lucide-react'
import api from '@/api/axios'
import { BotonIcono } from '@/components/common/Boton'
import { claseControl } from '@/components/common/Campo'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import ModalEtiqueta from '@/components/etiquetas/ModalEtiqueta'
import { Aviso, Cargando, EstadoVacio, Tarjeta } from '@/components/common/Estados'
import Insignia from '@/components/common/Insignia'
import PageHeader from '@/components/common/PageHeader'
import { useAuth } from '@/context/AuthContext'
import { useSistema } from '@/context/SistemaContext'
import { notificarError } from '@/utils/errores'
import { formatearFechaHora } from '@/utils/fechas'

/**
 * Etiquetas globales: nombres de roles, terminos, menus y campos que se pueden
 * renombrar sin tocar el codigo.
 */
export default function EtiquetasPage() {
  const { puede, refrescar } = useAuth()
  const { e, recargar: recargarSistema } = useSistema()
  const [etiquetas, setEtiquetas] = useState(null)
  const [grupos, setGrupos] = useState([])
  const [grupo, setGrupo] = useState('')
  const [q, setQ] = useState('')
  const [editando, setEditando] = useState(null)
  const [restaurar, setRestaurar] = useState(null)
  const [restaurando, setRestaurando] = useState(false)

  const cargar = useCallback(async () => {
    try {
      const { data } = await api.get('etiquetas')
      setEtiquetas(data.etiquetas)
      setGrupos(data.grupos)
    } catch (error) {
      notificarError(error, 'No se pudieron cargar las etiquetas.')
      setEtiquetas([])
    }
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  // Filtro local: son pocas filas y asi la busqueda es inmediata.
  const filtradas = useMemo(() => {
    const texto = q.trim().toLowerCase()
    return (etiquetas || []).filter((et) =>
      (!grupo || et.grupo === grupo)
      && (!texto || [et.clave, et.singular, et.plural, et.singular_original, et.descripcion].some((v) => String(v || '').toLowerCase().includes(texto))))
  }, [etiquetas, grupo, q])

  const porGrupo = useMemo(() => filtradas.reduce((acc, et) => {
    (acc[et.grupo] ||= []).push(et)
    return acc
  }, {}), [filtradas])

  /** Tras un cambio: recarga la lista, las etiquetas del sistema y el menu. */
  const aplicarCambio = async () => {
    await Promise.all([cargar(), recargarSistema()])
    refrescar().catch(() => {})
  }

  const confirmarRestaurar = async () => {
    setRestaurando(true)
    try {
      const { data } = await api.post(`etiquetas/${restaurar.id}/restaurar`)
      toast.success(data.message)
      setRestaurar(null)
      aplicarCambio()
    } catch (error) {
      notificarError(error)
    } finally {
      setRestaurando(false)
    }
  }

  const editable = puede('etiquetas', 'editar')

  return (
    <>
      <PageHeader
        icono={Tags}
        titulo={e('menu.etiquetas')}
        descripcion="Cambie los nombres que se muestran en todo el sistema: roles, términos, menús y campos."
      />

      <Aviso className="mb-4">
        El cambio se aplica en menús, tablas, formularios, mensajes y documentos. Los demás usuarios lo verán al recargar la página.
      </Aviso>

      <Tarjeta>
        <div className="grid gap-2 border-b border-slate-100 p-3 sm:grid-cols-[1fr_240px] dark:border-slate-800">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input value={q} onChange={(ev) => setQ(ev.target.value)} placeholder="Buscar etiqueta" aria-label="Buscar etiqueta" className={`${claseControl()} pl-9`} />
          </div>
          <select value={grupo} onChange={(ev) => setGrupo(ev.target.value)} aria-label="Filtrar por grupo" className={claseControl()}>
            <option value="">Todos los grupos</option>
            {grupos.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </div>

        {!etiquetas ? (
          <Cargando />
        ) : filtradas.length === 0 ? (
          <EstadoVacio titulo="No se encontraron etiquetas" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-800/40">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Texto visible</th>
                  <th className="px-4 py-2.5 font-medium">Plural</th>
                  <th className="px-4 py-2.5 font-medium">Dónde se usa</th>
                  <th className="px-4 py-2.5 font-medium">Última edición</th>
                  <th className="px-4 py-2.5 text-right font-medium">Acciones</th>
                </tr>
              </thead>
              {Object.entries(porGrupo).map(([nombreGrupo, filas]) => (
                <tbody key={nombreGrupo} className="divide-y divide-slate-100 dark:divide-slate-800">
                  <tr className="bg-slate-50/50 dark:bg-slate-800/20">
                    <td colSpan={5} className="px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{nombreGrupo}</td>
                  </tr>
                  {filas.map((et) => (
                    <tr key={et.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2 font-medium text-slate-800 dark:text-slate-100">
                          {et.singular}
                          {et.modificada && <Insignia tono="aviso">Modificada</Insignia>}
                        </div>
                        <div className="font-mono text-slate-400">{et.clave}</div>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{et.plural || '—'}</td>
                      <td className="px-4 py-2.5 text-slate-500">
                        {et.descripcion}
                        {et.modificada && <div className="text-slate-400">Original: {et.singular_original}</div>}
                      </td>
                      <td className="px-4 py-2.5 text-slate-500">
                        {et.editado_por ? <>{et.editado_por}<div className="text-slate-400">{formatearFechaHora(et.updated_at)}</div></> : '—'}
                      </td>
                      <td className="px-4 py-2.5">
                        {editable && (
                          <div className="flex justify-end gap-0.5">
                            {et.modificada && <BotonIcono icono={RotateCcw} titulo="Restaurar valor original" onClick={() => setRestaurar(et)} />}
                            <BotonIcono icono={Pencil} titulo="Editar" onClick={() => setEditando(et)} />
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>
        )}
      </Tarjeta>

      <ModalEtiqueta
        etiqueta={editando}
        onCerrar={() => setEditando(null)}
        onGuardado={() => {
          setEditando(null)
          aplicarCambio()
        }}
      />
      <ConfirmDialog
        abierto={!!restaurar}
        titulo="Restaurar valor original"
        mensaje={`La etiqueta "${restaurar?.singular}" volverá a decir "${restaurar?.singular_original}".`}
        textoConfirmar="Restaurar"
        cargando={restaurando}
        onConfirmar={confirmarRestaurar}
        onCancelar={() => setRestaurar(null)}
      />
    </>
  )
}
