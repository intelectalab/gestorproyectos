import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { Bot, Eraser, FolderKanban, LoaderCircle, MessageCircleQuestion, SendHorizontal, X } from 'lucide-react'
import Respuesta from '@/components/asistente/Tarjetas'
import { useAsistente } from '@/components/asistente/AsistenteContext'
import { useAuth } from '@/context/AuthContext'
import { atajos } from '@/utils/asistenteIntenciones'

/** Atajo de teclado para abrir y cerrar el asistente: Alt+K (no lo usan Chrome, Edge ni Firefox). */
export const ATAJO_TECLADO = 'Alt+K'

const esMovil = () => typeof window !== 'undefined' && window.matchMedia?.('(max-width: 639px)').matches

/** Boton flotante y panel del chat. */
export default function PanelAsistente() {
  const navigate = useNavigate()
  const {
    abierto, alternar, cerrar, mensajes, pensando, perfil, preguntar, elegirOpcion, actualizar, agregarRespuesta, limpiar, proyectoContexto, quitarContexto,
  } = useAsistente()
  const { usuario } = useAuth()
  // Mientras falte aceptar la politica de privacidad (ventana obligatoria) el asistente no se ofrece.
  const bloqueado = !!usuario?.debe_aceptar_politica
  const [texto, setTexto] = useState('')
  const lista = useRef(null)
  const entrada = useRef(null)

  // Alt+K abre o cierra; Escape cierra si ninguna ventana usa la tecla.
  useEffect(() => {
    const alTecla = (ev) => {
      if (bloqueado) return
      if (ev.altKey && !ev.ctrlKey && !ev.metaKey && ev.code === 'KeyK') {
        ev.preventDefault()
        alternar()
      } else if (ev.key === 'Escape' && abierto && !ev.defaultPrevented && !document.querySelector('[role="dialog"]')) {
        cerrar()
      }
    }
    document.addEventListener('keydown', alTecla)
    return () => document.removeEventListener('keydown', alTecla)
  }, [abierto, alternar, cerrar, bloqueado])

  useEffect(() => {
    if (abierto) setTimeout(() => entrada.current?.focus(), 50)
  }, [abierto])

  // Baja al ultimo mensaje.
  useEffect(() => {
    if (abierto && lista.current) lista.current.scrollTop = lista.current.scrollHeight
  }, [mensajes, pensando, abierto])

  const enviar = (valor) => {
    if (pensando) return
    const t = (valor ?? texto).trim()
    if (!t) return
    setTexto('')
    preguntar(t)
  }

  // En el celular el panel ocupa toda la pantalla: al ir a otra pantalla se pliega (el historial se conserva).
  const alNavegar = () => {
    if (esMovil()) cerrar()
  }

  const responderIr = (m, si) => {
    actualizar(m.id, { respondido: si ? 'si' : 'no' })
    if (si && m.ruta) {
      navigate(m.ruta)
      alNavegar()
    }
  }

  if (bloqueado) return null

  return (
    <>
      {!abierto && (
        <button type="button" onClick={alternar} title={`Asistente (${ATAJO_TECLADO})`} aria-label={`Abrir el asistente (${ATAJO_TECLADO})`}
          className="fixed bottom-4 right-4 z-30 flex size-12 items-center justify-center rounded-full bg-primario text-white shadow-lg transition-transform hover:scale-105 hover:bg-primario-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primario dark:text-slate-950">
          <MessageCircleQuestion className="size-6" />
        </button>
      )}

      {abierto && (
        <section role="complementary" aria-label="Asistente"
          className="fixed inset-0 z-40 flex flex-col bg-slate-50 sm:inset-auto sm:bottom-4 sm:right-4 sm:h-[min(640px,calc(100dvh-5rem))] sm:w-[420px] sm:rounded-2xl sm:border sm:border-slate-200 sm:shadow-2xl dark:bg-slate-950 dark:sm:border-slate-700">
          <header className="flex items-center gap-2 border-b border-slate-200 bg-white px-3 py-2.5 sm:rounded-t-2xl dark:border-slate-800 dark:bg-slate-900">
            <span className="flex size-8 items-center justify-center rounded-full bg-primario-suave text-primario"><Bot className="size-4.5" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-slate-800 dark:text-slate-100">Asistente</span>
              <span className="block text-[11px] text-slate-500">Responde con los datos del sistema · {ATAJO_TECLADO}</span>
            </span>
            {mensajes.length > 0 && (
              <button type="button" onClick={limpiar} title="Borrar la conversación" aria-label="Borrar la conversación"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-100"><Eraser className="size-4" /></button>
            )}
            <button type="button" onClick={cerrar} title="Cerrar (Escape)" aria-label="Cerrar el asistente"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-100"><X className="size-4" /></button>
          </header>

          {proyectoContexto && (
            <div className="flex items-center gap-2 border-b border-slate-200 bg-primario-suave px-3 py-1.5 text-[11px] text-slate-700 dark:border-slate-800 dark:text-slate-200">
              <FolderKanban className="size-3.5 shrink-0 text-primario" />
              <span className="min-w-0 flex-1 truncate">Preguntas sobre <strong>{proyectoContexto.codigo}</strong> {proyectoContexto.titulo}</span>
              <button type="button" onClick={quitarContexto} className="font-medium text-primario hover:underline">Quitar</button>
            </div>
          )}

          <div ref={lista} className="flex-1 space-y-3 overflow-y-auto px-3 py-3" aria-live="polite">
            {mensajes.length === 0 && (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-3 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                <p className="font-semibold text-slate-800 dark:text-slate-100">Hola, ¿en qué le ayudo?</p>
                <p className="mt-1">Pregunte por sus pendientes, un proyecto por su código o cómo hacer algo en el sistema.</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {atajos(perfil).map((a) => (
                    <button key={a} type="button" onClick={() => enviar(a)}
                      className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-slate-700 hover:border-primario hover:text-primario dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">{a}</button>
                  ))}
                </div>
              </div>
            )}
            {mensajes.map((m) => (m.autor === 'usuario'
              ? <div key={m.id} className="flex justify-end"><p className="max-w-[85%] rounded-2xl rounded-br-sm bg-primario px-3 py-2 text-xs text-white dark:text-slate-950">{m.texto}</p></div>
              : (
                <div key={m.id} className="flex">
                  <Respuesta m={m} onPreguntar={enviar} onElegir={elegirOpcion} onIr={responderIr} alNavegar={alNavegar}
                    onGuia={(g) => agregarRespuesta({ tipo: 'guia', guia: g.id })} />
                </div>
              )))}
            {pensando && (
              <p className="flex items-center gap-2 text-xs text-slate-500"><LoaderCircle className="size-4 animate-spin text-primario" />Buscando en el sistema...</p>
            )}
          </div>

          <form className="flex items-end gap-2 border-t border-slate-200 bg-white p-2.5 sm:rounded-b-2xl dark:border-slate-800 dark:bg-slate-900"
            onSubmit={(ev) => { ev.preventDefault(); enviar() }}>
            <label htmlFor="asistente-pregunta" className="sr-only">Escriba su pregunta</label>
            <textarea id="asistente-pregunta" ref={entrada} rows={1} maxLength={300} value={texto} onChange={(ev) => setTexto(ev.target.value)}
              onKeyDown={(ev) => { if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); enviar() } }}
              placeholder="Escriba su pregunta, por ejemplo: ¿Qué vence esta semana?"
              className="max-h-28 min-h-9 flex-1 resize-none rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-primario dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" />
            <button type="submit" disabled={pensando || !texto.trim()} aria-label="Enviar pregunta"
              className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primario text-white hover:bg-primario-hover disabled:opacity-50 dark:text-slate-950">
              <SendHorizontal className="size-4" />
            </button>
          </form>
        </section>
      )}
    </>
  )
}
