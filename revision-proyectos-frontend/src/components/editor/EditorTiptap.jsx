import { useEffect, useRef } from 'react'
import { EditorContent, useEditor, useEditorState } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import { TableKit } from '@tiptap/extension-table'
import toast from 'react-hot-toast'
import {
  Bold, Heading3, ImagePlus, Italic, Link2, List, ListOrdered, Quote, Redo2, Strikethrough, Table2, Underline, Undo2, Unlink,
} from 'lucide-react'

/** Imagen pegada dentro del texto: hasta 1 MB (las imagenes grandes van como adjunto). */
const MAX_IMAGEN = 1024 * 1024
const TIPOS_IMAGEN = ['image/png', 'image/jpeg', 'image/gif', 'image/webp']

function BotonHerramienta({ icono: Icono, titulo, activo, onClick, disabled }) {
  return (
    <button
      type="button"
      title={titulo}
      aria-label={titulo}
      aria-pressed={activo}
      disabled={disabled}
      onMouseDown={(ev) => ev.preventDefault()}
      onClick={onClick}
      className={`inline-flex size-7 items-center justify-center rounded-md transition-colors disabled:opacity-40
        ${activo ? 'bg-primario-suave text-primario' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200'}`}
    >
      <Icono className="size-4" />
    </button>
  )
}

/**
 * Editor TipTap. No se importa directo: se carga bajo demanda desde EditorTexto
 * para no sumar su peso a la carga inicial de la aplicacion.
 */
export default function EditorTiptap({ valor = '', onChange, placeholder = 'Escriba aquí...', error, deshabilitado = false, alto = 'min-h-28', etiqueta = 'Texto' }) {
  const entradaImagen = useRef(null)
  const cambio = useRef(onChange)
  cambio.current = onChange

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [3, 4] },
        link: { openOnClick: false, autolink: true, protocols: ['http', 'https', 'mailto'], HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' } },
      }),
      Image.configure({ allowBase64: true }),
      TableKit.configure({ table: { resizable: false } }),
    ],
    content: valor || '',
    editable: !deshabilitado,
    editorProps: {
      attributes: {
        class: `contenido-html ${alto} px-3 py-2 outline-none`,
        'aria-label': etiqueta,
        'data-placeholder': placeholder,
      },
    },
    onUpdate: ({ editor: ed }) => cambio.current?.(ed.isEmpty ? '' : ed.getHTML()),
  })

  // Si el valor cambia desde fuera (por ejemplo al limpiar el formulario) se actualiza el editor.
  useEffect(() => {
    // Con StrictMode o al reabrir un modal el editor puede estar destruido un instante.
    if (!editor || editor.isDestroyed) return
    const actual = editor.isEmpty ? '' : editor.getHTML()
    if ((valor || '') !== actual) editor.commands.setContent(valor || '', { emitUpdate: false })
  }, [valor, editor])

  useEffect(() => {
    if (editor && !editor.isDestroyed) editor.setEditable(!deshabilitado)
  }, [deshabilitado, editor])

  const estado = useEditorState({
    editor,
    selector: ({ editor: ed }) => ed ? {
      negrita: ed.isActive('bold'), cursiva: ed.isActive('italic'), subrayado: ed.isActive('underline'), tachado: ed.isActive('strike'),
      titulo: ed.isActive('heading', { level: 3 }), vinetas: ed.isActive('bulletList'), numerada: ed.isActive('orderedList'),
      cita: ed.isActive('blockquote'), enlace: ed.isActive('link'), tabla: ed.isActive('table'),
      deshacer: ed.can().undo(), rehacer: ed.can().redo(), vacio: ed.isEmpty,
    } : {},
  }) || {}

  if (!editor) return null
  const cadena = () => editor.chain().focus()

  const ponerEnlace = () => {
    const previo = editor.getAttributes('link').href || 'https://'
    const url = window.prompt('Dirección del enlace (https://...)', previo)
    if (url === null) return
    if (url.trim() === '' || url.trim() === 'https://') {
      cadena().extendMarkRange('link').unsetLink().run()
      return
    }
    if (!/^(https?:\/\/|mailto:)/i.test(url.trim())) {
      toast.error('El enlace debe empezar con https://, http:// o mailto:')
      return
    }
    cadena().extendMarkRange('link').setLink({ href: url.trim() }).run()
  }

  const insertarImagen = (archivo) => {
    if (!archivo) return
    if (!TIPOS_IMAGEN.includes(archivo.type)) {
      toast.error('La imagen debe ser PNG, JPG, GIF o WEBP.')
    } else if (archivo.size > MAX_IMAGEN) {
      toast.error('La imagen pesa más de 1 MB. Adjúntela como archivo en lugar de pegarla en el texto.')
    } else {
      const lector = new FileReader()
      lector.onload = () => cadena().setImage({ src: lector.result, alt: archivo.name }).run()
      lector.readAsDataURL(archivo)
    }
    if (entradaImagen.current) entradaImagen.current.value = ''
  }

  return (
    <div className={`overflow-hidden rounded-lg border bg-white dark:bg-slate-900
      ${error ? 'border-red-400' : 'border-slate-200 focus-within:border-primario focus-within:ring-2 focus-within:ring-primario-suave dark:border-slate-700'}
      ${deshabilitado ? 'opacity-70' : ''}`}>
      {!deshabilitado && (
        <div className="flex flex-wrap items-center gap-0.5 border-b border-slate-100 bg-slate-50/70 px-1.5 py-1 dark:border-slate-800 dark:bg-slate-800/40" role="toolbar" aria-label="Formato del texto">
          <BotonHerramienta icono={Bold} titulo="Negrita" activo={estado.negrita} onClick={() => cadena().toggleBold().run()} />
          <BotonHerramienta icono={Italic} titulo="Cursiva" activo={estado.cursiva} onClick={() => cadena().toggleItalic().run()} />
          <BotonHerramienta icono={Underline} titulo="Subrayado" activo={estado.subrayado} onClick={() => cadena().toggleUnderline().run()} />
          <BotonHerramienta icono={Strikethrough} titulo="Tachado" activo={estado.tachado} onClick={() => cadena().toggleStrike().run()} />
          <span className="mx-1 h-4 w-px bg-slate-200 dark:bg-slate-700" />
          <BotonHerramienta icono={Heading3} titulo="Subtítulo" activo={estado.titulo} onClick={() => cadena().toggleHeading({ level: 3 }).run()} />
          <BotonHerramienta icono={List} titulo="Lista con viñetas" activo={estado.vinetas} onClick={() => cadena().toggleBulletList().run()} />
          <BotonHerramienta icono={ListOrdered} titulo="Lista numerada" activo={estado.numerada} onClick={() => cadena().toggleOrderedList().run()} />
          <BotonHerramienta icono={Quote} titulo="Cita" activo={estado.cita} onClick={() => cadena().toggleBlockquote().run()} />
          <span className="mx-1 h-4 w-px bg-slate-200 dark:bg-slate-700" />
          <BotonHerramienta icono={Link2} titulo="Enlace" activo={estado.enlace} onClick={ponerEnlace} />
          {estado.enlace && <BotonHerramienta icono={Unlink} titulo="Quitar enlace" onClick={() => cadena().unsetLink().run()} />}
          <BotonHerramienta icono={ImagePlus} titulo="Insertar imagen (hasta 1 MB)" onClick={() => entradaImagen.current?.click()} />
          <BotonHerramienta icono={Table2} titulo={estado.tabla ? 'Agregar fila a la tabla' : 'Insertar tabla'}
            onClick={() => (estado.tabla ? cadena().addRowAfter().run() : cadena().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run())} />
          <span className="ml-auto" />
          <BotonHerramienta icono={Undo2} titulo="Deshacer" disabled={!estado.deshacer} onClick={() => cadena().undo().run()} />
          <BotonHerramienta icono={Redo2} titulo="Rehacer" disabled={!estado.rehacer} onClick={() => cadena().redo().run()} />
        </div>
      )}
      <div className="relative">
        {estado.vacio && (
          <p className="pointer-events-none absolute left-3 top-2 text-xs text-slate-400">{placeholder}</p>
        )}
        <EditorContent editor={editor} />
      </div>
      <input ref={entradaImagen} type="file" accept={TIPOS_IMAGEN.join(',')} className="hidden" aria-label="Imagen para insertar"
        onChange={(ev) => insertarImagen(ev.target.files?.[0])} />
    </div>
  )
}
