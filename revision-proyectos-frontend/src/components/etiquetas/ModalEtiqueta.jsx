import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Save, Tag } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import Campo, { claseControl } from '@/components/common/Campo'
import Modal from '@/components/common/Modal'
import { erroresDeCampos, notificarError } from '@/utils/errores'

export default function ModalEtiqueta({ etiqueta, onCerrar, onGuardado }) {
  const [datos, setDatos] = useState({ singular: '', plural: '', genero: 'm' })
  const [errores, setErrores] = useState({})
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (!etiqueta) return
    setErrores({})
    setDatos({ singular: etiqueta.singular, plural: etiqueta.plural || '', genero: etiqueta.genero })
  }, [etiqueta])

  const poner = (campo, valor) => {
    setDatos((d) => ({ ...d, [campo]: valor }))
    setErrores((x) => ({ ...x, [campo]: undefined }))
  }

  const guardar = async (ev) => {
    ev.preventDefault()
    setGuardando(true)
    try {
      const { data } = await api.put(`etiquetas/${etiqueta.id}`, datos)
      toast.success(data.message)
      onGuardado(data.etiqueta)
    } catch (error) {
      setErrores(erroresDeCampos(error))
      notificarError(error, 'No se pudo guardar la etiqueta.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      abierto={!!etiqueta}
      onCerrar={onCerrar}
      bloquearCierre={guardando}
      icono={Tag}
      titulo="Editar etiqueta"
      descripcion={etiqueta?.descripcion}
      pie={
        <>
          <Boton variante="secundario" onClick={onCerrar} disabled={guardando}>Cancelar</Boton>
          <Boton type="submit" form="form-etiqueta" cargando={guardando} icono={Save}>Guardar</Boton>
        </>
      }
    >
      <form id="form-etiqueta" onSubmit={guardar} noValidate className="space-y-3">
        <p className="rounded-md bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-500 dark:bg-slate-800/60">{etiqueta?.clave}</p>
        <Campo etiqueta="Texto en singular" htmlFor="e-sing" requerido error={errores.singular}
          ayuda={`Valor original: ${etiqueta?.singular_original}`}>
          <input id="e-sing" value={datos.singular} onChange={(ev) => poner('singular', ev.target.value)} maxLength={120} className={claseControl(errores.singular)} />
        </Campo>
        <Campo etiqueta="Texto en plural" htmlFor="e-plur" error={errores.plural}
          ayuda={`Valor original: ${etiqueta?.plural_original || '—'}`}>
          <input id="e-plur" value={datos.plural} onChange={(ev) => poner('plural', ev.target.value)} maxLength={120} className={claseControl(errores.plural)} />
        </Campo>
        <Campo etiqueta="Género" error={errores.genero} ayuda="Se usa para escribir bien los mensajes: el / la, creado / creada.">
          <div className="flex gap-4">
            {[['m', 'Masculino'], ['f', 'Femenino']].map(([valor, texto]) => (
              <label key={valor} className="flex cursor-pointer items-center gap-2 text-xs">
                <input type="radio" name="genero" value={valor} checked={datos.genero === valor}
                  onChange={() => poner('genero', valor)} className="accent-[var(--primario)]" />
                {texto}
              </label>
            ))}
          </div>
        </Campo>
      </form>
    </Modal>
  )
}
