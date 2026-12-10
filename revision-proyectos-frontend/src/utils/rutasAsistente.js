/*
 * Destinos a los que el asistente puede llevar. Las plantillas son las mismas rutas declaradas
 * en App.jsx (React Router); la prueba src/utils/__tests__/rutasAsistente.test.js comprueba que
 * cada una exista alli, para que no se escriban rutas a mano que el router no conoce.
 */
import { generatePath } from 'react-router'

/** destino: [plantilla de App.jsx, modulo que exige (null = cualquier sesion), nombre visible] */
export const RUTAS_ASISTENTE = {
  panel: ['panel', 'panel', 'el panel de inicio'],
  proyectos: ['proyectos', 'proyectos', 'la lista de proyectos'],
  proyecto: ['proyectos/:id', 'proyectos', 'la ficha'],
  entregables: ['entregables', 'entregables', 'la bandeja de entregables'],
  entregable: ['entregables/:id', 'entregables', 'el entregable'],
  actas: ['actas', 'actas', 'las actas de reunión'],
  reportes: ['reportes', 'reportes', 'los reportes'],
  entidades: ['entidades', 'entidades', 'las entidades'],
  usuarios: ['usuarios', 'usuarios', 'los usuarios'],
  papelera: ['papelera', 'papelera', 'la Papelera'],
  historial: ['historial-actividad', 'actividad', 'el historial de actividad'],
  perfil: ['mi-perfil', null, 'Mi perfil'],
  notificaciones: ['notificaciones', null, 'las notificaciones'],
  ayuda: ['ayuda', null, 'la ayuda'],
  verificar: ['verificar', null, 'la verificación pública de constancias'],
}

/** Rutas hijas de /portal (el resto cuelga de la raiz). */
const DEL_PORTAL = new Set(['verificar'])

/**
 * Pestanas de la ficha del proyecto (las de ProyectoDetallePage): [nombre visible, modulo extra].
 * La contraparte solo ve resumen, cronograma, resultados, documentos y conformidades.
 */
export const PESTANAS_PROYECTO = {
  fases: ['Fases y entregables', null],
  cronograma: ['Cronograma', null],
  consultas: ['Consultas', 'entregables'],
  calificaciones: ['Calificaciones', 'entregables'],
  actas: ['Actas', 'actas'],
  indicadores: ['Indicadores', null],
  resultados: ['Resultados', null],
  constancia: ['Constancia', null],
  equipo: ['Equipo y contactos', null],
  documentos: ['Documentos', null],
  conformidades: ['Conformidades', null],
}
export const PESTANAS_CONTRAPARTE = ['cronograma', 'resultados', 'documentos', 'conformidades']

/** Direccion final: rutaAsistente('proyecto', { id: 3 }, { pestana: 'cronograma' }). */
export function rutaAsistente(destino, parametros = {}, consulta = null) {
  const definicion = RUTAS_ASISTENTE[destino]
  if (!definicion) return null
  const base = `${DEL_PORTAL.has(destino) ? '/portal/' : '/'}${generatePath(definicion[0], parametros)}`
  const qs = consulta ? new URLSearchParams(Object.entries(consulta).filter(([, v]) => v !== null && v !== undefined && v !== '')).toString() : ''
  return qs ? `${base}?${qs}` : base
}

/** true si el perfil activo puede abrir el destino (y la pestana del proyecto). */
export function puedeIr(destino, puede, { pestana, contraparte = false, modulo } = {}) {
  const definicion = RUTAS_ASISTENTE[destino]
  if (!definicion) return false
  if (definicion[1] && !puede(definicion[1])) return false
  if (pestana) {
    const datos = PESTANAS_PROYECTO[pestana]
    if (!datos) return false
    if (datos[1] && !puede(datos[1])) return false
    if (contraparte && !PESTANAS_CONTRAPARTE.includes(pestana)) return false
    if (pestana === 'conformidades' && modulo && !modulo('contraparte')) return false
  }
  return true
}
