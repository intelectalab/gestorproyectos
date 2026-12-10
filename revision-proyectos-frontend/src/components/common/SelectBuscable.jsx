import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Search, X } from 'lucide-react'

function normalizar(texto) {
  return String(texto ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/**
 * Selector con busqueda. opciones: [{ valor, etiqueta, detalle? }].
 * multiple = true: valor es un arreglo.
 */
export default function SelectBuscable({
  opciones = [], valor, onChange, placeholder = 'Seleccione', multiple = false, deshabilitado = false,
  error = false, permitirVacio = false, textoVacio = 'Sin resultados', id, limite = 100,
}) {
  const [abierto, setAbierto] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const contenedor = useRef(null)
  const buscador = useRef(null)
  const idLista = useId()

  const seleccionados = useMemo(() => (multiple ? (valor || []) : valor === null || valor === undefined || valor === '' ? [] : [valor]), [valor, multiple])

  const filtradas = useMemo(() => {
    const q = normalizar(busqueda)
    return q ? opciones.filter((o) => normalizar(`${o.etiqueta} ${o.detalle ?? ''}`).includes(q)) : opciones
  }, [opciones, busqueda])

  useEffect(() => {
    if (!abierto) return
    const alClic = (e) => {
      if (!contenedor.current?.contains(e.target)) setAbierto(false)
    }
    document.addEventListener('mousedown', alClic)
    buscador.current?.focus()
    return () => document.removeEventListener('mousedown', alClic)
  }, [abierto])

  const elegir = (opcion) => {
    if (multiple) {
      const existe = seleccionados.some((v) => String(v) === String(opcion.valor))
      onChange(existe ? seleccionados.filter((v) => String(v) !== String(opcion.valor)) : [...seleccionados, opcion.valor])
    } else {
      onChange(opcion.valor)
      setAbierto(false)
      setBusqueda('')
    }
  }

  const etiquetaDe = (v) => opciones.find((o) => String(o.valor) === String(v))?.etiqueta ?? v
  const detalleDe = (v) => opciones.find((o) => String(o.valor) === String(v))?.detalle

  return (
    <div ref={contenedor} className="relative">
      <button
        id={id}
        type="button"
        disabled={deshabilitado}
        aria-haspopup="listbox"
        aria-expanded={abierto}
        aria-controls={idLista}
        onClick={() => setAbierto((a) => !a)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && abierto) {
            e.preventDefault()
            setAbierto(false)
          }
        }}
        className={`flex min-h-9.5 w-full items-center gap-2 rounded-xl border bg-white px-3 py-1.5 text-left text-xs shadow-2xs transition-all
          focus:outline-none focus:ring-4 disabled:cursor-not-allowed disabled:bg-slate-100 dark:bg-slate-900 dark:disabled:bg-slate-800
          ${error ? 'border-red-400 focus:border-red-500 focus:ring-red-500/15' : 'border-slate-200/90 hover:border-slate-300 focus:border-primario focus:ring-primario/15 dark:border-slate-700/80'}`}
      >
        <span className="flex min-w-0 flex-1 flex-wrap gap-1">
          {seleccionados.length === 0 && <span className="text-slate-400">{placeholder}</span>}
          {!multiple && seleccionados.length > 0 && (
            <span className="truncate text-slate-800 dark:text-slate-100">
              {etiquetaDe(seleccionados[0])}
              {detalleDe(seleccionados[0]) && <span className="text-slate-400"> · {detalleDe(seleccionados[0])}</span>}
            </span>
          )}
          {multiple && seleccionados.map((v) => (
            <span key={v} className="inline-flex items-center gap-1 rounded-md border border-primario-borde bg-primario-suave/80 px-2 py-0.5 text-xs font-medium text-primario">
              {etiquetaDe(v)}
              <X
                className="size-3 cursor-pointer opacity-70 hover:opacity-100"
                aria-label={`Quitar ${etiquetaDe(v)}`}
                onClick={(e) => {
                  e.stopPropagation()
                  onChange(seleccionados.filter((x) => String(x) !== String(v)))
                }}
              />
            </span>
          ))}
        </span>
        {!multiple && permitirVacio && seleccionados.length > 0 && !deshabilitado && (
          <X
            className="size-3.5 shrink-0 text-slate-400 hover:text-slate-600"
            aria-label="Limpiar selección"
            onClick={(e) => {
              e.stopPropagation()
              onChange('')
            }}
          />
        )}
        <ChevronDown className="size-4 shrink-0 text-slate-400" />
      </button>

      {abierto && (
        <div className="absolute z-40 mt-1.5 w-full min-w-48 rounded-2xl border border-slate-200/90 bg-white/95 p-1 shadow-xl shadow-slate-900/10 backdrop-blur-sm dark:border-slate-700/80 dark:bg-slate-900/95 dark:shadow-black/50">
          <div className="flex items-center gap-2 border-b border-slate-100 px-2.5 py-1 dark:border-slate-800">
            <Search className="size-3.5 text-slate-400" />
            <input
              ref={buscador}
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  // Cierra solo la lista, no el modal que la contiene.
                  e.preventDefault()
                  setAbierto(false)
                }
                if (e.key === 'Enter' && filtradas[0]) {
                  e.preventDefault()
                  elegir(filtradas[0])
                }
              }}
              placeholder="Buscar..."
              aria-label="Buscar opción"
              className="h-8 w-full bg-transparent text-xs outline-none placeholder:text-slate-400 text-slate-800 dark:text-slate-100"
            />
          </div>
          <ul id={idLista} role="listbox" aria-multiselectable={multiple} className="max-h-56 overflow-y-auto p-1">
            {filtradas.length === 0 && <li className="px-3 py-2 text-xs text-slate-400">{textoVacio}</li>}
            {/* Listas largas (distritos): se muestran los primeros y se pide escribir para filtrar. */}
            {filtradas.slice(0, limite).map((o) => {
              const activo = seleccionados.some((v) => String(v) === String(o.valor))
              return (
                <li key={o.valor} role="option" aria-selected={activo}>
                  <button
                    type="button"
                    onClick={() => elegir(o)}
                    className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-slate-100/80 dark:hover:bg-slate-800/80
                      ${activo ? 'bg-primario-suave/50 font-semibold text-primario dark:bg-primario-suave/20' : 'text-slate-700 dark:text-slate-200'}`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{o.etiqueta}</span>
                      {o.detalle && <span className="block truncate text-slate-400 text-[11px]">{o.detalle}</span>}
                    </span>
                    {activo && <Check className="size-3.5 shrink-0 text-primario" />}
                  </button>
                </li>
              )
            })}
            {filtradas.length > limite && (
              <li className="px-3 py-2 text-xs text-slate-400">
                Hay {filtradas.length - limite} opciones más. Escriba para filtrar.
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  )
}
