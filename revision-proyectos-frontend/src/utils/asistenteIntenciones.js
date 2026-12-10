/*
 * Interprete de preguntas del asistente (por reglas, sin servidor ni servicios externos).
 * interpretar(texto) devuelve { intencion, termino?, periodo?, codigo?, destino?, modo?, subtipo? }.
 * Las reglas van de la mas especifica a la mas general; "buscar" es la intencion por defecto.
 */

// ---------------------------------------------------------------------------
// Normalizacion
// ---------------------------------------------------------------------------

/** Minusculas, sin tildes, sin signos ¿?¡!.,; (y comillas, dos puntos, parentesis) y espacios colapsados. */
export function normalizar(texto) {
  return String(texto ?? '')
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[¿?¡!.,;:"'()«»“”]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const MULETILLAS = [
  'por favor', 'porfavor', 'porfa', 'dime', 'digame', 'quiero saber', 'quisiera saber', 'necesito saber', 'me gustaria saber',
  'me puedes decir', 'me podrias decir', 'puedes decirme', 'podrias decirme', 'me dices', 'oye', 'hola', 'buenos dias',
  'buenas tardes', 'buenas noches', 'buenas', 'muestrame', 'muestreme', 'ensename', 'asistente', 'una pregunta',
  'y', 'ok', 'bueno', 'ya',
]

const RE_MULETILLA = new RegExp(`^(?:${MULETILLAS.map((m) => m.replace(/ /g, '\\s')).join('|')})\\b\\s*`)

/** Quita las muletillas iniciales (pueden ir varias seguidas: "hola, por favor dime ..."). */
export function quitarMuletillas(texto) {
  let actual = texto
  for (let i = 0; i < 6; i++) {
    const siguiente = actual.replace(RE_MULETILLA, '').trim()
    if (siguiente === actual) break
    actual = siguiente
  }
  return actual
}

// ---------------------------------------------------------------------------
// Fechas (siempre en hora de Lima)
// ---------------------------------------------------------------------------

/** Fecha de hoy en Lima como "YYYY-MM-DD". */
export function hoyLima(fecha = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(fecha).map((x) => [x.type, x.value]))
  return `${p.year}-${p.month}-${p.day}`
}

const aDia = (iso) => {
  const [a, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d))
}
const aIso = (fecha) => fecha.toISOString().slice(0, 10)
const sumarDias = (iso, dias) => {
  const f = aDia(iso)
  f.setUTCDate(f.getUTCDate() + dias)
  return aIso(f)
}

const PERIODOS = [
  // [expresion, etiqueta, calculo(hoy) => [desde, hasta]]
  [/\b(?:proxim[oa]s?|siguientes?)\s(?:7|siete)\sdias\b|\bproxima\ssemana\b|\ben\sla\ssemana\sque\sviene\b/, 'Próximos 7 días', (h) => [h, sumarDias(h, 7)]],
  [/\b(?:esta|en\sla|de\sla|esa)\ssemana\b|\bsemanal\b/, 'Esta semana', (h) => {
    const dia = aDia(h).getUTCDay() // 0 domingo
    const lunes = sumarDias(h, dia === 0 ? -6 : 1 - dia)
    return [lunes, sumarDias(lunes, 6)]
  }],
  [/\b(?:el\s)?mes\s(?:pasado|anterior)\b/, 'Mes pasado', (h) => {
    const f = aDia(h)
    const inicio = new Date(Date.UTC(f.getUTCFullYear(), f.getUTCMonth() - 1, 1))
    const fin = new Date(Date.UTC(f.getUTCFullYear(), f.getUTCMonth(), 0))
    return [aIso(inicio), aIso(fin)]
  }],
  [/\b(?:este|del|en\sel)\smes\b|\beste\smes\b/, 'Este mes', (h) => {
    const f = aDia(h)
    return [aIso(new Date(Date.UTC(f.getUTCFullYear(), f.getUTCMonth(), 1))), aIso(new Date(Date.UTC(f.getUTCFullYear(), f.getUTCMonth() + 1, 0)))]
  }],
  [/\b(?:este|del|en\sel)\s(?:ano|anio)\b/, 'Este año', (h) => [`${h.slice(0, 4)}-01-01`, `${h.slice(0, 4)}-12-31`]],
  [/\bayer\b/, 'Ayer', (h) => [sumarDias(h, -1), sumarDias(h, -1)]],
  [/\bhoy\b|\bel\sdia\sde\shoy\b/, 'Hoy', (h) => [h, h]],
]

/** Reconoce el periodo de la frase: { etiqueta, desde, hasta, texto } o null. */
export function detectarPeriodo(texto, hoy = hoyLima()) {
  const t = normalizar(texto)
  for (const [re, etiqueta, calcular] of PERIODOS) {
    const m = t.match(re)
    if (m) {
      const [desde, hasta] = calcular(hoy)
      return { etiqueta, desde, hasta, texto: m[0] }
    }
  }
  return null
}

/** Periodo por defecto de "vencimientos": lo ya vencido y los proximos 7 dias. */
export function periodoVencimientos(hoy = hoyLima()) {
  return { etiqueta: 'Vencidos y próximos 7 días', desde: null, hasta: sumarDias(hoy, 7), porDefecto: true }
}

// ---------------------------------------------------------------------------
// Codigos PIA-AAAA-0000 y CST-AAAA-0000 (en minusculas o sin guiones)
// ---------------------------------------------------------------------------

const escapar = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Busca un codigo con el prefijo dado: "pia 2026 1", "pia20260001" -> "PIA-2026-0001". */
export function extraerCodigo(texto, prefijo) {
  const p = escapar(normalizar(prefijo))
  const m = normalizar(texto).match(new RegExp(`(?:^|[^a-z0-9])(${p})\\s?-?\\s?(\\d{4})\\s?-?\\s?(\\d{1,4})(?![0-9])`))
  if (!m) return null
  return `${prefijo.toUpperCase()}-${m[2]}-${m[3].padStart(4, '0')}`
}

function quitarCodigo(t, prefijo) {
  const p = escapar(normalizar(prefijo))
  return t.replace(new RegExp(`(?:^|\\s)${p}\\s?-?\\s?\\d{4}\\s?-?\\s?\\d{1,4}(?![0-9])`), ' ').replace(/\s+/g, ' ').trim()
}

// ---------------------------------------------------------------------------
// Termino buscado
// ---------------------------------------------------------------------------

const ARTICULOS = /^(?:(?:el|la|los|las|un|una|unos|unas|lo|al|del|de|sobre|acerca|para|por|a|en|que|cual|cuales|hay)\s)+/
const COLAS = /(?:\s(?:del|de\sla|de|el|la|los|las)?\s?(?:proyecto|proyectos|entidad|entidades|usuario|usuarios|persona|hay|ahora|actualmente|por\sfavor))+$/

/** Quita articulos iniciales y colas como "del proyecto", "de la entidad" o "hay". */
export function limpiarTermino(texto) {
  let t = normalizar(texto)
  for (let i = 0; i < 4; i++) {
    const antes = t
    t = t.replace(ARTICULOS, '').replace(COLAS, '').replace(/^(?:proyecto|entidad|usuario)\s/, '').trim()
    if (/^(?:proyectos?|entidad(?:es)?|usuarios?|personas?)$/.test(t)) t = ''
    if (t === antes) break
  }
  return t
}

// ---------------------------------------------------------------------------
// Guias paso a paso (COMO_HACER)
// ---------------------------------------------------------------------------

/**
 * Guias tomadas del manual de uso (docs/manual) y verificadas contra las pantallas.
 * claves: palabras (normalizadas) que activan la guia; cuantas mas coincidan, mejor.
 * texto: funcion que recibe e() para usar los nombres configurados de roles y terminos.
 */
export const COMO_HACER = [
  {
    id: 'subir_entregable', claves: ['subir', 'subo', 'entregar', 'entrego', 'enviar', 'envio', 'cargar', 'adjuntar', '~entregable', '~trabajo', '~avance', '~archivo'],
    titulo: (e) => `Entregar un ${e('termino.entregable').toLowerCase()} para revisión`,
    pasos: (e) => [
      `Abra el menú ${e('menu.entregables')} (pestaña Por atender) y elija el ${e('termino.entregable').toLowerCase()} en estado Pendiente u Observado.`,
      'Lea las Instrucciones y la Fecha límite.',
      'Escriba un mensaje en el cuadro de texto y pulse Adjuntar archivos (hasta 10 archivos de 25 MB).',
      'Marque la casilla "Entregar para revisión" y pulse Entregar.',
      `El ${e('termino.entregable').toLowerCase()} pasa a En revisión y su ${e('rol.jefe').toLowerCase()} lo ve en su bandeja.`,
    ],
    nota: 'Si sube un archivo con el mismo nombre que uno anterior, queda como nueva versión (v2, v3...). Sin la casilla marcada solo se agrega un mensaje al hilo.',
    modulo: 'entregables', ruta: 'entregables',
  },
  {
    id: 'corregir_observado', claves: ['corregir', 'corrijo', 'observado', 'observacion', 'observaciones', 'subsanar', 'levantar'],
    titulo: (e) => `Corregir un ${e('termino.entregable').toLowerCase()} observado`,
    pasos: (e) => [
      `Abra el ${e('termino.entregable').toLowerCase()} en estado Observado y lea la observación en el hilo.`,
      'Escriba su respuesta y adjunte la versión corregida.',
      'Marque "Entregar para revisión" y pulse Entregar.',
    ],
    modulo: 'entregables', ruta: 'entregables',
  },
  {
    id: 'calificar', claves: ['calificar', 'califico', 'calificacion', 'nota', 'notas', 'rubrica', 'completar', 'evaluar', 'evaluo', 'puntaje'],
    titulo: (e) => `Calificar un ${e('termino.entregable').toLowerCase()} con la ${e('termino.rubrica').toLowerCase()}`,
    pasos: (e) => [
      `Antes, declare si tiene ${e('termino.conflicto').toLowerCase()} en el proyecto (aviso "Declarar ahora" en la ficha del proyecto).`,
      `Abra el ${e('termino.entregable').toLowerCase()} entregado (estado En revisión) desde la bandeja de ${e('menu.entregables')}.`,
      'Pulse "Completar y calificar".',
      `Escriba la nota de cada criterio de la ${e('termino.rubrica').toLowerCase()}; el sistema calcula la nota final ponderada y el nivel.`,
      'Agregue un comentario (opcional) y pulse "Completar y calificar".',
    ],
    nota: `Solo se completa lo que el ${e0('rol.consultor')} ya entregó. Si necesita correcciones, envíe un mensaje con la casilla "Enviar como observación".`,
    modulo: 'entregables', ruta: 'entregables',
  },
  {
    id: 'observar', claves: ['observar', 'observo', 'devolver', 'rechazar', 'rechazo'],
    titulo: (e) => `Observar un ${e('termino.entregable').toLowerCase()}`,
    pasos: () => [
      'Abra el entregable en revisión y escriba la observación (puede adjuntar archivos).',
      'Marque la casilla "Enviar como observación" y pulse Enviar.',
      'El entregable queda Observado y el responsable recibe una notificación.',
    ],
    modulo: 'entregables', ruta: 'entregables',
  },
  {
    id: 'conflicto', claves: ['conflicto', 'interes', 'declarar', 'declaro', 'declaracion', 'imparcialidad'],
    titulo: (e) => `Declarar ${e('termino.conflicto').toLowerCase()}`,
    pasos: (e) => [
      'Abra el proyecto: si aún no declaró, verá el aviso con el enlace "Declarar ahora".',
      'Elija "No tengo conflicto de interés" o "Sí tengo un conflicto de interés" (en ese caso descríbalo, mínimo 10 caracteres).',
      'Pulse "Enviar declaración".',
      `Mientras no declare, como ${e('rol.jefe').toLowerCase()} no puede observar, calificar ni aprobar fases.`,
    ],
    nota: 'La declaración no se puede cambiar después. Si declara conflicto, un administrador lo atiende.',
    modulo: 'proyectos', ruta: 'proyectos',
  },
  {
    id: 'aprobar_fase', claves: ['aprobar', 'apruebo', 'aprobacion', '~fase', 'cerrar fase', 'pasar de fase', 'siguiente fase'],
    titulo: (e) => `Aprobar una ${e('termino.fase').toLowerCase()}`,
    pasos: (e) => [
      `Solo el ${e('cargo.jefe_principal').toLowerCase()} aprueba, y debe haber declarado sin conflicto.`,
      `Abra el proyecto, pestaña "Fases y ${e('termino.entregable', 'plural').toLowerCase()}".`,
      `Cuando todos los ${e('termino.entregable', 'plural').toLowerCase()} obligatorios de la ${e('termino.fase').toLowerCase()} actual estén Completados (y el informe de hito, si se exige), aparece "Aprobar fase".`,
      'Pulse "Aprobar fase", escriba la nota de todos los criterios de la rúbrica y un comentario, y confirme.',
      `La ${e('termino.fase').toLowerCase()} queda Aprobada y la siguiente pasa a En curso; si era la última, el proyecto culmina.`,
    ],
    modulo: 'entregables', ruta: 'proyectos',
  },
  {
    id: 'reabrir_fase', claves: ['reabrir', 'reabro', 'reapertura', 'volver a abrir', '~fase'],
    titulo: (e) => `Reabrir una ${e('termino.fase').toLowerCase()}`,
    pasos: (e) => [
      `El ${e('cargo.jefe_principal').toLowerCase()} o el administrador abre el proyecto, pestaña "Fases y ${e('termino.entregable', 'plural').toLowerCase()}".`,
      `En la última ${e('termino.fase').toLowerCase()} aprobada pulse "Reabrir".`,
      'Escriba el motivo (mínimo 10 caracteres) y confirme con "Reabrir fase".',
      'La fase se trabaja en un nuevo ciclo y su nota anterior queda anulada.',
    ],
    nota: 'Solo se reabre la última fase aprobada: para una anterior, primero reabra las posteriores. Un entregable completado se reabre con "Reabrir" (vuelve a Observado y pierde la nota).',
    modulo: 'entregables', ruta: 'proyectos',
  },
  {
    id: 'reprogramar', claves: ['reprogramar', 'reprogramo', 'reprogramacion', 'cambiar fechas', 'mover fechas', 'prorroga', 'ampliar plazo', '~cronograma', '~actividad'],
    titulo: (e) => `Reprogramar una ${e('termino.actividad').toLowerCase()} del ${e('termino.cronograma').toLowerCase()}`,
    pasos: (e) => [
      `En la ficha del proyecto, pestaña ${e('termino.cronograma')}, pulse el nombre de su actividad.`,
      'Marque "Pedir reprogramación", indique Nuevo inicio, Nuevo fin y el Motivo (mínimo 10 caracteres).',
      'Pulse "Enviar solicitud".',
      `El ${e('rol.jefe').toLowerCase()} la aprueba o rechaza en el bloque "Solicitudes de reprogramación"; al aprobar cambian las fechas y la línea base se conserva.`,
    ],
    nota: 'Solo el responsable de la actividad la pide y solo puede haber una solicitud pendiente por actividad. Para actualizar el avance, mueva la barra Avance y pulse "Guardar avance".',
    modulo: 'proyectos', ruta: 'proyectos',
  },
  {
    id: 'registrar_acta', claves: ['acta', 'actas', 'reunion', 'registrar acta', '~acuerdo', '~acuerdos', 'minuta'],
    titulo: (e) => `Registrar un ${e('termino.acta').toLowerCase()} de reunión`,
    pasos: (e) => [
      `Menú ${e('menu.actas')} (o pestaña Actas del proyecto) y pulse "Registrar ${e('termino.acta').toLowerCase()}".`,
      'Complete Fecha (no futura), Hora de inicio y fin, Modalidad y Lugar.',
      'Escriba la Agenda y el Desarrollo.',
      'Agregue los Participantes y los Acuerdos (descripción, responsable, fecha de compromiso).',
      'Guarde: recibe un número correlativo (ACT-001...) y se notifica a los participantes.',
    ],
    nota: `Registran el administrador y los ${e0('rol.jefe', 'plural')} del proyecto. Los acuerdos se marcan como cumplidos desde el detalle del acta.`,
    modulo: 'actas', ruta: 'actas',
  },
  {
    id: 'medicion', claves: ['medicion', 'medir', 'mido', '~indicador', '~indicadores', '~valor', '~meta', 'registrar valor'],
    titulo: (e) => `Registrar una ${e('termino.medicion').toLowerCase()} de un ${e('termino.indicador').toLowerCase()}`,
    pasos: (e) => [
      `En la ficha del proyecto, pestaña ${e('termino.indicador', 'plural')}, pulse "Registrar valor" en el indicador.`,
      'Indique la Fecha (no futura), el valor medido, un comentario y, si tiene, la evidencia (hasta 5 archivos).',
      'Pulse Registrar: el sistema informa el cumplimiento de la meta.',
    ],
    modulo: 'proyectos', ruta: 'proyectos',
  },
  {
    id: 'emitir_constancia', claves: ['emitir', 'emito', 'generar', '~constancia', 'certificado', 'anular'],
    titulo: (e) => `Emitir una ${e('termino.constancia').toLowerCase()}`,
    pasos: (e) => [
      'Lo hace el administrador. Abra un proyecto Culminado (todas sus fases aprobadas).',
      `Vaya a la pestaña ${e('termino.constancia')} y pulse "Emitir ${e('termino.constancia').toLowerCase()}".`,
      'Se genera el código CST-AAAA-0000 con la nota final; descárguela con PDF.',
      'Para corregir una emisión, use Anular (motivo de al menos 10 caracteres) y emita otra.',
    ],
    nota: 'Un proyecto tiene una sola constancia vigente. También puede emitir las de los integrantes con "Emitir las pendientes".',
    modulo: 'proyectos', ruta: 'proyectos',
  },
  {
    id: 'verificar_constancia', claves: ['verificar', 'verifico', 'validar', 'autenticidad', '~qr', '~constancia', '~codigo'],
    titulo: (e) => `Verificar una ${e('termino.constancia').toLowerCase()}`,
    pasos: () => [
      'Escanee el código QR impreso en la constancia, o entre al portal en "Verificar constancia".',
      'Escriba el código de verificación (por ejemplo CST-2026-0001) y pulse Verificar.',
      'El resultado indica si es válida, si fue anulada o si no existe.',
    ],
    nota: 'También puede escribir aquí "verificar CST-2026-0001".',
    ruta: 'verificar',
  },
  {
    id: 'papelera', claves: ['restaurar', 'restauro', 'recuperar', 'recupero', 'papelera', 'eliminado', 'borrado', 'borre', 'elimine'],
    titulo: (e) => `Restaurar desde la ${e('menu.papelera')}`,
    pasos: (e) => [
      `Menú Seguridad > ${e('menu.papelera')} (solo administrador).`,
      'Filtre por tipo (Proyectos, Entregables, Actas, Usuarios...).',
      'En el registro, abra el menú de acciones, elija "Restaurar registro" y confirme.',
      'El registro vuelve a su módulo con los mismos datos; la acción queda en el historial.',
    ],
    nota: 'Si el registro depende de otro eliminado (por ejemplo, un proyecto de una entidad en la Papelera), primero restaure el otro.',
    modulo: 'papelera', ruta: 'papelera',
  },
  {
    id: 'dos_pasos', claves: ['dos pasos', '2fa', 'doble factor', 'verificacion en dos pasos', 'autenticador', 'authenticator', 'seguridad de mi cuenta'],
    titulo: () => 'Activar la verificación en dos pasos',
    pasos: () => [
      'Vaya a Mi perfil y, en "Verificación en dos pasos", pulse "Activar verificación en dos pasos".',
      'Si se lo pide, confirme con su contraseña.',
      'En el teléfono, agregue una cuenta en la aplicación autenticadora y escanee el código QR.',
      'Escriba los 6 dígitos que muestra la aplicación y pulse Activar.',
      'Guarde sus códigos de recuperación (Copiar o Guardar en archivo) y pulse "Ya los guardé".',
    ],
    ruta: 'perfil',
  },
  {
    id: 'cambiar_password', claves: ['contrasena', 'password', 'clave', 'cambiar contrasena', 'olvide'],
    titulo: () => 'Cambiar la contraseña',
    pasos: () => [
      'Abra el menú de su usuario (arriba a la derecha) y elija "Cambiar contraseña".',
      'Escriba su contraseña actual y la nueva dos veces, cumpliendo los requisitos que se muestran.',
      'Si la olvidó, en la pantalla de ingreso use "¿Olvidó su contraseña?".',
    ],
  },
]

/** Nombre de etiqueta en minusculas para las notas (se resuelve al mostrar la guia). */
function e0(clave, forma = 'singular') {
  return `{{${clave}|${forma}}}`
}

/** Reemplaza los marcadores {{clave|forma}} de las notas por la etiqueta configurada. */
export function resolverMarcadores(texto, e) {
  return String(texto || '').replace(/\{\{([a-z_.]+)\|([a-z]+)\}\}/g, (_, clave, forma) => e(clave, forma).toLowerCase())
}

/** Guia que mejor coincide con la frase (o null). */
export function buscarGuia(texto) {
  const t = ` ${normalizar(texto)} `
  let mejor = null
  let puntaje = 0
  for (const guia of COMO_HACER) {
    let p = 0
    let parcial = false
    for (const marcada of guia.claves) {
      // "~palabra": sustantivo comun a varias guias, pesa menos que el verbo.
      const debil = marcada.startsWith('~')
      const clave = debil ? marcada.slice(1) : marcada
      const raiz = clave.length > 5 ? clave.slice(0, -1) : clave
      if (t.includes(` ${clave} `)) p += debil ? 1 : clave.includes(' ') ? 4 : 3
      else if (!debil && !parcial && t.includes(` ${raiz}`)) {
        // Las coincidencias por raiz cuentan una sola vez por guia.
        parcial = true
        p += 1
      }
    }
    if (p > puntaje) {
      puntaje = p
      mejor = guia
    }
  }
  return puntaje >= 2 ? mejor : null
}

// ---------------------------------------------------------------------------
// Atajos por perfil
// ---------------------------------------------------------------------------

/** 4 preguntas sugeridas segun el perfil (administrador, jefe, consultor, contraparte). */
export function atajos(perfil) {
  const comunes = ['¿Qué vence esta semana?']
  const porPerfil = {
    consultor: ['¿Qué tengo pendiente?', '¿Actividades atrasadas?', '¿Cómo subo un entregable?'],
    jefe: ['¿Qué tengo por revisar?', '¿Acuerdos pendientes?', '¿Cómo califico un entregable?'],
    administrador: ['¿Cómo van los proyectos?', '¿Actividades atrasadas?', '¿Constancias emitidas este año?'],
    contraparte: ['¿Cómo van los proyectos?', '¿Actividades atrasadas?', '¿Cómo verifico una constancia?'],
  }
  const lista = porPerfil[perfil] || porPerfil.consultor
  // La contraparte no ve entregables: su atajo comun es el resumen.
  return perfil === 'contraparte' ? lista.concat('¿Qué puedes hacer?') : [lista[0], ...comunes, ...lista.slice(1)]
}

// ---------------------------------------------------------------------------
// Reglas
// ---------------------------------------------------------------------------

const RE_SALUDO = /^(?:hola|holi|hey|buenas|buenos dias|buenas tardes|buenas noches|saludos|que tal)$/
const RE_AYUDA = /\b(?:ayuda|ayudame|que puedes hacer|que sabes hacer|que haces|como te uso|como funcionas|como usar(?:te)? el asistente|para que sirves|comandos|opciones|que te puedo preguntar|que puedo preguntar)\b/
const RE_COMO_ESTADO = /^(?:como|que tal)\s(?:va|van|vamos|esta|estan|anda|andan|marcha|marchan|avanza|avanzan|sigue|siguen|va el|van los)\b/
const RE_COMO = /^(?:como|de que manera|de que forma|que pasos|cuales son los pasos|pasos para|que debo hacer para|que hago para|como hago|como se|como puedo|donde)\b/
const RE_NAVEGAR = /^(?:ir|vamos|llevame|llevarme|lleveme|abre|abreme|abrir|abra|quiero ir|quiero ver|quiero abrir|ensename la pantalla|navega|navegar|muestrame la pantalla|ve)\b(?:\s(?:al|a|hacia)\b)?\s?/
const RE_REVISION = /\b(?:por revisar|en revision|para revisar|a revisar|que reviso|revisar|me falta calificar|por calificar|falta calificar|sin calificar|pendientes? de revision|bandeja de revision|esperan revision|entregas recibidas)\b/
const RE_ACUERDOS = /\b(?:acuerdos?|acordo|acordamos|acordaron|compromisos?|reunion(?:es)?|ultima acta|proxima reunion)\b/
const RE_CRONOGRAMA = /\b(?:actividad(?:es)?|cronograma|gantt|hitos?|tareas del cronograma)\b/
const RE_VENCIMIENTOS = /\b(?:vencid[oa]s?|vence|vencen|vencer|vencimientos?|atrasad[oa]s?|retrasad[oa]s?|pendientes?|por entregar|me toca|tengo que entregar|plazos?|fecha limite|que debo|que me falta)\b/
const RE_ENTREGABLES = /\bentregables?\b|\bentregas?\b/
const RE_RESUMEN = /\b(?:resumen|como van|como vamos|como estan|como va todo|estado general|panorama|situacion general|indicadores generales|kpis?|cuantos proyectos|cuantos hay|proyectos en (?:ejecucion|rojo|ambar|verde|riesgo|borrador)|semaforo general|en rojo|en riesgo|avance general)\b/
const RE_CONSTANCIA = /\b(?:constancias?|certificados?)\b/
const RE_PROYECTO_FICHA = /^(?:como va|como esta|como avanza|como sigue|avance|en que fase (?:esta|va|se encuentra)|fase de|fase actual de|ficha|estado|situacion|informacion|info|detalle|datos|resumen) (?:de |del |la |el )?(?:proyecto )?(.+)$/
const RE_PERSONA_PROYECTOS = /^(?:en (?:que|cuales) proyectos? (?:esta|participa|trabaja|tiene|es)|proyectos de|que proyectos tiene|donde (?:esta|participa|trabaja))\s(.+)$/
const RE_PERSONA_ROL = /^quien(?:es)? (?:es|son) (?:el |la |los |las )?(\S+(?: principal)?) (?:del? |en )(?:la |el )?(?:proyecto )?(.+)$/
const RE_CONTACTO = /^(?:(?:datos de )?contactos?|telefono|correo|email|celular|datos) (?:de |del |de la )?(?:la |el )?(?:entidad )?(.+)$/
const RE_QUIEN_ES = /^quien es (.+)$/

/** Palabras de rol: las del sistema mas las etiquetas configuradas (normalizadas). */
function palabrasRol(etiquetas, rol) {
  const base = rol === 'jefe' ? ['jefe', 'jefes', 'asesor', 'asesora', 'asesores', 'revisor', 'responsable'] : ['consultor', 'consultores', 'consultora', 'investigador', 'investigadora', 'investigadores', 'equipo']
  const extra = (etiquetas?.[rol] || []).map(normalizar).filter(Boolean)
  return [...base, ...extra, ...extra.map((x) => `${x}s`)]
}

const DESTINOS = [
  // [expresion, destino, es pestana del proyecto]
  [/\bcronograma|gantt|actividades\b/, 'cronograma', true],
  [/\bfases?\b/, 'fases', true],
  [/\bindicadores?\b/, 'indicadores', true],
  [/\bconstancias?\b/, 'constancia', true],
  [/\bdocumentos?\b/, 'documentos', true],
  [/\bequipo\b/, 'equipo', true],
  [/\bcalificaciones\b/, 'calificaciones', true],
  [/\bconsultas\b/, 'consultas', true],
  [/\bresultados\b/, 'resultados', true],
  [/\bconformidad(?:es)?\b/, 'conformidades', true],
  [/\bactas?\b|\breuniones?\b/, 'actas', true],
  [/\bentregables?\b|\bbandeja\b/, 'entregable', false],
  [/\breportes?\b|\binformes?\b/, 'reportes', false],
  [/\bpapelera\b/, 'papelera', false],
  [/\bperfil\b/, 'perfil', false],
  [/\bnotificaciones\b/, 'notificaciones', false],
  [/\busuarios\b/, 'usuarios', false],
  [/\bentidades\b/, 'entidades', false],
  [/\bpanel\b|\binicio\b/, 'panel', false],
  [/\bhistorial\b|\bbitacora\b/, 'historial', false],
  [/\bayuda\b|\bmanual\b/, 'ayuda', false],
  [/\bproyectos?\b/, 'proyecto', false],
]

function detectarDestino(t) {
  for (const [re, destino, pestana] of DESTINOS) {
    if (re.test(t)) return { destino, pestana }
  }
  return { destino: null, pestana: false }
}

/**
 * Interpreta una frase. opciones:
 *  - hoy: "YYYY-MM-DD" (para pruebas; por defecto la fecha de Lima)
 *  - prefijos: { proyecto: 'PIA', constancia: 'CST' }
 *  - etiquetas: { jefe: ['Asesor'], consultor: ['Investigador'] } (nombres configurados de los roles)
 */
export function interpretar(texto, opciones = {}) {
  const hoy = opciones.hoy || hoyLima()
  const prefProyecto = opciones.prefijos?.proyecto || 'PIA'
  const prefConstancia = opciones.prefijos?.constancia || 'CST'
  const original = normalizar(texto)
  if (!original) return { intencion: 'ayuda' }
  if (RE_SALUDO.test(original)) return { intencion: 'ayuda' }

  const t = quitarMuletillas(original)
  if (!t || RE_SALUDO.test(t)) return { intencion: 'ayuda' }

  const periodo = detectarPeriodo(t, hoy)
  const codigoProyecto = extraerCodigo(t, prefProyecto)
  const codigoConstancia = extraerCodigo(t, prefConstancia)
  let sinCodigo = quitarCodigo(quitarCodigo(t, prefProyecto), prefConstancia)
  const sinPeriodo = periodo ? sinCodigo.replace(periodo.texto, ' ').replace(/\s+/g, ' ').trim() : sinCodigo
  const base = (r) => {
    const res = { ...r }
    if (periodo && !res.periodo) res.periodo = periodo
    if (codigoProyecto && !res.codigo) res.codigo = codigoProyecto
    return res
  }

  // 1. Ayuda
  if (RE_AYUDA.test(t)) {
    const guia = buscarGuia(t)
    return guia ? { intencion: 'como', termino: t, guia: guia.id } : { intencion: 'ayuda' }
  }

  // 2. Navegar ("llevame al cronograma de X", "abre el entregable Y", "ir a reportes")
  if (RE_NAVEGAR.test(t)) {
    const resto = t.replace(RE_NAVEGAR, '').trim()
    const { destino, pestana } = detectarDestino(resto)
    // "quiero ver los entregables vencidos" o "de esta semana" piden una lista, no una pantalla.
    const pideLista = !/^(?:ir|vamos|llevame|llevarme|lleveme|quiero ir|navega|navegar)\b/.test(t)
      && (RE_VENCIMIENTOS.test(resto) || RE_REVISION.test(resto) || !!periodo)
    if ((destino || codigoProyecto) && !pideLista) {
      const sinDestino = resto.replace(/^(?:(?:el|la|los|las|al|a|mi|mis)\s)*/, '')
        .replace(/^(?:cronograma|gantt|actividades|fases?|indicadores?|constancias?|documentos?|equipo|calificaciones|consultas|resultados|conformidad(?:es)?|actas?|reuniones?|entregables?|bandeja|reportes?|informes?|papelera|perfil|notificaciones|usuarios|entidades|panel|inicio|historial|bitacora|ayuda|manual|proyectos?|pantalla|ficha|modulo)\b/, '')
      const termino = limpiarTermino(quitarCodigo(quitarCodigo(sinDestino, prefProyecto), prefConstancia))
      return base({
        intencion: 'navegar',
        destino: destino || 'proyecto',
        pestana: pestana ? destino : undefined,
        termino: termino || undefined,
        codigoConstancia: codigoConstancia || undefined,
      })
    }
  }

  // 3. Como hacer (pero "como va/van" es estado, no guia)
  if (RE_COMO.test(t) && !RE_COMO_ESTADO.test(t)) {
    return { intencion: 'como', termino: t, guia: buscarGuia(t)?.id || null }
  }

  // 4. Constancias
  if (codigoConstancia) return base({ intencion: 'constancia', codigo: codigoConstancia, modo: 'verificar' })
  if (RE_CONSTANCIA.test(t) && !RE_PROYECTO_FICHA.test(sinPeriodo)) {
    return base({ intencion: 'constancia', modo: 'lista' })
  }

  // 5. Persona ("en que proyectos esta X", "quien es el jefe de X", "contacto de X")
  let m = sinPeriodo.match(RE_PERSONA_PROYECTOS)
  if (m) return { intencion: 'persona', subtipo: 'proyectos_de', termino: limpiarTermino(m[1]) }
  m = t.match(RE_PERSONA_ROL)
  if (m) {
    const rol = normalizar(m[1]).replace(/ principal$/, '')
    const esJefe = palabrasRol(opciones.etiquetas, 'jefe').includes(rol)
    const esConsultor = palabrasRol(opciones.etiquetas, 'consultor').includes(rol)
    if (esJefe || esConsultor) {
      return base({ intencion: 'persona', subtipo: esJefe ? 'jefe_de' : 'consultores_de', termino: limpiarTermino(quitarCodigo(m[2], prefProyecto)) || undefined })
    }
  }
  m = sinCodigo.match(RE_CONTACTO)
  if (m && !RE_ENTREGABLES.test(t)) return { intencion: 'persona', subtipo: 'contacto_de', termino: limpiarTermino(m[1]) }

  // 6. Revision (dirigida al jefe)
  if (RE_REVISION.test(t)) return base({ intencion: 'revision' })

  // 7. Acuerdos
  if (RE_ACUERDOS.test(t)) {
    const modo = /\bultima (?:reunion|acta)\b|\bse acordo\b|\bacordamos\b|\bacordaron\b/.test(t) ? 'ultima'
      : /\bproxim[oa]s?\b|\bproxima reunion\b/.test(t) && !periodo ? 'proximos' : 'pendientes'
    return base({ intencion: 'acuerdos', modo })
  }

  // 8. Cronograma
  if (RE_CRONOGRAMA.test(t)) {
    return base({ intencion: 'cronograma', modo: /\b(?:atrasad|retrasad|vencid|demorad)/.test(t) && !periodo ? 'atrasadas' : undefined })
  }

  // 9. Entregables: con periodo o palabras de vencimiento es la lista; con codigo, la ficha
  const hablaDeEntregables = RE_ENTREGABLES.test(t)
  if (RE_VENCIMIENTOS.test(t) || (hablaDeEntregables && periodo)) {
    return base({ intencion: 'vencimientos', periodo: periodo || periodoVencimientos(hoy) })
  }

  // 10. Resumen general
  if (RE_RESUMEN.test(t) && !codigoProyecto) {
    const fichaDe = sinPeriodo.match(RE_PROYECTO_FICHA)
    const objetivo = fichaDe ? limpiarTermino(fichaDe[1]) : ''
    if (!fichaDe || /^(?:todo|todos|los proyectos|proyectos|general|las cosas)$/.test(objetivo) || objetivo === '') return base({ intencion: 'resumen' })
  }

  // 11. Ficha de proyecto
  if (codigoProyecto) return base({ intencion: 'proyecto', codigo: codigoProyecto, seccion: hablaDeEntregables ? 'entregables' : undefined })
  m = sinPeriodo.match(RE_PROYECTO_FICHA)
  if (m) {
    const termino = limpiarTermino(m[1])
    if (termino) return base({ intencion: 'proyecto', termino })
  }

  m = t.match(RE_QUIEN_ES)
  if (m) return { intencion: 'persona', subtipo: 'quien_es', termino: limpiarTermino(m[1]) }

  // 12. Buscar (por defecto)
  sinCodigo = limpiarTermino(sinCodigo.replace(/^(?:busca(?:r|me)?|encuentra|encontrar|hay algo (?:de|sobre)|algo (?:de|sobre)|informacion (?:de|sobre))\s/, ''))
  return { intencion: 'buscar', termino: sinCodigo || t }
}

/** Descripcion corta de cada intencion (tarjeta de ayuda y pruebas). */
export const INTENCIONES = {
  ayuda: 'Saludos y lo que puede preguntar',
  como: 'Guías paso a paso',
  resumen: 'Estado general de los proyectos',
  vencimientos: 'Vencidos y por vencer',
  revision: 'Entregas por revisar',
  cronograma: 'Actividades del cronograma',
  acuerdos: 'Acuerdos de actas',
  proyecto: 'Ficha de un proyecto',
  constancia: 'Verificar o listar constancias',
  persona: 'Personas y entidades',
  navegar: 'Ir a una pantalla',
  buscar: 'Buscar proyectos, entidades o personas',
}
