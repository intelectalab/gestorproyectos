import { useState } from 'react'
import { RefreshCw, WifiOff } from 'lucide-react'
import { Cargando } from '@/components/common/Estados'
import { useSistema } from '@/context/SistemaContext'

/**
 * Espera la configuracion publica del sistema. Si el servidor no responde,
 * muestra un aviso amigable con opcion de reintentar.
 */
export default function ArranqueSistema({ children }) {
  const { listo, error, recargar } = useSistema()
  const [reintentando, setReintentando] = useState(false)

  if (listo) return children

  if (!error) return <Cargando texto="Cargando el sistema..." className="min-h-dvh" />

  const reintentar = async () => {
    setReintentando(true)
    await recargar()
    setReintentando(false)
  }

  return (
    <div className="flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-slate-900">
        <span className="mx-auto mb-3 flex size-11 items-center justify-center rounded-full bg-amber-50 text-amber-600 dark:bg-amber-950/40">
          <WifiOff className="size-5" />
        </span>
        <h1 className="text-sm font-semibold text-slate-800 dark:text-slate-100">No pudimos conectar con el sistema</h1>
        <p className="mt-1 text-xs text-slate-500">{error}</p>
        <button
          type="button"
          onClick={reintentar}
          disabled={reintentando}
          className="mt-4 inline-flex h-9 items-center gap-2 rounded-lg bg-primario px-3.5 text-xs font-medium text-white disabled:opacity-60 dark:text-slate-950"
        >
          <RefreshCw className={`size-4 ${reintentando ? 'animate-spin' : ''}`} /> Reintentar
        </button>
      </div>
    </div>
  )
}
