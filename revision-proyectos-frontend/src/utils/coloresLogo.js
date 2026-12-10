/**
 * Colores tomados del logo: se dibuja la imagen reducida en un canvas, se descartan
 * los pixeles transparentes, blancos, negros y grises, se agrupan por tono y se
 * proponen un color principal (el mas presente) y uno de acento (el mas distinto).
 * El principal se oscurece hasta que el texto blanco de los botones cumpla el
 * contraste AA (4.5:1). Todo ocurre en el navegador, sin librerias.
 */

const LADO = 64
const CONTRASTE_PRINCIPAL = 4.5
// El acento se usa para textos destacados sobre fondo claro: al menos 3:1.
const CONTRASTE_ACENTO = 3

function hexARgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function rgbAHex([r, g, b]) {
  return `#${[r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`.toUpperCase()
}

function rgbAHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0)
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  return [h * 60, s, l]
}

function hslARgb([h, s, l]) {
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255]
}

function luminancia(rgb) {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Contraste de un color con el blanco (1 a 21). */
export function contrasteBlanco(hex) {
  return 1.05 / (luminancia(hexARgb(hex)) + 0.05)
}

/** Oscurece el color (misma tonalidad) hasta alcanzar el contraste pedido con el blanco. */
function oscurecerHasta(hex, minimo) {
  let [h, s, l] = rgbAHsl(hexARgb(hex))
  let actual = hex
  while (contrasteBlanco(actual) < minimo && l > 0.08) {
    l -= 0.02
    actual = rgbAHex(hslARgb([h, s, l]))
  }
  return actual
}

/** Variante del mismo tono con contraste cercano a 3:1 (mas clara que el principal). */
function variante(hex) {
  let [h, s, l] = rgbAHsl(hexARgb(hex))
  let actual = hex
  while (contrasteBlanco(actual) > CONTRASTE_ACENTO + 0.4 && l < 0.85) {
    l += 0.02
    actual = rgbAHex(hslARgb([h, s, l]))
  }
  return oscurecerHasta(actual, CONTRASTE_ACENTO)
}

function distanciaTono(a, b) {
  const d = Math.abs(a - b) % 360
  return d > 180 ? 360 - d : d
}

function cargarImagen(fuente) {
  return new Promise((resolver, rechazar) => {
    const imagen = new Image()
    imagen.onload = () => resolver(imagen)
    imagen.onerror = () => rechazar(new Error('No se pudo leer la imagen del logo.'))
    imagen.src = fuente
  })
}

/**
 * Extrae los colores de un logo (File o Blob).
 * @returns {Promise<null | {principal: string, acento: string, principalOriginal: string, ajustado: boolean, monocromo: boolean}>}
 *          null si el logo no tiene colores (solo blanco, negro o grises).
 */
export async function coloresDelLogo(archivo) {
  const url = URL.createObjectURL(archivo)
  try {
    const imagen = await cargarImagen(url)
    const escala = Math.min(1, LADO / Math.max(imagen.naturalWidth, imagen.naturalHeight))
    const ancho = Math.max(1, Math.round(imagen.naturalWidth * escala))
    const alto = Math.max(1, Math.round(imagen.naturalHeight * escala))
    const canvas = document.createElement('canvas')
    canvas.width = ancho
    canvas.height = alto
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(imagen, 0, 0, ancho, alto)
    const { data } = ctx.getImageData(0, 0, ancho, alto)

    // Grupos por tono (24 de 15 grados) y por luminosidad (3 niveles).
    const grupos = new Map()
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 200) continue
      const rgb = [data[i], data[i + 1], data[i + 2]]
      const [h, s, l] = rgbAHsl(rgb)
      if (s < 0.25 || l < 0.12 || l > 0.9) continue
      const clave = `${Math.floor(h / 15)}-${Math.min(2, Math.floor(l * 3))}`
      const g = grupos.get(clave) || { n: 0, s: 0, exactos: new Map() }
      g.n++; g.s += s
      // Color exacto mas repetido del grupo (el promedio se ensucia con los bordes suavizados).
      const exacto = rgbAHex(rgb)
      g.exactos.set(exacto, (g.exactos.get(exacto) || 0) + 1)
      grupos.set(clave, g)
    }
    if (grupos.size === 0) return null

    const lista = [...grupos.values()]
      .map((g) => {
        const hex = [...g.exactos.entries()].sort((a, b) => b[1] - a[1])[0][0]
        return { n: g.n, hex, hsl: rgbAHsl(hexARgb(hex)), saturacion: g.s / g.n }
      })
      // Mas presente primero; a igual presencia, el mas saturado.
      .sort((a, b) => b.n - a.n || b.saturacion - a.saturacion)

    const base = lista[0]
    const minimo = base.n * 0.05
    const distinto = lista.find((c) => c.n >= minimo && distanciaTono(c.hsl[0], base.hsl[0]) >= 40)
    const principal = oscurecerHasta(base.hex, CONTRASTE_PRINCIPAL)
    // Logo de un solo color: el acento es una variante mas clara del mismo tono (sigue siendo la marca).
    const acento = distinto ? oscurecerHasta(distinto.hex, CONTRASTE_ACENTO) : variante(base.hex)
    return {
      principal,
      acento,
      principalOriginal: base.hex,
      ajustado: principal !== base.hex,
      monocromo: !distinto,
    }
  } finally {
    URL.revokeObjectURL(url)
  }
}
