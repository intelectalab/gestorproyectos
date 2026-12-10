import { describe, expect, it } from 'vitest'
import {
  atajos, buscarGuia, detectarPeriodo, extraerCodigo, interpretar, limpiarTermino, normalizar, quitarMuletillas,
} from '@/utils/asistenteIntenciones'

// Jueves 13 de noviembre de 2026 (fecha fija para que las pruebas no dependan del dia).
const HOY = '2026-11-13'
const i = (texto, extra = {}) => interpretar(texto, { hoy: HOY, ...extra })

describe('normalizacion', () => {
  it('quita tildes, signos y espacios', () => {
    expect(normalizar('  ¿Qué   VENCE, esta semana?! ')).toBe('que vence esta semana')
  })
  it('quita muletillas iniciales encadenadas', () => {
    expect(quitarMuletillas(normalizar('Hola, por favor dime qué tengo pendiente'))).toBe('que tengo pendiente')
    expect(quitarMuletillas('oye muestrame los acuerdos')).toBe('los acuerdos')
  })
})

describe('codigos', () => {
  it('reconoce PIA y CST en minusculas o sin guiones', () => {
    expect(extraerCodigo('como va pia-2026-0001', 'PIA')).toBe('PIA-2026-0001')
    expect(extraerCodigo('como va pia20260003', 'PIA')).toBe('PIA-2026-0003')
    expect(extraerCodigo('ver PIA 2026 12', 'PIA')).toBe('PIA-2026-0012')
    expect(extraerCodigo('verificar cst-2026-0001', 'CST')).toBe('CST-2026-0001')
    expect(extraerCodigo('nada aqui', 'PIA')).toBeNull()
  })
  it('acepta un prefijo configurado', () => {
    expect(i('cómo va inv-2026-0007', { prefijos: { proyecto: 'INV', constancia: 'CST' } })).toMatchObject({ intencion: 'proyecto', codigo: 'INV-2026-0007' })
  })
})

describe('periodos (hora de Lima)', () => {
  it('hoy, ayer', () => {
    expect(detectarPeriodo('lo de hoy', HOY)).toMatchObject({ etiqueta: 'Hoy', desde: HOY, hasta: HOY })
    expect(detectarPeriodo('lo de ayer', HOY)).toMatchObject({ desde: '2026-11-12', hasta: '2026-11-12' })
  })
  it('esta semana va de lunes a domingo', () => {
    expect(detectarPeriodo('qué vence esta semana', HOY)).toMatchObject({ desde: '2026-11-09', hasta: '2026-11-15' })
  })
  it('próximos 7 días', () => {
    expect(detectarPeriodo('en los próximos 7 días', HOY)).toMatchObject({ desde: HOY, hasta: '2026-11-20' })
  })
  it('este mes, mes pasado y este año', () => {
    expect(detectarPeriodo('este mes', HOY)).toMatchObject({ desde: '2026-11-01', hasta: '2026-11-30' })
    expect(detectarPeriodo('del mes pasado', HOY)).toMatchObject({ desde: '2026-10-01', hasta: '2026-10-31' })
    expect(detectarPeriodo('mes pasado', '2026-01-15')).toMatchObject({ desde: '2025-12-01', hasta: '2025-12-31' })
    expect(detectarPeriodo('este año', HOY)).toMatchObject({ desde: '2026-01-01', hasta: '2026-12-31' })
  })
  it('sin periodo devuelve null', () => {
    expect(detectarPeriodo('cómo va el proyecto', HOY)).toBeNull()
  })
})

describe('intenciones', () => {
  const casos = [
    ['ayuda', ['Hola', '¿Qué puedes hacer?', 'ayuda']],
    ['como', ['¿Cómo subo un entregable?', 'cómo califico con la rúbrica', '¿Cómo declaro conflicto de interés?', 'como reprogramo el cronograma']],
    ['resumen', ['¿Cómo van los proyectos?', 'resumen', '¿Cuántos proyectos hay en ejecución?']],
    ['vencimientos', ['¿Qué tengo pendiente?', '¿Qué vence esta semana?', 'entregables atrasados', 'qué está vencido']],
    ['revision', ['¿Qué tengo por revisar?', 'entregables en revisión', 'qué me falta calificar']],
    ['cronograma', ['actividades atrasadas', '¿Qué actividades vencen esta semana?', 'cronograma de PIA-2026-0001']],
    ['acuerdos', ['Acuerdos pendientes', 'qué se acordó en la última reunión', 'próxima reunión']],
    ['proyecto', ['¿Cómo va PIA-2026-0001?', 'avance del proyecto captación hídrica', 'en qué fase está PIA-2026-0002']],
    ['constancia', ['Verificar CST-2026-0001', 'constancias emitidas este mes']],
    ['persona', ['¿En qué proyectos está Luis Paredes?', '¿Quién es el jefe de PIA-2026-0001?', 'contacto de la Municipalidad de Lima']],
    ['navegar', ['quiero ver el proyecto PIA-2026-0001', 'llévame al cronograma de PIA-2026-0001', 'ir a reportes', 'abre el entregable informe de diagnóstico']],
    ['buscar', ['agua de riego', 'municipalidad', 'Rosa Cárdenas']],
  ]
  for (const [intencion, frases] of casos) {
    for (const frase of frases) {
      it(`"${frase}" -> ${intencion}`, () => {
        expect(i(frase).intencion).toBe(intencion)
      })
    }
  }
})

describe('casos ambiguos', () => {
  it('"entregables de esta semana" es vencimientos; "entregables de PIA-2026-0001" es la ficha', () => {
    expect(i('entregables de esta semana')).toMatchObject({ intencion: 'vencimientos', periodo: { etiqueta: 'Esta semana' } })
    expect(i('entregables de PIA-2026-0001')).toMatchObject({ intencion: 'proyecto', codigo: 'PIA-2026-0001', seccion: 'entregables' })
  })
  it('"cómo van los proyectos" es resumen; "cómo subo un entregable" es guía', () => {
    expect(i('cómo van los proyectos').intencion).toBe('resumen')
    expect(i('cómo subo un entregable')).toMatchObject({ intencion: 'como', guia: 'subir_entregable' })
  })
  it('periodo con actividades o acuerdos da la lista aunque haya codigo', () => {
    expect(i('actividades de PIA-2026-0001 de esta semana')).toMatchObject({ intencion: 'cronograma', codigo: 'PIA-2026-0001' })
    expect(i('acuerdos del mes pasado de PIA-2026-0001')).toMatchObject({ intencion: 'acuerdos', codigo: 'PIA-2026-0001' })
  })
  it('"quiero ver los entregables vencidos" pide la lista, no una pantalla', () => {
    expect(i('quiero ver los entregables vencidos').intencion).toBe('vencimientos')
  })
  it('"ayuda para calificar" va a la guía', () => {
    expect(i('ayuda para calificar un entregable')).toMatchObject({ intencion: 'como', guia: 'calificar' })
  })
})

describe('detalles de la interpretacion', () => {
  it('vencimientos sin periodo usa lo vencido y los próximos 7 días', () => {
    expect(i('¿Qué tengo pendiente?').periodo).toMatchObject({ desde: null, hasta: '2026-11-20', porDefecto: true })
  })
  it('acuerdos pendientes del mes pasado', () => {
    expect(i('Acuerdos pendientes del mes pasado')).toMatchObject({ intencion: 'acuerdos', modo: 'pendientes', periodo: { desde: '2026-10-01', hasta: '2026-10-31' } })
    expect(i('qué se acordó en la última reunión').modo).toBe('ultima')
    expect(i('próxima reunión').modo).toBe('proximos')
  })
  it('verificar CST', () => {
    expect(i('Verificar CST-2026-0001')).toMatchObject({ intencion: 'constancia', modo: 'verificar', codigo: 'CST-2026-0001' })
    expect(i('constancias emitidas este mes')).toMatchObject({ intencion: 'constancia', modo: 'lista', periodo: { etiqueta: 'Este mes' } })
  })
  it('persona: términos y subtipos', () => {
    expect(i('¿En qué proyectos está Luis Paredes?')).toMatchObject({ subtipo: 'proyectos_de', termino: 'luis paredes' })
    expect(i('¿Quién es el jefe de PIA-2026-0001?')).toMatchObject({ subtipo: 'jefe_de', codigo: 'PIA-2026-0001' })
    expect(i('quiénes son los consultores del proyecto captación')).toMatchObject({ subtipo: 'consultores_de', termino: 'captacion' })
    expect(i('contacto de la Municipalidad de Lima')).toMatchObject({ subtipo: 'contacto_de', termino: 'municipalidad de lima' })
  })
  it('persona respeta los nombres configurados del rol', () => {
    expect(i('quién es el tutor de PIA-2026-0001', { etiquetas: { jefe: ['Tutor'], consultor: ['Becario'] } })).toMatchObject({ subtipo: 'jefe_de' })
  })
  it('navegar: destino, pestaña y término', () => {
    expect(i('llévame al cronograma de PIA-2026-0001')).toMatchObject({ destino: 'cronograma', pestana: 'cronograma', codigo: 'PIA-2026-0001' })
    expect(i('ir a reportes')).toMatchObject({ destino: 'reportes' })
    const sinProyecto = i('llévame al cronograma')
    expect(sinProyecto).toMatchObject({ intencion: 'navegar', destino: 'cronograma', pestana: 'cronograma' })
    expect(sinProyecto.termino).toBeUndefined()
    expect(i('actividades atrasadas').modo).toBe('atrasadas')
    expect(i('actividades de esta semana').modo).toBeUndefined()
    expect(i('abre el entregable informe de diagnóstico')).toMatchObject({ destino: 'entregable', termino: 'informe de diagnostico' })
  })
  it('el término pierde artículos y colas', () => {
    expect(limpiarTermino('el proyecto de agua de riego')).toBe('agua de riego')
    expect(limpiarTermino('la municipalidad de la entidad')).toBe('municipalidad')
    expect(limpiarTermino('los proyectos hay')).toBe('')
    expect(i('avance del proyecto captación hídrica')).toMatchObject({ intencion: 'proyecto', termino: 'captacion hidrica' })
  })
})

describe('guias y atajos', () => {
  it('encuentra las guías de cada módulo', () => {
    expect(buscarGuia('cómo califico un entregable')?.id).toBe('calificar')
    expect(buscarGuia('cómo apruebo una fase')?.id).toBe('aprobar_fase')
    expect(buscarGuia('cómo reabro una fase')?.id).toBe('reabrir_fase')
    expect(buscarGuia('cómo registro un acta')?.id).toBe('registrar_acta')
    expect(buscarGuia('cómo registro una medición del indicador')?.id).toBe('medicion')
    expect(buscarGuia('cómo emito una constancia')?.id).toBe('emitir_constancia')
    expect(buscarGuia('cómo verifico una constancia')?.id).toBe('verificar_constancia')
    expect(buscarGuia('cómo restauro algo de la papelera')?.id).toBe('papelera')
    expect(buscarGuia('cómo activo la verificación en dos pasos')?.id).toBe('dos_pasos')
    expect(buscarGuia('cómo pido reprogramar una actividad')?.id).toBe('reprogramar')
    expect(buscarGuia('xyz')).toBeNull()
  })
  it('4 atajos por perfil con la pregunta principal primero', () => {
    expect(atajos('consultor')).toHaveLength(4)
    expect(atajos('consultor')[0]).toBe('¿Qué tengo pendiente?')
    expect(atajos('jefe')[0]).toBe('¿Qué tengo por revisar?')
    expect(atajos('administrador')[0]).toBe('¿Cómo van los proyectos?')
    expect(atajos('jefe')).toContain('¿Qué vence esta semana?')
  })
})
