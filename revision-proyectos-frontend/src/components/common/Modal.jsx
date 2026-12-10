import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

const ANCHOS = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' }

/**
 * Ventana modal. Se cierra con Escape o con el boton X (no al hacer clic fuera,
 * para no perder datos de un formulario a medio llenar).
 */
export default function Modal({ abierto, onCerrar, titulo, descripcion, icono: Icono, tamano = 'md', pie, children, bloquearCierre = false }) {
  const panel = useRef(null)
  // Referencias para que el efecto no se repita en cada render (perderia el foco de los campos).
  const cerrar = useRef(onCerrar)
  const bloqueado = useRef(bloquearCierre)
  cerrar.current = onCerrar
  bloqueado.current = bloquearCierre

  useEffect(() => {
    if (!abierto) return
    const alPresionar = (e) => {
      // defaultPrevented: un control interno (lista desplegable) ya uso la tecla Escape.
      if (e.key === 'Escape' && !e.defaultPrevented && !bloqueado.current) cerrar.current?.()
    }
    document.addEventListener('keydown', alPresionar)
    const overflowPrevio = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panel.current?.focus()
    return () => {
      document.removeEventListener('keydown', alPresionar)
      document.body.style.overflow = overflowPrevio
    }
  }, [abierto])

  if (!abierto) return null

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:items-center sm:p-4 transition-all">
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        className={`flex max-h-[92vh] w-full flex-col rounded-t-2xl border border-slate-200/90 bg-white shadow-2xl outline-none
          sm:rounded-2xl dark:border-slate-800 dark:bg-slate-900 ${ANCHOS[tamano]}`}
      >
        <div className="flex items-start gap-3.5 border-b border-slate-100 px-5 py-4 dark:border-slate-800/80">
          {Icono && (
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primario-suave text-primario shadow-2xs">
              <Icono className="size-4.5" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">{titulo}</h2>
            {descripcion && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{descripcion}</p>}
          </div>
          {!bloquearCierre && (
            <button
              type="button"
              onClick={onCerrar}
              aria-label="Cerrar"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {pie && (
          <div className="flex flex-wrap justify-end gap-2.5 border-t border-slate-100 bg-slate-50/50 px-5 py-3.5 rounded-b-2xl dark:border-slate-800/80 dark:bg-slate-900/50">{pie}</div>
        )}
      </div>
    </div>,
    document.body,
  )
}
