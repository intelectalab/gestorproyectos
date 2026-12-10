import api, { CLAVE_TOKEN } from '@/api/axios'

/*
 * Servicio del asistente. El indice de busqueda y los alias se guardan en el navegador
 * (sessionStorage) por 10 minutos; se invalidan al cerrar la sesion, al cambiar de usuario
 * o de perfil, y al aprender un alias.
 */
export const DURACION_CACHE_MS = 10 * 60 * 1000
const CLAVE_INDICE = 'rp_asistente_indice'
const CLAVE_ALIAS = 'rp_asistente_alias'

/** Identifica la sesion: si cambia el token (otro usuario, otro perfil, soporte) la cache no sirve. */
function claveSesion(extra = '') {
  const token = localStorage.getItem(CLAVE_TOKEN) || ''
  return `${token.slice(-16)}|${extra}`
}

function leer(clave, sesion) {
  try {
    const guardado = JSON.parse(sessionStorage.getItem(clave) || 'null')
    if (guardado && guardado.sesion === sesion && Date.now() - guardado.guardado < DURACION_CACHE_MS) return guardado.datos
  } catch {
    // Almacenamiento no disponible o dato corrupto: se vuelve a pedir.
  }
  return null
}

function guardar(clave, sesion, datos) {
  try {
    sessionStorage.setItem(clave, JSON.stringify({ sesion, guardado: Date.now(), datos }))
  } catch {
    // Sin almacenamiento: queda solo en memoria de la peticion.
  }
}

function borrar(...claves) {
  try {
    claves.forEach((c) => sessionStorage.removeItem(c))
  } catch {
    // Nada que limpiar.
  }
}

/** Limpia todo lo del asistente guardado en el navegador (al cerrar sesion). */
export function limpiarCacheAsistente() {
  borrar(CLAVE_INDICE, CLAVE_ALIAS)
}

export function invalidarAlias() {
  borrar(CLAVE_ALIAS)
}

export async function obtenerIndice(rolId, { forzar = false } = {}) {
  const sesion = claveSesion(rolId)
  if (!forzar) {
    const enCache = leer(CLAVE_INDICE, sesion)
    if (enCache) return enCache
  }
  const { data } = await api.get('asistente/indice')
  guardar(CLAVE_INDICE, sesion, data)
  return data
}

export async function obtenerAlias(rolId) {
  const sesion = claveSesion(rolId)
  const enCache = leer(CLAVE_ALIAS, sesion)
  if (enCache) return enCache
  const { data } = await api.get('asistente/alias')
  guardar(CLAVE_ALIAS, sesion, data)
  return data
}

/** Registro silencioso: si falla, no interrumpe a la persona. */
export async function aprenderAlias(termino, tipo, id) {
  try {
    await api.post('asistente/alias', { termino, tipo, id })
    invalidarAlias()
    return true
  } catch {
    return false
  }
}

export const obtenerResumen = () => api.get('asistente/resumen').then((r) => r.data)
export const obtenerContexto = (proyectoId) => api.get(`asistente/proyectos/${proyectoId}/contexto`).then((r) => r.data)
export const obtenerLista = (tipo, parametros = {}) => api.get(`asistente/listas/${tipo}`, {
  params: Object.fromEntries(Object.entries(parametros).filter(([, v]) => v !== null && v !== undefined && v !== '')),
}).then((r) => r.data)
export const obtenerUsuario = (id) => api.get(`asistente/personas/usuario/${id}`).then((r) => r.data)
export const obtenerEntidad = (id) => api.get(`asistente/personas/entidad/${id}`).then((r) => r.data)

/** Entregables de la bandeja que coinciden con un texto (para "abre el entregable ..."). */
export const buscarEntregables = (texto) => api.get('entregables', { params: { vista: 'todos', q: texto, por_pagina: 8 } }).then((r) => r.data.data || [])
