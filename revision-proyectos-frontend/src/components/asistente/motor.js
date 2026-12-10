/*
 * Motor del asistente: convierte la intencion interpretada en una respuesta (tarjeta).
 * Las respuestas salen siempre de la API (datos reales); si no hay datos, se dice.
 */
import {
  aprenderAlias, buscarEntregables, obtenerAlias, obtenerContexto, obtenerEntidad, obtenerIndice, obtenerLista, obtenerResumen, obtenerUsuario,
} from '@/api/asistente'
import { buscar, debeAprender, elementosIndice } from '@/utils/asistenteBusqueda'
import { COMO_HACER, atajos } from '@/utils/asistenteIntenciones'
import { PESTANAS_PROYECTO, RUTAS_ASISTENTE, puedeIr, rutaAsistente } from '@/utils/rutasAsistente'
import { mensajeError } from '@/utils/errores'

/** Perfil para los atajos y las reglas del cliente (mismo criterio que el panel). */
export function perfilDe(usuario, rolActivo) {
  if (usuario?.es_superadmin || rolActivo?.slug === 'administrador') return 'administrador'
  return ['jefe', 'contraparte'].includes(rolActivo?.slug) ? rolActivo.slug : 'consultor'
}

/** Mensaje de error claro: sin conexion, mantenimiento, permiso o el motivo del servidor. */
export function textoError(error) {
  const estado = error?.response?.status
  if (!error?.response) return error?.mensaje || 'No hay conexión con el servidor. Revise su red e intente de nuevo.'
  if (estado === 503) return 'El sistema está en mantenimiento. Intente en unos minutos.'
  if (estado === 429) return mensajeError(error, 'Hizo demasiadas consultas seguidas. Espere un momento.')
  return mensajeError(error, 'No se pudo obtener la respuesta.')
}

const texto = (contenido, tono = 'info') => ({ tipo: 'texto', texto: contenido, tono })

/** Proyecto unico o lista para elegir. Devuelve { proyecto } | { opciones } | { ninguno } */
async function resolverProyecto(interp, ctx) {
  const indice = await obtenerIndice(ctx.rolId)
  if (interp.codigo) {
    const p = indice.proyectos.find((x) => x.codigo.toUpperCase() === interp.codigo.toUpperCase())
    return p ? { proyecto: p } : { ninguno: `No encontré el proyecto ${interp.codigo} entre los que usted puede ver (o está en la Papelera).` }
  }
  if (!interp.termino && ctx.proyectoContexto) return { proyecto: ctx.proyectoContexto }
  if (!interp.termino) return { ninguno: 'Indique el código o el nombre del proyecto, por ejemplo "¿Cómo va PIA-2026-0001?".' }
  const alias = await obtenerAlias(ctx.rolId).catch(() => [])
  const resultados = buscar(indice, interp.termino, alias, { tipos: ['proyecto'] })
  if (resultados.length === 0) return { ninguno: `No encontré proyectos que coincidan con "${interp.termino}" entre los que usted puede ver.` }
  if (resultados.length === 1 || resultados[0].puntaje >= resultados[1].puntaje + 50) return { proyecto: resultados[0].registro, elegido: resultados[0] }
  return { opciones: resultados }
}

async function responderFicha(proyecto, ctx) {
  if (!ctx.puede('proyectos')) return texto('No tiene permiso para ver el módulo de proyectos.', 'aviso')
  const datos = await obtenerContexto(proyecto.id)
  return { tipo: 'ficha', datos }
}

/** Lista de resultados para elegir; al elegir se continua con el proposito indicado. */
const elegir = (titulo, resultados, proposito, extra = {}) => ({
  tipo: 'elegir', titulo, proposito, extra,
  opciones: resultados.map((r) => ({ tipo: r.tipo, id: r.id, nombre: r.nombre, detalle: r.detalle, codigo: r.codigo, registro: r.registro })),
})

function confirmarIr(ctx, { destino, parametros, consulta, pestana, nombre }) {
  if (!puedeIr(destino, ctx.puede, { pestana, contraparte: ctx.perfil === 'contraparte', modulo: ctx.modulo })) {
    const que = pestana && PESTANAS_PROYECTO[pestana] ? `la pestaña ${PESTANAS_PROYECTO[pestana][0]}${nombre ? ` de ${nombre}` : ''}`
      : nombre ? `${RUTAS_ASISTENTE[destino]?.[2] || 'la pantalla'} de ${nombre}` : RUTAS_ASISTENTE[destino]?.[2] || 'esa pantalla'
    return texto(`Con su perfil actual no tiene acceso a ${que}, así que no puedo llevarle allí.`, 'aviso')
  }
  const pantalla = pestana ? `la pestaña ${PESTANAS_PROYECTO[pestana][0]}` : RUTAS_ASISTENTE[destino][2]
  return {
    tipo: 'confirmar',
    texto: destino === 'entregable' && nombre ? `¿Quiere abrir el entregable ${nombre}?`
      : `¿Quiere ir ${/^el /.test(pantalla) ? `al ${pantalla.slice(3)}` : `a ${pantalla}`}${nombre ? ` de ${nombre}` : ''}?`,
    ruta: rutaAsistente(destino, parametros, consulta),
  }
}

async function responderNavegar(interp, ctx) {
  const { destino, pestana } = interp
  if (destino === 'constancia' && interp.codigoConstancia) {
    return confirmarIr(ctx, { destino: 'verificar', consulta: { codigo: interp.codigoConstancia }, nombre: interp.codigoConstancia })
  }
  if (destino === 'entregable' && interp.termino && !interp.codigo) {
    if (!ctx.puede('entregables')) return texto('No tiene permiso para ver los entregables.', 'aviso')
    const lista = await buscarEntregables(interp.termino)
    if (lista.length === 0) return texto(`No encontré entregables que coincidan con "${interp.termino}" en su bandeja.`, 'aviso')
    if (lista.length === 1) return confirmarIr(ctx, { destino: 'entregable', parametros: { id: lista[0].id }, nombre: `"${lista[0].titulo}"` })
    return elegir('Encontré varios entregables. ¿Cuál quiere abrir?', lista.map((x) => ({
      tipo: 'entregable', id: x.id, nombre: x.titulo, detalle: [x.proyecto?.codigo, x.estado_nombre].filter(Boolean).join(' · '),
    })), 'ir_entregable')
  }
  const delProyecto = pestana || destino === 'proyecto' || interp.codigo || (interp.termino && ['actas', 'entregable'].includes(destino))
  if (delProyecto && (interp.codigo || interp.termino || (pestana && ctx.proyectoContexto))) {
    const r = await resolverProyecto(interp, ctx)
    if (r.ninguno) return texto(r.ninguno, 'aviso')
    const tab = pestana || (destino === 'entregable' ? 'fases' : destino === 'actas' ? 'actas' : null)
    if (r.opciones) return elegir('Encontré varios proyectos. ¿A cuál quiere ir?', r.opciones, 'ir_proyecto', { pestana: tab, termino: interp.termino })
    if (r.elegido && interp.termino && debeAprender(interp.termino, r.elegido)) aprenderAlias(interp.termino, 'proyecto', r.proyecto.id)
    return confirmarIr(ctx, { destino: 'proyecto', parametros: { id: r.proyecto.id }, pestana: tab || undefined, consulta: tab ? { pestana: tab } : null, nombre: r.proyecto.codigo })
  }
  const modulo = { entregable: 'entregables', proyecto: 'proyectos', actas: 'actas', cronograma: 'proyectos', constancia: 'verificar' }[destino] || destino
  if (!RUTAS_ASISTENTE[modulo]) return texto('No reconocí a qué pantalla quiere ir. Pruebe con "ir a reportes" o "llévame al cronograma de PIA-2026-0001".', 'aviso')
  return confirmarIr(ctx, { destino: modulo })
}

/** Respuesta para una intencion. ctx: { perfil, puede, modulo, e, rolId, proyectoContexto } */
export async function responder(interp, ctx) {
  const { perfil, puede, e } = ctx
  const proyectoId = interp.codigo || interp.termino ? null : ctx.proyectoContexto?.id
  const periodo = interp.periodo

  switch (interp.intencion) {
    case 'ayuda':
      return { tipo: 'ayuda', atajos: atajos(perfil), guias: COMO_HACER.filter((g) => !g.modulo || puede(g.modulo)).map((g) => ({ id: g.id, titulo: g.titulo(e) })) }

    case 'como': {
      const guia = COMO_HACER.find((g) => g.id === interp.guia)
      if (!guia) {
        return {
          tipo: 'guias',
          texto: 'No encontré una guía para esa pregunta. Estas son las que tengo:',
          guias: COMO_HACER.filter((g) => !g.modulo || puede(g.modulo)).map((g) => ({ id: g.id, titulo: g.titulo(e) })),
        }
      }
      return { tipo: 'guia', guia: guia.id }
    }

    case 'resumen':
      return { tipo: 'resumen', datos: await obtenerResumen() }

    case 'vencimientos': {
      if (!puede('entregables') || perfil === 'contraparte') return texto('Su perfil no tiene acceso a los entregables, así que no puedo listar vencimientos.', 'aviso')
      const datos = await obtenerLista('vencimientos', { desde: periodo?.desde, hasta: periodo?.hasta, proyecto_id: proyectoId })
      const quien = perfil === 'consultor' ? 'Sus entregables por entregar o corregir' : 'Entregables sin entregar'
      return { tipo: 'entregables', titulo: `${quien} · ${periodo?.etiqueta || 'Vencidos y por vencer'}`, datos, vacio: 'No hay entregables vencidos ni por vencer en ese periodo.' }
    }

    case 'revision': {
      if (!puede('entregables') || perfil === 'contraparte') return texto('Su perfil no tiene acceso a los entregables.', 'aviso')
      const datos = await obtenerLista('revision')
      const titulo = perfil === 'consultor' ? `Sus entregas en revisión con el ${e('rol.jefe').toLowerCase()}` : 'Entregas por revisar (de la más antigua a la más reciente)'
      return { tipo: 'entregables', titulo, datos, revision: true, vacio: perfil === 'consultor' ? 'No tiene entregas esperando revisión.' : 'No hay entregas esperando revisión.' }
    }

    case 'cronograma': {
      if (!puede('proyectos')) return texto('No tiene permiso para ver el cronograma.', 'aviso')
      let pid = proyectoId
      let codigo = ctx.proyectoContexto?.codigo
      if (interp.codigo || interp.termino) {
        const r = interp.codigo ? await resolverProyecto(interp, ctx) : null
        if (r?.ninguno) return texto(r.ninguno, 'aviso')
        pid = r?.proyecto?.id || null
        codigo = r?.proyecto?.codigo
      }
      const datos = await obtenerLista('cronograma', { desde: periodo?.desde, hasta: periodo?.hasta, proyecto_id: pid, modo: interp.modo })
      const titulo = datos.modo === 'proyecto' ? `${e('termino.cronograma')} de ${codigo}`
        : datos.modo === 'periodo' ? `Actividades sin completar que terminan · ${periodo.etiqueta}` : 'Actividades atrasadas'
      return { tipo: 'actividades', titulo, datos, proyectoId: pid, vacio: datos.modo === 'atrasadas' ? 'No hay actividades atrasadas.' : 'No hay actividades en ese periodo.' }
    }

    case 'acuerdos': {
      if (!puede('actas') || perfil === 'contraparte') return texto('Su perfil no tiene acceso a las actas de reunión.', 'aviso')
      let pid = proyectoId
      if (interp.codigo) {
        const r = await resolverProyecto(interp, ctx)
        if (r.ninguno) return texto(r.ninguno, 'aviso')
        pid = r.proyecto.id
      }
      const datos = await obtenerLista('acuerdos', { modo: interp.modo, desde: periodo?.desde, hasta: periodo?.hasta, proyecto_id: pid })
      const titulo = interp.modo === 'ultima' ? (datos.acta ? `Acuerdos del ${datos.acta.codigo} (${datos.acta.proyecto})` : 'Acuerdos de la última reunión')
        : interp.modo === 'proximos' ? 'Próximos compromisos sin cumplir' : `Acuerdos pendientes${periodo ? ` · reuniones de ${periodo.etiqueta.toLowerCase()}` : ''}`
      const vacio = interp.modo === 'ultima' && !datos.acta ? 'No hay actas registradas en sus proyectos.'
        : interp.modo === 'proximos' ? 'No hay compromisos pendientes con fecha próxima. Las actas registran reuniones ya realizadas: el sistema no agenda reuniones futuras.'
          : 'No hay acuerdos pendientes.'
      return { tipo: 'acuerdos', titulo, datos, vacio }
    }

    case 'constancia': {
      if (interp.modo === 'verificar') {
        const datos = await obtenerLista('constancias', { codigo: interp.codigo })
        return { tipo: 'constancia', datos }
      }
      if (perfil === 'contraparte' || !puede('proyectos')) return texto('Puede verificar una constancia escribiendo su código, por ejemplo "verificar CST-2026-0001".', 'info')
      const datos = await obtenerLista('constancias', { desde: periodo?.desde, hasta: periodo?.hasta })
      return { tipo: 'constancias', titulo: `${e('termino.constancia', 'plural')} emitidas${periodo ? ` · ${periodo.etiqueta}` : ''}`, datos }
    }

    case 'proyecto': {
      const r = await resolverProyecto(interp, ctx)
      if (r.ninguno) return texto(r.ninguno, 'aviso')
      if (r.opciones) return elegir('Encontré varios proyectos. ¿Cuál quiere ver?', r.opciones, 'ficha', { termino: interp.termino })
      if (r.elegido && interp.termino && debeAprender(interp.termino, r.elegido)) aprenderAlias(interp.termino, 'proyecto', r.proyecto.id)
      return responderFicha(r.proyecto, ctx)
    }

    case 'persona':
      return responderPersona(interp, ctx)

    case 'navegar':
      return responderNavegar(interp, ctx)

    default: {
      const indice = await obtenerIndice(ctx.rolId)
      const alias = await obtenerAlias(ctx.rolId).catch(() => [])
      const resultados = buscar(indice, interp.termino, alias)
      if (resultados.length === 0) {
        return texto(`No encontré proyectos, entidades ni personas que coincidan con "${interp.termino}". Pruebe con otra palabra, el código del proyecto o escriba "ayuda".`, 'aviso')
      }
      return elegir(`Resultados para "${interp.termino}"`, resultados, 'ver', { termino: interp.termino })
    }
  }
}

async function responderPersona(interp, ctx) {
  const indice = await obtenerIndice(ctx.rolId)
  const alias = await obtenerAlias(ctx.rolId).catch(() => [])

  if (interp.subtipo === 'jefe_de' || interp.subtipo === 'consultores_de') {
    const r = await resolverProyecto(interp, ctx)
    if (r.ninguno) return texto(r.ninguno, 'aviso')
    if (r.opciones) return elegir('Encontré varios proyectos. ¿De cuál?', r.opciones, interp.subtipo, { termino: interp.termino })
    return equipoDe(r.proyecto, interp.subtipo, ctx)
  }

  const tipos = interp.subtipo === 'contacto_de' ? ['entidad'] : interp.subtipo === 'proyectos_de' ? ['usuario'] : ['usuario', 'entidad']
  const resultados = buscar(indice, interp.termino, alias, { tipos })
  if (resultados.length === 0) {
    const que = tipos.length === 1 && tipos[0] === 'entidad' ? 'entidades' : 'personas'
    return texto(`No encontré ${que} que coincidan con "${interp.termino}" entre las que usted puede ver.`, 'aviso')
  }
  if (resultados.length === 1 || resultados[0].puntaje >= resultados[1].puntaje + 50) {
    if (debeAprender(interp.termino, resultados[0])) aprenderAlias(interp.termino, resultados[0].tipo, resultados[0].id)
    return verElemento(resultados[0], ctx)
  }
  return elegir(`¿A quién se refiere con "${interp.termino}"?`, resultados, 'ver', { termino: interp.termino })
}

async function equipoDe(proyecto, subtipo, ctx) {
  const datos = await obtenerContexto(proyecto.id)
  const jefes = datos.equipo.filter((i) => i.tipo === 'jefe')
  const consultores = datos.equipo.filter((i) => i.tipo === 'consultor')
  const lista = subtipo === 'jefe_de' ? jefes : consultores
  const rol = subtipo === 'jefe_de' ? ctx.e('rol.jefe', 'plural') : ctx.e('rol.consultor', 'plural')
  return { tipo: 'equipo', titulo: `${rol} de ${datos.proyecto.codigo}`, proyecto: datos.proyecto, lista, vacio: `El proyecto no tiene ${rol.toLowerCase()} asignados.` }
}

/** Ficha de un elemento del indice (proyecto, entidad o persona). */
export async function verElemento(elemento, ctx) {
  if (elemento.tipo === 'proyecto') return responderFicha(elemento.registro || { id: elemento.id }, ctx)
  if (elemento.tipo === 'usuario') return { tipo: 'persona', datos: await obtenerUsuario(elemento.id) }
  return { tipo: 'persona', datos: await obtenerEntidad(elemento.id) }
}

/** La persona eligio una opcion de una tarjeta "elegir". Aprende el alias si corresponde. */
export async function continuarEleccion(mensaje, opcion, ctx) {
  const { proposito, extra } = mensaje
  if (extra?.termino && ['proyecto', 'entidad', 'usuario'].includes(opcion.tipo) && debeAprender(extra.termino, opcion)) {
    aprenderAlias(extra.termino, opcion.tipo, opcion.id)
  }
  switch (proposito) {
    case 'ir_proyecto':
      return confirmarIr(ctx, { destino: 'proyecto', parametros: { id: opcion.id }, pestana: extra.pestana || undefined, consulta: extra.pestana ? { pestana: extra.pestana } : null, nombre: opcion.codigo })
    case 'ir_entregable':
      return confirmarIr(ctx, { destino: 'entregable', parametros: { id: opcion.id }, nombre: `"${opcion.nombre}"` })
    case 'jefe_de':
    case 'consultores_de':
      return equipoDe({ id: opcion.id }, proposito, ctx)
    default:
      return verElemento(opcion, ctx)
  }
}

/** Busca en el indice un proyecto por id (para el boton "Preguntar al asistente"). */
export async function proyectoDelIndice(id, ctx) {
  const indice = await obtenerIndice(ctx.rolId)
  return elementosIndice(indice).find((x) => x.tipo === 'proyecto' && x.id === Number(id))?.registro || null
}
