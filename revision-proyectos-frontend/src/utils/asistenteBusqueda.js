/*
 * Busqueda local del asistente sobre el indice en cache (proyectos, entidades y usuarios).
 * Puntaje: alias aprendido +100; codigo exacto (PIA, CST, RUC) +90; nombre o titulo que empieza
 * con el termino +40; todas las palabras presentes +30 y 5 por palabra; palabras parciales +8 cada una.
 */
import { normalizar } from '@/utils/asistenteIntenciones'

const VACIAS = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'y', 'e', 'o', 'en', 'para', 'por', 'con', 'un', 'una', 'al', 'a', 'que', 'se', 'su', 'sus'])

export const palabras = (texto) => normalizar(texto).split(' ').filter((p) => p && !VACIAS.has(p))

/** Elementos buscables del indice con su texto normalizado. */
export function elementosIndice(indice) {
  if (!indice) return []
  const proyectos = (indice.proyectos || []).map((p) => ({
    tipo: 'proyecto', id: p.id, nombre: p.titulo, codigo: p.codigo, detalle: [p.codigo, p.estado_nombre, p.entidad].filter(Boolean).join(' · '),
    registro: p, campos: [p.codigo, p.titulo, p.linea, p.entidad, p.sigla, p.jefe],
  }))
  const entidades = (indice.entidades || []).map((e) => ({
    tipo: 'entidad', id: e.id, nombre: e.nombre, codigo: e.ruc, detalle: [e.sigla, e.ruc && `RUC ${e.ruc}`].filter(Boolean).join(' · '),
    registro: e, campos: [e.nombre, e.sigla, e.ruc],
  }))
  const usuarios = (indice.usuarios || []).map((u) => ({
    tipo: 'usuario', id: u.id, nombre: u.nombre, codigo: null, detalle: null, registro: u, campos: [u.nombre],
  }))
  return [...proyectos, ...entidades, ...usuarios].map((x) => ({
    ...x,
    nombreNormal: normalizar(x.nombre),
    codigoNormal: normalizar(x.codigo || ''),
    texto: normalizar(x.campos.filter(Boolean).join(' ')),
  }))
}

/** Puntaje de un elemento para el termino (0 = no coincide). */
export function puntuar(elemento, termino, aliasDelTermino = []) {
  const t = normalizar(termino)
  if (!t) return 0
  let puntos = 0
  if (aliasDelTermino.some((a) => a.tipo === elemento.tipo && a.id === elemento.id)) puntos += 100
  const sinGuiones = (s) => s.replace(/[\s-]/g, '')
  if (elemento.codigoNormal && sinGuiones(elemento.codigoNormal) === sinGuiones(t)) puntos += 90
  if (elemento.nombreNormal.startsWith(t)) puntos += 40

  const buscadas = palabras(t)
  const delTexto = elemento.texto.split(' ')
  const completas = buscadas.filter((p) => delTexto.includes(p))
  if (buscadas.length > 0 && completas.length === buscadas.length) {
    puntos += 30 + 5 * buscadas.length
  } else {
    const parciales = buscadas.filter((p) => p.length >= 3 && delTexto.some((w) => w.startsWith(p) || (p.length >= 4 && w.includes(p))))
    puntos += 8 * parciales.length
  }
  return puntos
}

/** Resultados ordenados por puntaje (y por nombre). aliases: [{ termino, tipo, id, usos }]. */
export function buscar(indice, termino, aliases = [], { tipos, limite = 8 } = {}) {
  const t = normalizar(termino)
  if (!t) return []
  const delTermino = aliases.filter((a) => a.termino === t)
  return elementosIndice(indice)
    .filter((x) => !tipos || tipos.includes(x.tipo))
    .map((x) => ({ ...x, puntaje: puntuar(x, t, delTermino) }))
    .filter((x) => x.puntaje > 0)
    .sort((a, b) => b.puntaje - a.puntaje || a.nombre.localeCompare(b.nombre, 'es'))
    .slice(0, limite)
}

/** Se aprende un alias cuando el nombre (y el codigo) del elegido no contienen el termino buscado. */
export function debeAprender(termino, elemento) {
  const t = normalizar(termino)
  if (t.length < 2 || !elemento) return false
  const nombre = normalizar(elemento.nombre)
  const codigo = normalizar(elemento.codigo || '')
  return !nombre.includes(t) && !(codigo && codigo.replace(/[\s-]/g, '') === t.replace(/[\s-]/g, ''))
}
