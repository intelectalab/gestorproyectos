/** Utilidades para el color principal configurable y su contraste (WCAG). */

/** Fondo de las tarjetas en modo oscuro (slate-900): el principal aclarado debe leerse sobre el. */
export const FONDO_OSCURO = '#0f172a'
/** Texto de los botones en modo oscuro (slate-950 sobre el principal aclarado). */
export const TEXTO_OSCURO = '#020617'

function hexARgb(hex) {
  const limpio = String(hex || '').replace('#', '')
  if (!/^[0-9a-fA-F]{6}$/.test(limpio)) return null
  return [0, 2, 4].map((i) => parseInt(limpio.slice(i, i + 2), 16))
}

function rgbAHex(rgb) {
  return '#' + rgb.map((c) => Math.round(Math.min(255, Math.max(0, c))).toString(16).padStart(2, '0')).join('').toUpperCase()
}

/** Mezcla el color con blanco (cantidad 0..1). */
export function aclarar(hex, cantidad = 0.35) {
  const rgb = hexARgb(hex)
  if (!rgb) return hex
  return rgbAHex(rgb.map((c) => c + (255 - c) * cantidad))
}

/** Mezcla el color con negro (cantidad 0..1). */
export function oscurecer(hex, cantidad = 0.1) {
  const rgb = hexARgb(hex)
  if (!rgb) return hex
  return rgbAHex(rgb.map((c) => c * (1 - cantidad)))
}

export function esColorValido(hex) {
  return hexARgb(hex) !== null
}

function luminancia(hex) {
  const rgb = hexARgb(hex)
  if (!rgb) return 0
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Contraste entre dos colores (1 a 21). */
export function contraste(a, b) {
  const la = luminancia(a)
  const lb = luminancia(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

/**
 * Variante del color que alcanza el contraste pedido con el fondo: se oscurece sobre
 * fondos claros y se aclara sobre fondos oscuros, en pasos pequenos.
 */
export function ajustarContraste(color, fondo, minimo = 4.5) {
  if (!esColorValido(color) || !esColorValido(fondo)) return color
  const haciaClaro = luminancia(fondo) < 0.18
  let actual = color
  for (let i = 1; i <= 40 && contraste(actual, fondo) < minimo; i++) {
    actual = haciaClaro ? aclarar(color, i * 0.025) : oscurecer(color, i * 0.025)
  }
  return actual
}

/**
 * Principal del modo oscuro: se aclara (desde un 40 %) hasta leerse bien sobre las
 * tarjetas oscuras y llevar texto oscuro encima (contraste AA en los dos casos).
 */
export function primarioModoOscuro(hex) {
  if (!esColorValido(hex)) return hex
  let actual = aclarar(hex, 0.4)
  for (let c = 0.425; c <= 0.95 && (contraste(actual, FONDO_OSCURO) < 4.5 || contraste(actual, TEXTO_OSCURO) < 4.5); c += 0.025) {
    actual = aclarar(hex, c)
  }
  return actual
}

/** Aplica los colores de la configuracion como variables CSS. */
export function aplicarColores(primario, acento) {
  const raiz = document.documentElement
  if (esColorValido(primario)) {
    raiz.style.setProperty('--primario-base', primario)
    raiz.style.setProperty('--primario-claro', primarioModoOscuro(primario))
  }
  if (esColorValido(acento)) {
    raiz.style.setProperty('--acento-base', acento)
  }
}
