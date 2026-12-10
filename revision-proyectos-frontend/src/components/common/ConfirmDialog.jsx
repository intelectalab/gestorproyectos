import { TriangleAlert, Info } from 'lucide-react'
import Modal from '@/components/common/Modal'
import Boton from '@/components/common/Boton'

/** Confirmacion antes de una accion. tono: 'peligro' | 'normal'. */
export default function ConfirmDialog({
  abierto, titulo, mensaje, textoConfirmar = 'Confirmar', tono = 'normal', cargando = false, onConfirmar, onCancelar,
}) {
  return (
    <Modal
      abierto={abierto}
      onCerrar={onCancelar}
      titulo={titulo}
      icono={tono === 'peligro' ? TriangleAlert : Info}
      tamano="sm"
      bloquearCierre={cargando}
      pie={
        <>
          <Boton variante="secundario" onClick={onCancelar} disabled={cargando}>Cancelar</Boton>
          <Boton variante={tono === 'peligro' ? 'peligro' : 'primario'} onClick={onConfirmar} cargando={cargando}>
            {textoConfirmar}
          </Boton>
        </>
      }
    >
      <div className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">{mensaje}</div>
    </Modal>
  )
}
