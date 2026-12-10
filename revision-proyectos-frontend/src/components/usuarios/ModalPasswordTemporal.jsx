import { useState } from 'react'
import { Check, Copy, KeyRound } from 'lucide-react'
import Boton from '@/components/common/Boton'
import { Aviso } from '@/components/common/Estados'
import Modal from '@/components/common/Modal'

/** Muestra una sola vez la contrasena temporal generada. */
export default function ModalPasswordTemporal({ datos, onCerrar }) {
  const [copiado, setCopiado] = useState(false)

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(datos.password)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2000)
    } catch {
      setCopiado(false)
    }
  }

  return (
    <Modal
      abierto={!!datos}
      onCerrar={onCerrar}
      icono={KeyRound}
      tamano="sm"
      titulo="Contraseña temporal"
      descripcion={datos?.nombre}
      pie={<Boton onClick={onCerrar}>Entendido</Boton>}
    >
      <p className="text-xs text-slate-600 dark:text-slate-300">
        Entregue estos datos a la persona. Al ingresar, el sistema le pedirá cambiar la contraseña.
      </p>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-800/60">
        <dt className="text-slate-500">Usuario</dt>
        <dd className="font-mono text-slate-800 dark:text-slate-100">{datos?.username}</dd>
        <dt className="text-slate-500">Contraseña</dt>
        <dd className="flex items-center gap-2 font-mono text-slate-800 dark:text-slate-100">
          {datos?.password}
          <button type="button" onClick={copiar} title="Copiar contraseña" aria-label="Copiar contraseña"
            className="rounded p-1 text-slate-400 hover:bg-white hover:text-primario dark:hover:bg-slate-700">
            {copiado ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
          </button>
        </dd>
      </dl>
      <Aviso tono="aviso" className="mt-3">Esta contraseña no se volverá a mostrar.</Aviso>
    </Modal>
  )
}
