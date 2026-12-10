/*
 * El backend envia las fechas ya en hora de Lima con formato "YYYY-MM-DD HH:mm:ss".
 * Aqui solo se formatean, sin convertir zonas horarias.
 */

function partes(valor) {
  if (!valor) return null
  const m = String(valor).match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/)
  if (!m) return null
  return { anio: m[1], mes: m[2], dia: m[3], hora: m[4] ?? '00', minuto: m[5] ?? '00', segundo: m[6] ?? '00' }
}

export function formatearFecha(valor) {
  const p = partes(valor)
  return p ? `${p.dia}/${p.mes}/${p.anio}` : '—'
}

export function formatearFechaHora(valor) {
  const p = partes(valor)
  return p ? `${p.dia}/${p.mes}/${p.anio} ${p.hora}:${p.minuto}` : '—'
}

/** Fecha actual en Lima como "YYYY-MM-DD HH:mm:ss" (para calcular tiempos relativos). */
export function ahoraLima() {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).formatToParts(new Date())
  const v = Object.fromEntries(f.map((x) => [x.type, x.value]))
  return `${v.year}-${v.month}-${v.day} ${v.hour === '24' ? '00' : v.hour}:${v.minute}:${v.second}`
}

function aMinutos(valor) {
  const p = partes(valor)
  if (!p) return null
  return Date.UTC(+p.anio, +p.mes - 1, +p.dia, +p.hora, +p.minuto, +p.segundo) / 60000
}

/** "hace 5 min", "hace 3 h", "hace 2 días". Siempre en enteros. */
export function tiempoRelativo(valor) {
  const desde = aMinutos(valor)
  if (desde === null) return '—'
  const minutos = Math.max(0, Math.floor(aMinutos(ahoraLima()) - desde))
  if (minutos < 1) return 'hace un momento'
  if (minutos < 60) return `hace ${minutos} min`
  const horas = Math.floor(minutos / 60)
  if (horas < 24) return `hace ${horas} h`
  const dias = Math.floor(horas / 24)
  return dias === 1 ? 'hace 1 día' : `hace ${dias} días`
}

export function saludo() {
  const hora = Number(ahoraLima().slice(11, 13))
  if (hora < 12) return 'Buenos días'
  if (hora < 19) return 'Buenas tardes'
  return 'Buenas noches'
}
