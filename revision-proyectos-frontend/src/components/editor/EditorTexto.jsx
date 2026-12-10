import { lazy, Suspense } from 'react'

const EditorTiptap = lazy(() => import('@/components/editor/EditorTiptap'))

/**
 * Editor de texto enriquecido. valor/onChange trabajan con HTML; el servidor
 * lo limpia antes de guardarlo (solo deja etiquetas permitidas).
 */
export default function EditorTexto(props) {
  return (
    <Suspense fallback={<div className="h-28 animate-pulse rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/40" aria-label="Cargando editor" />}>
      <EditorTiptap {...props} />
    </Suspense>
  )
}

/** true si el HTML del editor no tiene texto ni imagenes. */
// eslint-disable-next-line react-refresh/only-export-components
export function htmlVacio(html) {
  if (!html) return true
  if (/<img\s/i.test(html)) return false
  return html.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim() === ''
}
