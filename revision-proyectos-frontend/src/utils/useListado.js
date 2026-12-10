import { useCallback, useEffect, useRef, useState } from 'react'
import api from '@/api/axios'
import { mensajeError, notificarError } from '@/utils/errores'

/**
 * Carga un listado paginado con filtros. La busqueda de texto (q) espera
 * 350 ms despues de la ultima tecla antes de consultar.
 */
export default function useListado(url, filtrosIniciales = {}, porPaginaInicial = 15) {
  const [filtros, setFiltros] = useState(filtrosIniciales)
  const [pagina, setPagina] = useState(1)
  const [porPagina, setPorPagina] = useState(porPaginaInicial)
  const [respuesta, setRespuesta] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState(null)
  const [qDiferida, setQDiferida] = useState(filtrosIniciales.q || '')
  const ultimaPeticion = useRef(0)

  useEffect(() => {
    const t = setTimeout(() => setQDiferida(filtros.q || ''), 350)
    return () => clearTimeout(t)
  }, [filtros.q])

  const cargar = useCallback(async () => {
    const numero = ++ultimaPeticion.current
    setCargando(true)
    setError(null)
    try {
      const params = { ...filtros, q: qDiferida, page: pagina, por_pagina: porPagina }
      Object.keys(params).forEach((k) => (params[k] === '' || params[k] === null) && delete params[k])
      const { data } = await api.get(url, { params })
      // Si el usuario cambio filtros mientras cargaba, se ignora la respuesta vieja.
      if (numero === ultimaPeticion.current) setRespuesta(data)
    } catch (error) {
      if (numero === ultimaPeticion.current) {
        notificarError(error, 'No se pudo cargar la información.')
        setError(mensajeError(error, 'No se pudo cargar la información.'))
      }
    } finally {
      if (numero === ultimaPeticion.current) setCargando(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, JSON.stringify({ ...filtros, q: undefined }), qDiferida, pagina, porPagina])

  useEffect(() => {
    cargar()
  }, [cargar])

  const cambiarFiltro = useCallback((campo, valor) => {
    setFiltros((f) => ({ ...f, [campo]: valor }))
    setPagina(1)
  }, [])

  return {
    filtros, cambiarFiltro, setFiltros,
    pagina, setPagina,
    porPagina, setPorPagina: (n) => { setPorPagina(n); setPagina(1) },
    respuesta, datos: respuesta?.data || [], cargando, error, recargar: cargar,
  }
}
