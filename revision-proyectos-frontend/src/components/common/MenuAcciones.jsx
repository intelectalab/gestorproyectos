import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { MoreVertical } from 'lucide-react'

/** Quita los separadores al inicio, al final y repetidos (pueden quedar al ocultar acciones). */
function limpiarSeparadores(items) {
  const resultado = []
  for (const it of items) {
    if (it.separador && (resultado.length === 0 || resultado[resultado.length - 1].separador)) continue
    resultado.push(it)
  }
  while (resultado.length && resultado[resultado.length - 1].separador) resultado.pop()
  return resultado
}

/**
 * Menu desplegable de acciones moderno (3 puntos verticales con menu flotante).
 * Utiliza portal para no ser recortado por tablas o tarjetas con overflow: hidden.
 * Se maneja con teclado: flechas, Inicio/Fin, Escape o Tab para cerrar.
 *
 * @param {Array} items - Lista de acciones:
 *   [
 *     {
 *       etiqueta: 'Restaurar registro',
 *       icono: ArchiveRestore,
 *       colorIcono: 'text-emerald-600 dark:text-emerald-400',
 *       onClick: () => ...
 *     },
 *     { separador: true },
 *     {
 *       etiqueta: 'Eliminar permanentemente',
 *       icono: Trash2,
 *       peligro: true,
 *       onClick: () => ...
 *     }
 *   ]
 * @param {string} [alineacion='derecha'] - 'derecha' | 'izquierda'
 */
export default function MenuAcciones({
  items = [],
  alineacion = 'derecha',
  botonClassName = '',
  titulo = 'Acciones',
}) {
  const [abierto, setAbierto] = useState(false)
  const [posicion, setPosicion] = useState({ top: 0, left: 0 })
  const botonRef = useRef(null)
  const menuRef = useRef(null)
  const idMenu = useId()

  const itemsVisibles = limpiarSeparadores(items.filter((it) => !it.oculto))
  const acciones = itemsVisibles.filter((it) => !it.separador).length
  const separadores = itemsVisibles.length - acciones

  const actualizarPosicion = useCallback(() => {
    if (!botonRef.current) return
    const rect = botonRef.current.getBoundingClientRect()
    const anchoMenu = 210 // ancho estimado
    const altoMenu = acciones * 36 + separadores * 9 + 14

    // Posición vertical (abrir hacia abajo o hacia arriba si no hay espacio)
    const espacioAbajo = window.innerHeight - rect.bottom
    const abrirArriba = espacioAbajo < altoMenu && rect.top > altoMenu
    const top = abrirArriba ? rect.top - altoMenu - 4 : rect.bottom + 6

    // Posición horizontal
    let left
    if (alineacion === 'derecha') {
      left = rect.right - anchoMenu
    } else {
      left = rect.left
    }

    // Ajustar a los bordes de la pantalla
    left = Math.max(8, Math.min(left, window.innerWidth - anchoMenu - 8))

    setPosicion({ top, left })
  }, [alineacion, acciones, separadores])

  /** Botones habilitados del menu, en orden. */
  const opciones = () => [...(menuRef.current?.querySelectorAll('[role="menuitem"]:not(:disabled)') || [])]

  const cerrar = useCallback((devolverFoco = false) => {
    setAbierto(false)
    if (devolverFoco) botonRef.current?.focus()
  }, [])

  const alternar = (e) => {
    e.stopPropagation()
    if (!abierto) {
      actualizarPosicion()
      setAbierto(true)
    } else {
      setAbierto(false)
    }
  }

  // Abrir con flecha abajo o arriba desde el boton, como un menu nativo.
  const teclaEnBoton = (e) => {
    if (!abierto && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault()
      actualizarPosicion()
      setAbierto(true)
    }
  }

  // Al abrir, el foco pasa a la primera accion.
  useEffect(() => {
    if (abierto) opciones()[0]?.focus()
  }, [abierto])

  useEffect(() => {
    if (!abierto) return

    const manejarClickFuera = (e) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target) &&
        botonRef.current &&
        !botonRef.current.contains(e.target)
      ) {
        cerrar()
      }
    }

    const manejarTecla = (e) => {
      if (e.key === 'Escape') {
        // Que el Escape no cierre tambien un modal que este debajo.
        e.preventDefault()
        cerrar(true)
      }
    }

    const manejarScroll = () => {
      actualizarPosicion()
    }

    document.addEventListener('mousedown', manejarClickFuera)
    document.addEventListener('keydown', manejarTecla)
    window.addEventListener('scroll', manejarScroll, true)
    window.addEventListener('resize', manejarScroll)

    return () => {
      document.removeEventListener('mousedown', manejarClickFuera)
      document.removeEventListener('keydown', manejarTecla)
      window.removeEventListener('scroll', manejarScroll, true)
      window.removeEventListener('resize', manejarScroll)
    }
  }, [abierto, cerrar, actualizarPosicion])

  const navegar = (e) => {
    const lista = opciones()
    if (lista.length === 0) return
    const actual = lista.indexOf(document.activeElement)
    let siguiente = null
    if (e.key === 'ArrowDown') siguiente = actual < 0 ? 0 : (actual + 1) % lista.length
    else if (e.key === 'ArrowUp') siguiente = actual < 0 ? lista.length - 1 : (actual - 1 + lista.length) % lista.length
    else if (e.key === 'Home') siguiente = 0
    else if (e.key === 'End') siguiente = lista.length - 1
    else if (e.key === 'Tab') {
      // El menu esta al final de la pagina (portal): Tab lo cierra y vuelve al boton.
      e.preventDefault()
      cerrar(true)
      return
    }
    if (siguiente !== null) {
      e.preventDefault()
      lista[siguiente].focus()
    }
  }

  if (itemsVisibles.length === 0) return null

  return (
    <div className="relative inline-block text-left">
      <button
        ref={botonRef}
        type="button"
        onClick={alternar}
        onKeyDown={teclaEnBoton}
        title={titulo}
        aria-label={titulo}
        aria-haspopup="menu"
        aria-expanded={abierto}
        aria-controls={abierto ? idMenu : undefined}
        className={`inline-flex size-8 items-center justify-center rounded-xl border border-slate-200/90 bg-slate-50/80 text-slate-600 transition-all hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700/80 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-700 dark:hover:text-white ${
          abierto
            ? 'border-primario ring-2 ring-primario/30 bg-white dark:bg-slate-800 text-primario dark:text-primario'
            : ''
        } ${botonClassName}`}
      >
        <MoreVertical className="size-4" />
      </button>

      {abierto &&
        createPortal(
          <div
            ref={menuRef}
            id={idMenu}
            role="menu"
            aria-label={titulo}
            onKeyDown={navegar}
            style={{
              position: 'fixed',
              top: `${posicion.top}px`,
              left: `${posicion.left}px`,
              width: '210px',
              zIndex: 9999,
            }}
            className="rounded-2xl border border-slate-200/90 bg-white/95 p-1.5 shadow-xl shadow-slate-900/10 backdrop-blur-sm dark:border-slate-700/80 dark:bg-slate-800/95 dark:shadow-black/50"
          >
            {itemsVisibles.map((item, idx) => {
              if (item.separador) {
                return (
                  <hr
                    key={idx}
                    role="separator"
                    className="my-1 border-slate-100 dark:border-slate-700/60"
                  />
                )
              }

              const Icono = item.icono
              const esPeligro = item.peligro

              return (
                <button
                  key={idx}
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  disabled={item.deshabilitado}
                  onClick={(e) => {
                    e.stopPropagation()
                    cerrar(true)
                    item.onClick?.()
                  }}
                  className={`group flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium outline-none transition-all focus-visible:ring-2 focus-visible:ring-primario/40 ${
                    esPeligro
                      ? 'text-rose-600 hover:bg-rose-50 focus:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40 dark:focus:bg-rose-950/40'
                      : 'text-slate-700 hover:bg-slate-100/80 hover:text-slate-900 focus:bg-slate-100/80 dark:text-slate-200 dark:hover:bg-slate-700/60 dark:hover:text-white dark:focus:bg-slate-700/60'
                  } ${item.deshabilitado ? 'opacity-40 cursor-not-allowed' : ''}`}
                >
                  {Icono && (
                    <Icono
                      aria-hidden="true"
                      className={`size-4 shrink-0 transition-transform group-hover:scale-110 ${
                        esPeligro
                          ? 'text-rose-600 dark:text-rose-400'
                          : item.colorIcono ||
                            'text-slate-500 group-hover:text-primario dark:text-slate-400'
                      }`}
                    />
                  )}
                  <span className="truncate">{item.etiqueta}</span>
                </button>
              )
            })}
          </div>,
          document.body
        )}
    </div>
  )
}
