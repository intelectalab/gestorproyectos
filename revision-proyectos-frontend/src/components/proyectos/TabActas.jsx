import { useCallback, useEffect, useState } from 'react'
import { MapPin, NotebookPen, Plus } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import { Cargando, EstadoVacio, Tarjeta } from '@/components/common/Estados'
import { ModalActa, ModalVerActa } from '@/components/actas/ModalesActa'
import TablaActas from '@/components/actas/TablaActas'
import { useSistema } from '@/context/SistemaContext'
import { notificarError } from '@/utils/errores'

/** Pestana "Actas" del proyecto. */
export default function TabActas({ proyectoId, onCambio }) {
  const { e } = useSistema()
  const [datos, setDatos] = useState(null)
  const [nueva, setNueva] = useState(null)
  const [ver, setVer] = useState(null)

  const cargar = useCallback(async () => {
    try {
      const { data } = await api.get(`proyectos/${proyectoId}/actas`)
      setDatos(data)
    } catch (error) {
      notificarError(error)
      setDatos(false)
    }
  }, [proyectoId])

  useEffect(() => {
    cargar()
  }, [cargar])

  if (datos === null) return <Cargando />
  if (datos === false) return <EstadoVacio titulo="No se pudieron cargar las actas" />

  return (
    <Tarjeta>
      <div className="flex flex-col gap-2 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
        <div>
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{e('termino.acta', 'plural')} de reunión de monitoreo{datos.visitas_activo ? ` y ${e('modulo.visitas', 'plural').toLowerCase()}` : ''}</h2>
          <p className="text-xs text-slate-500">La lectura de cada participante la marca el {e('rol.jefe').toLowerCase()} cuando la confirma.</p>
        </div>
        {datos.permisos.registrar && (
          <div className="flex flex-wrap gap-2">
            {datos.visitas_activo && <Boton tamano="sm" variante="secundario" icono={MapPin} onClick={() => setNueva('visita')}>Registrar {e('modulo.visitas').toLowerCase()}</Boton>}
            <Boton tamano="sm" icono={Plus} onClick={() => setNueva('reunion')}>Registrar {e('termino.acta').toLowerCase()}</Boton>
          </div>
        )}
      </div>
      {datos.actas.length === 0 ? (
        <EstadoVacio icono={NotebookPen} titulo={`Sin ${e('termino.acta', 'plural').toLowerCase()}`}
          descripcion={datos.permisos.registrar ? 'Registre el acta después de cada reunión con la entidad o el equipo.' : 'Aún no se registraron actas.'} />
      ) : <TablaActas actas={datos.actas} onAbrir={(a) => setVer(a.id)} />}

      <ModalActa abierto={!!nueva} proyectoId={proyectoId} opciones={datos} tipo={nueva || 'reunion'} onCerrar={() => setNueva(null)}
        onGuardado={(id) => { setNueva(null); cargar(); onCambio?.(); if (id) setVer(id) }} />
      <ModalVerActa abierto={!!ver} actaId={ver} onCerrar={() => setVer(null)} onCambio={() => { cargar(); onCambio?.() }} />
    </Tarjeta>
  )
}
