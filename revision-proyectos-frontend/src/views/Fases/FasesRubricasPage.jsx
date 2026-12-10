import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Layers, Pencil, Plus, Scale, Star, Trash2 } from 'lucide-react'
import api from '@/api/axios'
import Boton, { BotonIcono } from '@/components/common/Boton'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { Cargando, ErrorCarga, Tarjeta } from '@/components/common/Estados'
import Insignia from '@/components/common/Insignia'
import PageHeader from '@/components/common/PageHeader'
import ModalRubrica from '@/components/fases/ModalRubrica'
import PlantillaFases from '@/components/fases/PlantillaFases'
import { useAuth } from '@/context/AuthContext'
import { useSistema } from '@/context/SistemaContext'
import { mensajeError, notificarError } from '@/utils/errores'

/** Tipos de proyecto con su plantilla de fases, y rubricas de calificacion. */
export default function FasesRubricasPage() {
  const { e } = useSistema()
  const [pestana, setPestana] = useState('fases')

  return (
    <>
      <PageHeader icono={Layers} titulo={e('menu.fases')}
        descripcion="Tipos de proyecto con la plantilla de fases que se copia al crear cada proyecto, y rúbricas para calificar." />
      <div className="mb-4 flex gap-1 border-b border-slate-200 dark:border-slate-800" role="tablist">
        {[['fases', `Plantilla de ${e('termino.fase', 'plural').toLowerCase()}`], ['rubricas', e('termino.rubrica', 'plural')]].map(([clave, nombre]) => (
          <button key={clave} type="button" role="tab" aria-selected={pestana === clave} onClick={() => setPestana(clave)}
            className={`-mb-px border-b-2 px-3 py-2 text-xs font-medium ${pestana === clave ? 'border-primario text-primario' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>
            {nombre}
          </button>
        ))}
      </div>
      {pestana === 'fases' ? <PlantillaFases /> : <Rubricas />}
    </>
  )
}

function Rubricas() {
  const { puede } = useAuth()
  const [rubricas, setRubricas] = useState(null)
  const [modal, setModal] = useState({ abierto: false, rubrica: null })
  const [eliminar, setEliminar] = useState(null)
  const [eliminando, setEliminando] = useState(false)

  const [errorCarga, setErrorCarga] = useState(null)
  const cargar = useCallback(() => {
    setErrorCarga(null)
    return api.get('rubricas').then(({ data }) => setRubricas(data.rubricas))
      .catch((err) => setErrorCarga(mensajeError(err, 'No se pudieron cargar las rúbricas.')))
  }, [])
  useEffect(() => {
    cargar()
  }, [cargar])

  const confirmarEliminar = async () => {
    setEliminando(true)
    try {
      const { data } = await api.delete(`rubricas/${eliminar.id}`)
      toast.success(data.message)
      setEliminar(null)
      cargar()
    } catch (error) {
      notificarError(error)
    } finally {
      setEliminando(false)
    }
  }

  if (errorCarga && !rubricas) return <ErrorCarga mensaje={errorCarga} onReintentar={cargar} />
  if (!rubricas) return <Cargando />

  return (
    <>
      {puede('fases', 'crear') && (
        <div className="mb-3 flex justify-end">
          <Boton icono={Plus} onClick={() => setModal({ abierto: true, rubrica: null })}>Nueva rúbrica</Boton>
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {rubricas.map((r) => (
          <Tarjeta key={r.id}>
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{r.nombre}</h2>
                  {r.es_predeterminada && <Insignia tono="primario" icono={Star}>Predeterminada</Insignia>}
                  {!r.activo && <Insignia>Inactiva</Insignia>}
                </div>
                <p className="text-xs text-slate-500">Escala {r.escala_min} a {r.escala_max} · usada en {r.proyectos_count} proyecto(s)</p>
              </div>
              <div className="flex gap-0.5">
                {puede('fases', 'editar') && <BotonIcono icono={Pencil} titulo="Editar" onClick={() => setModal({ abierto: true, rubrica: r })} />}
                {puede('fases', 'eliminar') && !r.es_predeterminada && <BotonIcono icono={Trash2} titulo="Enviar a la Papelera" tono="peligro" onClick={() => setEliminar(r)} />}
              </div>
            </div>
            <table className="w-full text-left text-xs">
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {r.criterios.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-2"><span className="font-medium text-slate-700 dark:text-slate-200">{c.nombre}</span>{c.descripcion && <span className="block text-slate-500">{c.descripcion}</span>}</td>
                    <td className="px-4 py-2 text-right text-slate-600 dark:text-slate-300">{Number(c.peso)} %</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="flex items-center gap-1.5 border-t border-slate-100 px-4 py-2.5 text-xs text-slate-500 dark:border-slate-800">
              <Scale className="size-3.5" /> {r.niveles.map((n) => `${n.nombre} (${Number(n.nota_min)}-${Number(n.nota_max)})`).join(' · ')}
            </p>
          </Tarjeta>
        ))}
      </div>
      <ModalRubrica abierto={modal.abierto} rubrica={modal.rubrica} onCerrar={() => setModal({ abierto: false, rubrica: null })}
        onGuardado={() => { setModal({ abierto: false, rubrica: null }); cargar() }} />
      <ConfirmDialog abierto={!!eliminar} titulo="Enviar rúbrica a la Papelera" tono="peligro" textoConfirmar="Enviar a la Papelera" cargando={eliminando}
        mensaje={`La rúbrica "${eliminar?.nombre}" dejará de estar disponible.`} onConfirmar={confirmarEliminar} onCancelar={() => setEliminar(null)} />
    </>
  )
}
