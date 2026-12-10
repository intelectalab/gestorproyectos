import { useEffect, useState } from 'react'
import api from '@/api/axios'
import { notificarError } from '@/utils/errores'

/*
 * Listas para formularios: elementos de catalogos y distritos (ubigeo).
 * Los distritos no cambian: se piden una sola vez por visita.
 */

let distritosEnMemoria = null

export function useDistritos() {
  const [distritos, setDistritos] = useState(distritosEnMemoria)

  useEffect(() => {
    if (distritosEnMemoria) return
    api.get('ubigeo/distritos')
      .then(({ data }) => {
        distritosEnMemoria = data.map((d) => ({
          valor: d.id,
          etiqueta: d.distrito,
          detalle: `${d.provincia} / ${d.departamento}`,
          departamento: d.departamento,
        }))
        setDistritos(distritosEnMemoria)
      })
      .catch((err) => notificarError(err, 'No se pudo cargar la lista de distritos.'))
  }, [])

  return distritos || []
}

/** Elementos activos de varios catalogos: useCatalogos(['tipos_entidad', 'sectores']). */
export function useCatalogos(codigos) {
  const clave = codigos.join(',')
  const [catalogos, setCatalogos] = useState({})

  useEffect(() => {
    api.get('catalogos/opciones', { params: { codigos: clave } })
      .then(({ data }) => setCatalogos(data))
      .catch((err) => notificarError(err, 'No se pudieron cargar las listas del formulario.'))
  }, [clave])

  return catalogos
}

/**
 * Convierte elementos de catalogo en opciones de SelectBuscable. Si el valor
 * actual ya no esta activo, lo agrega para que el formulario no lo pierda.
 */
export function opcionesDe(items = [], valorActual = null, nombreActual = null) {
  const opciones = items.map((i) => ({ valor: i.id, etiqueta: i.nombre }))
  if (valorActual && !opciones.some((o) => String(o.valor) === String(valorActual))) {
    opciones.push({ valor: valorActual, etiqueta: `${nombreActual || 'Elemento'} (inactivo)` })
  }
  return opciones
}
