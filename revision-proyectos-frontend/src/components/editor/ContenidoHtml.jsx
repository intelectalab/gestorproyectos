/**
 * Muestra HTML que ya limpio el servidor (HtmlSeguro: solo etiquetas y
 * atributos permitidos, sin guiones ni estilos).
 */
export default function ContenidoHtml({ html, className = '' }) {
  if (!html) return null
  return <div className={`contenido-html ${className}`} dangerouslySetInnerHTML={{ __html: html }} />
}
