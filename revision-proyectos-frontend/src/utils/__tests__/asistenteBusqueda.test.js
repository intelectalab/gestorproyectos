import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { buscar, debeAprender, elementosIndice, puntuar } from '@/utils/asistenteBusqueda'
import { RUTAS_ASISTENTE, puedeIr, rutaAsistente } from '@/utils/rutasAsistente'

const indice = {
  proyectos: [
    { id: 1, codigo: 'PIA-2026-0001', titulo: 'Mejoramiento de cultivos andinos', linea: 'Agricultura', entidad: 'Municipalidad de Lima', sigla: 'MML', estado_nombre: 'En ejecución', jefe: 'Luis Paredes' },
    { id: 3, codigo: 'PIA-2026-0003', titulo: 'Sistema de captación hídrica', linea: 'Recursos hídricos', entidad: 'Gobierno Regional de Puno', sigla: 'GRP', estado_nombre: 'En ejecución', jefe: 'Marta Salas' },
  ],
  entidades: [{ id: 7, nombre: 'Municipalidad de Lima', sigla: 'MML', ruc: '20131380951' }],
  usuarios: [{ id: 9, nombre: 'Luis Paredes Rojas' }],
}

describe('busqueda local con puntaje', () => {
  it('código exacto suma 90', () => {
    const [p] = elementosIndice(indice)
    expect(puntuar(p, 'pia-2026-0001')).toBeGreaterThanOrEqual(90)
    expect(buscar(indice, 'pia20260003')[0]).toMatchObject({ tipo: 'proyecto', id: 3 })
  })
  it('RUC exacto encuentra la entidad', () => {
    expect(buscar(indice, '20131380951')[0]).toMatchObject({ tipo: 'entidad', id: 7 })
  })
  it('busca también en línea, entidad, sigla y jefe', () => {
    expect(buscar(indice, 'hídricos')[0].id).toBe(3)
    expect(buscar(indice, 'Puno')[0].id).toBe(3)
    expect(buscar(indice, 'GRP')[0].id).toBe(3)
    expect(buscar(indice, 'Marta Salas', [], { tipos: ['proyecto'] })[0].id).toBe(3)
  })
  it('el nombre que empieza con el término gana', () => {
    const r = buscar(indice, 'municipalidad')
    expect(r[0]).toMatchObject({ tipo: 'entidad', id: 7 })
  })
  it('palabras parciales suman', () => {
    expect(buscar(indice, 'captac')[0].id).toBe(3)
  })
  it('el alias aprendido suma 100 y gana', () => {
    const alias = [{ termino: 'agua de riego', tipo: 'proyecto', id: 3, usos: 2 }]
    expect(buscar(indice, 'agua de riego', [])).toHaveLength(0)
    const r = buscar(indice, 'Agua de riego', alias)
    expect(r[0]).toMatchObject({ tipo: 'proyecto', id: 3 })
    expect(r[0].puntaje).toBeGreaterThanOrEqual(100)
  })
  it('un alias de un registro que no está en el índice no aparece', () => {
    const alias = [{ termino: 'agua', tipo: 'proyecto', id: 99, usos: 5 }]
    expect(buscar(indice, 'agua', alias).some((x) => x.id === 99)).toBe(false)
  })
  it('se aprende solo si el nombre no contiene el término', () => {
    const [, captacion] = elementosIndice(indice)
    expect(debeAprender('agua de riego', captacion)).toBe(true)
    expect(debeAprender('captación', captacion)).toBe(false)
    expect(debeAprender('pia-2026-0003', captacion)).toBe(false)
  })
})

describe('rutas del asistente', () => {
  const app = readFileSync(fileURLToPath(new URL('../../App.jsx', import.meta.url)), 'utf8')
  it('cada plantilla existe en App.jsx (React Router)', () => {
    for (const [plantilla] of Object.values(RUTAS_ASISTENTE)) {
      expect(app).toContain(`path="${plantilla}"`)
    }
  })
  it('arma la dirección con parámetros y pestaña', () => {
    expect(rutaAsistente('proyecto', { id: 3 }, { pestana: 'cronograma' })).toBe('/proyectos/3?pestana=cronograma')
    expect(rutaAsistente('verificar', {}, { codigo: 'CST-2026-0001' })).toBe('/portal/verificar?codigo=CST-2026-0001')
    expect(rutaAsistente('reportes')).toBe('/reportes')
  })
  it('respeta permisos y pestañas de la contraparte', () => {
    const soloProyectos = (m) => m === 'proyectos'
    expect(puedeIr('reportes', soloProyectos)).toBe(false)
    expect(puedeIr('proyecto', soloProyectos, { pestana: 'cronograma', contraparte: true })).toBe(true)
    expect(puedeIr('proyecto', soloProyectos, { pestana: 'actas' })).toBe(false)
    expect(puedeIr('proyecto', () => true, { pestana: 'indicadores', contraparte: true })).toBe(false)
    expect(puedeIr('verificar', () => false)).toBe(true)
  })
})
