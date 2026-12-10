import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { ArchiveRestore, ListChecks, Save } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import Campo, { Casilla, claseControl } from '@/components/common/Campo'
import { Aviso } from '@/components/common/Estados'
import Modal from '@/components/common/Modal'
import { datosPapelera, erroresDeCampos, notificarError } from '@/utils/errores'

/** Crear o editar un elemento de catalogo. item = null para crear. */
export default function ModalItemCatalogo({ abierto, catalogo, item, onCerrar, onGuardado }) {
  const [datos, setDatos] = useState({ nombre: '', orden: '', activo: true })
  const [errores, setErrores] = useState({})
  const [papelera, setPapelera] = useState(null)
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (!abierto) return
    setErrores({})
    setPapelera(null)
    setDatos(item ? { nombre: item.nombre, orden: item.orden, activo: item.activo } : { nombre: '', orden: '', activo: true })
  }, [abierto, item])

  const poner = (campo, valor) => {
    setDatos((d) => ({ ...d, [campo]: valor }))
    setErrores((x) => ({ ...x, [campo]: undefined }))
  }

  const guardar = async (ev) => {
    ev.preventDefault()
    setGuardando(true)
    setPapelera(null)
    try {
      const cuerpo = { ...datos, orden: datos.orden === '' ? null : Number(datos.orden) }
      const { data } = item
        ? await api.put(`catalogo-items/${item.id}`, cuerpo)
        : await api.post(`catalogos/${catalogo.id}/items`, cuerpo)
      toast.success(data.message)
      onGuardado()
    } catch (error) {
      setErrores(erroresDeCampos(error))
      if (datosPapelera(error)) setPapelera(error.response.data.message)
      else notificarError(error, 'No se pudo guardar el elemento.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      bloquearCierre={guardando}
      icono={ListChecks}
      tamano="sm"
      titulo={item ? 'Editar elemento' : 'Nuevo elemento'}
      descripcion={catalogo?.nombre}
      pie={
        <>
          <Boton variante="secundario" onClick={onCerrar} disabled={guardando}>Cancelar</Boton>
          <Boton type="submit" form="form-item" cargando={guardando} icono={Save}>Guardar</Boton>
        </>
      }
    >
      <form id="form-item" onSubmit={guardar} noValidate className="space-y-3">
        {papelera && <Aviso tono="aviso" icono={ArchiveRestore}>{papelera}</Aviso>}
        <Campo etiqueta="Nombre" htmlFor="ci-nombre" requerido error={errores.nombre}>
          <input id="ci-nombre" value={datos.nombre} onChange={(ev) => poner('nombre', ev.target.value)} maxLength={120} className={claseControl(errores.nombre)} />
        </Campo>
        <Campo etiqueta="Orden" htmlFor="ci-orden" error={errores.orden} ayuda="Posición en las listas. Vacío: al final.">
          <input id="ci-orden" type="number" min={0} max={9999} value={datos.orden} onChange={(ev) => poner('orden', ev.target.value)} className={claseControl(errores.orden)} />
        </Campo>
        <Casilla id="ci-activo" etiqueta="Activo" descripcion="Si se desactiva, deja de aparecer en las opciones nuevas, pero se conserva en los registros que ya lo usan."
          checked={datos.activo} onChange={(v) => poner('activo', v)} />
        {item?.en_uso > 0 && (
          <Aviso>Este elemento lo usan {item.en_uso} registro(s). Si cambia el nombre, se verá el nuevo nombre en todos ellos.</Aviso>
        )}
      </form>
    </Modal>
  )
}
