/**
 * Tipografia, esquinas e icono de la pestana configurables. Las fuentes son archivos
 * locales (@fontsource-variable), sin servicios externos. Las esquinas reemplazan las
 * variables --radius-* de Tailwind 4: en :root para todo el sistema, o en un contenedor
 * para la vista previa sin afectar al resto de la pantalla.
 */

export const FUENTES = {
  inter: { nombre: 'Inter', pila: '"Inter Variable", "Inter", ui-sans-serif, system-ui, "Segoe UI", Roboto, sans-serif' },
  source_sans: { nombre: 'Source Sans 3', pila: '"Source Sans 3 Variable", "Source Sans 3", ui-sans-serif, system-ui, "Segoe UI", Roboto, sans-serif' },
  nunito_sans: { nombre: 'Nunito Sans', pila: '"Nunito Sans Variable", "Nunito Sans", ui-sans-serif, system-ui, "Segoe UI", Roboto, sans-serif' },
  sistema: { nombre: 'Fuente del sistema', pila: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif' },
}

/** Valores de --radius-* por estilo. "suave" son los de Tailwind (el diseno actual). */
export const RADIOS = {
  cuadrado: { nombre: 'Cuadrado', valores: { xs: '0px', sm: '0.125rem', md: '0.125rem', lg: '0.1875rem', xl: '0.25rem', '2xl': '0.375rem', '3xl': '0.5rem', '4xl': '0.5rem' } },
  suave: { nombre: 'Suave', valores: { xs: '0.125rem', sm: '0.25rem', md: '0.375rem', lg: '0.5rem', xl: '0.75rem', '2xl': '1rem', '3xl': '1.5rem', '4xl': '2rem' } },
  redondeado: { nombre: 'Redondeado', valores: { xs: '0.25rem', sm: '0.375rem', md: '0.5rem', lg: '0.75rem', xl: '1rem', '2xl': '1.25rem', '3xl': '1.75rem', '4xl': '2.25rem' } },
}

/** Variables CSS de una tipografia y unas esquinas (objeto para style={...}). */
export function variablesApariencia(tipografia, radio) {
  const variables = { '--fuente': (FUENTES[tipografia] || FUENTES.inter).pila }
  for (const [paso, valor] of Object.entries((RADIOS[radio] || RADIOS.suave).valores)) {
    variables[`--radius-${paso}`] = valor
  }
  return variables
}

/** Aplica tipografia y esquinas a todo el sistema. */
export function aplicarTipografiaYRadio(tipografia, radio) {
  const raiz = document.documentElement
  for (const [nombre, valor] of Object.entries(variablesApariencia(tipografia, radio))) {
    raiz.style.setProperty(nombre, valor)
  }
}

/** Icono de la pestana: el favicon subido, si no el logo, si no el icono del sistema. */
export function aplicarFavicon(url) {
  let enlace = document.querySelector('link[rel="icon"]')
  if (!enlace) {
    enlace = document.createElement('link')
    enlace.rel = 'icon'
    document.head.appendChild(enlace)
  }
  const destino = url || '/favicon.svg'
  if (enlace.getAttribute('href') === destino) return
  enlace.removeAttribute('type')
  enlace.href = destino
}

/** "AAAA-MM-DD HH:MM" (hora de Lima) del aviso del login todavia no llego. */
export function avisoVigente(texto, hasta, ahora) {
  if (!texto || !String(texto).trim() || !hasta) return false
  return String(hasta).replace('T', ' ').slice(0, 16) > String(ahora).slice(0, 16)
}

/** Fondos del panel de presentacion del login (ver FondoLogin). */
export const FONDOS_LOGIN = [
  ['cuadricula', 'Cuadrícula'],
  ['puntos', 'Puntos'],
  ['ondas', 'Ondas'],
  ['liso', 'Liso (solo el color)'],
  ['imagen', 'Imagen subida'],
]
