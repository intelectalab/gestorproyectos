import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Info, Save } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import { Casilla } from '@/components/common/Campo'
import { Aviso, Cargando, ErrorCarga } from '@/components/common/Estados'
import { useSistema } from '@/context/SistemaContext'
import { mensajeError, notificarError } from '@/utils/errores'

/** Modulos opcionales: se encienden o apagan sin perder datos. Se guardan aparte del resto de la configuracion. */
export default function PestanaModulos({ editable }) {
  const { recargar } = useSistema()
  const [modulos, setModulos] = useState(null)
  const [original, setOriginal] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [errorCarga, setErrorCarga] = useState(null)

  const cargar = useCallback(async () => {
    setErrorCarga(null)
    try {
      const { data } = await api.get('configuracion/modulos')
      setModulos(data.modulos)
      setOriginal(JSON.stringify(data.modulos))
    } catch (error) {
      setErrorCarga(mensajeError(error, 'No se pudieron cargar los módulos.'))
    }
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  if (errorCarga && !modulos) return <ErrorCarga mensaje={errorCarga} onReintentar={cargar} />
  if (!modulos) return <Cargando />

  const guardar = async () => {
    setGuardando(true)
    try {
      const { data } = await api.put('configuracion/modulos', { modulos: Object.fromEntries(modulos.map((m) => [m.clave, m.activo])) })
      toast.success(data.message)
      await Promise.all([cargar(), recargar()])
    } catch (error) {
      notificarError(error, 'No se pudieron guardar los módulos.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="space-y-4">
      <Aviso icono={Info}>
        Al apagar un módulo se ocultan sus opciones y campos, pero no se borra ningún dato: al encenderlo de nuevo todo vuelve a aparecer.
      </Aviso>
      <div className="grid gap-3 sm:grid-cols-2">
        {modulos.map((m) => (
          <div key={m.clave} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
            <Casilla id={`mod-${m.clave}`} etiqueta={m.nombre} descripcion={m.descripcion} checked={m.activo} disabled={!editable}
              onChange={(v) => setModulos((lista) => lista.map((x) => (x.clave === m.clave ? { ...x, activo: v } : x)))} />
          </div>
        ))}
      </div>
      {editable && (
        <div className="flex justify-end">
          <Boton icono={Save} cargando={guardando} disabled={JSON.stringify(modulos) === original} onClick={guardar}>Guardar módulos</Boton>
        </div>
      )}
    </div>
  )
}
