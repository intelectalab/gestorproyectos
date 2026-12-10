import { Component } from 'react'
import { RefreshCw, ServerCrash } from 'lucide-react'

/**
 * Atrapa errores de pantalla para no dejar la pagina en blanco.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('Error de pantalla:', error, info?.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children

    return (
      <div className="flex min-h-[60vh] items-center justify-center p-4">
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-slate-900">
          <span className="mx-auto mb-3 flex size-11 items-center justify-center rounded-full bg-red-50 text-red-600 dark:bg-red-950/40">
            <ServerCrash className="size-5" />
          </span>
          <h1 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Algo salió mal en esta pantalla</h1>
          <p className="mt-1 text-xs text-slate-500">
            Ocurrió un error inesperado al mostrar la información. Sus datos guardados no se perdieron.
            Recargue la página; si el problema continúa, comuníquese con el administrador.
          </p>
          {import.meta.env.DEV && (
            <pre className="mt-3 max-h-32 overflow-auto rounded-md bg-slate-50 p-2 text-left text-xs text-red-600 dark:bg-slate-950">
              {String(this.state.error?.message || this.state.error)}
            </pre>
          )}
          <div className="mt-4 flex justify-center gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-primario px-3.5 text-xs font-medium text-white dark:text-slate-950"
            >
              <RefreshCw className="size-4" /> Recargar página
            </button>
            <a
              href="/panel"
              className="inline-flex h-9 items-center rounded-lg border border-slate-200 px-3.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              Ir al inicio
            </a>
          </div>
        </div>
      </div>
    )
  }
}
