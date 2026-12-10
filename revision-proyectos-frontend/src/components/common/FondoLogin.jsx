/**
 * Fondo del panel de presentacion del login: patrones incluidos (CSS y SVG en el
 * codigo, sin archivos externos) o una imagen subida con una capa del color principal
 * encima para que el texto blanco se siga leyendo. Lo usan el login y su vista previa.
 */

const ONDAS = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="40" viewBox="0 0 120 40">'
  + '<path d="M0 20 C 20 5, 40 5, 60 20 S 100 35, 120 20" fill="none" stroke="white" stroke-width="1.5"/></svg>',
)}")`

function estiloPatron(fondo, escala) {
  if (fondo === 'puntos') {
    const t = Math.round(22 * escala)
    return { backgroundImage: 'radial-gradient(white 1.5px, transparent 1.6px)', backgroundSize: `${t}px ${t}px`, opacity: 0.16 }
  }
  if (fondo === 'ondas') {
    return { backgroundImage: ONDAS, backgroundSize: `${Math.round(120 * escala)}px ${Math.round(40 * escala)}px`, opacity: 0.14 }
  }
  if (fondo === 'cuadricula') {
    const t = Math.round(32 * escala)
    return {
      backgroundImage: 'linear-gradient(white 1px, transparent 1px), linear-gradient(90deg, white 1px, transparent 1px)',
      backgroundSize: `${t}px ${t}px`,
      opacity: 0.07,
    }
  }
  return null
}

export default function FondoLogin({ fondo = 'cuadricula', imagen = null, escala = 1 }) {
  const conImagen = fondo === 'imagen' && imagen
  // "imagen" sin imagen subida se ve como la cuadricula.
  const patron = estiloPatron(conImagen ? null : fondo === 'imagen' ? 'cuadricula' : fondo, escala)

  return (
    <>
      {conImagen && (
        <>
          <div className="pointer-events-none absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url("${imagen}")` }} />
          <div className="pointer-events-none absolute inset-0 bg-primario/80" />
        </>
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-black/10 via-transparent to-black/40" />
      {patron && <div className="pointer-events-none absolute inset-0" style={patron} />}
      {!conImagen && (
        <>
          <div className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-white/5" />
          <div className="pointer-events-none absolute -bottom-32 -left-16 size-80 rounded-full bg-acento/10" />
        </>
      )}
    </>
  )
}
