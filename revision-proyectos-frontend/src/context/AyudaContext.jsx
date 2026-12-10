import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { useLocation } from 'react-router'

const AyudaContext = createContext(null)

// El manual pesa: se carga solo la primera vez que se abre la ayuda.
let promesaManual = null
function importarManual() {
  if (!promesaManual) {
    promesaManual = import('@/components/ayuda/datosManual').catch((error) => {
      promesaManual = null
      throw error
    })
  }
  return promesaManual
}

export function AyudaProvider({ children }) {
  const location = useLocation()
  const [abierta, setAbierta] = useState(false)
  const [manual, setManual] = useState(null)
  const [errorManual, setErrorManual] = useState(false)
  const [subareaRegistrada, setSubareaRegistrada] = useState(null)
  const [moduloSeleccionado, setModuloSeleccionado] = useState(null)
  const [subareaSeleccionada, setSubareaSeleccionada] = useState(null)
  const [rutaActual, setRutaActual] = useState(location.pathname)

  // Al cambiar de ruta se limpian las selecciones durante el render (no en un efecto),
  // para que la subarea que registra la pantalla nueva en su efecto no se borre despues.
  if (rutaActual !== location.pathname) {
    setRutaActual(location.pathname)
    setSubareaRegistrada(null)
    setModuloSeleccionado(null)
    setSubareaSeleccionada(null)
  }

  const cargarManual = useCallback(() => importarManual().then((m) => {
    setManual(m)
    return m
  }), [])

  // Detectar modulo y subarea automaticamente a partir de la URL y los parametros
  const contextoDetectado = useMemo(() => {
    const ruta = location.pathname.toLowerCase()
    const searchParams = new URLSearchParams(location.search)
    const tabParam = searchParams.get('tab') || searchParams.get('pestana')

    // 1. Configuración
    if (ruta.includes('configuracion')) {
      const sub = subareaRegistrada || tabParam || 'institucion'
      return {
        moduloId: 'configuracion',
        subareaId: sub,
      }
    }

    // 2. Proyectos Detalle
    if (ruta.includes('proyectos/') && !ruta.endsWith('nuevo')) {
      const sub = subareaRegistrada || tabParam || 'resumen'
      return {
        moduloId: 'proyectos',
        subareaId: sub,
      }
    }

    // 3. Proyectos Lista
    if (ruta.includes('proyectos')) {
      return {
        moduloId: 'proyectos',
        subareaId: 'lista',
      }
    }

    // 4. Entregables Detalle
    if (ruta.includes('entregables/') && ruta !== '/entregables') {
      return {
        moduloId: 'entregables',
        subareaId: 'detalle',
      }
    }

    // 5. Entregables Bandeja
    if (ruta.includes('entregables')) {
      return {
        moduloId: 'entregables',
        subareaId: 'bandeja',
      }
    }

    // 6. Actas
    if (ruta.includes('actas')) {
      return {
        moduloId: 'actas',
        subareaId: 'lista',
      }
    }

    // 7. Seguridad, Papelera, Actividad
    if (ruta.includes('papelera')) {
      return {
        moduloId: 'seguridad',
        subareaId: 'papelera',
      }
    }
    if (ruta.includes('historial-actividad') || ruta.includes('actividad')) {
      return {
        moduloId: 'seguridad',
        subareaId: 'actividad',
      }
    }
    if (ruta.includes('seguridad')) {
      return {
        moduloId: 'seguridad',
        subareaId: 'seguridad',
      }
    }

    // 8. Usuarios y Roles
    if (ruta.includes('usuarios') || ruta.includes('roles')) {
      return {
        moduloId: 'usuarios',
        subareaId: 'usuarios',
      }
    }

    // 9. Reportes
    if (ruta.includes('reportes')) {
      return {
        moduloId: 'reportes',
        subareaId: 'reportes',
      }
    }

    return {
      moduloId: 'proyectos',
      subareaId: 'lista',
    }
  }, [location.pathname, location.search, subareaRegistrada])

  // Modulo y subarea efectivos (null mientras el manual no se haya cargado)
  const mapa = manual?.MAPA_AYUDA_CONTEXTUAL
  const moduloId = moduloSeleccionado || contextoDetectado.moduloId
  const moduloObj = mapa ? mapa[moduloId] || mapa.configuracion : null

  const subareaId = subareaSeleccionada || (moduloSeleccionado ? Object.keys(moduloObj?.subareas || {})[0] : contextoDetectado.subareaId)
  const subareaObj = moduloObj?.subareas?.[subareaId] || Object.values(moduloObj?.subareas || {})[0] || null

  /** Sin argumentos abre la ayuda de la pantalla actual (descarta lo elegido antes). */
  const abrirAyuda = useCallback((mod = null, sub = null) => {
    setModuloSeleccionado(mod)
    setSubareaSeleccionada(sub)
    setAbierta(true)
    setErrorManual(false)
    importarManual().then(setManual).catch(() => setErrorManual(true))
  }, [])

  const cerrarAyuda = useCallback(() => {
    setAbierta(false)
    setModuloSeleccionado(null)
    setSubareaSeleccionada(null)
  }, [])

  const registrarSubarea = useCallback((sub) => {
    setSubareaRegistrada(sub)
  }, [])

  const value = {
    abierta,
    abrirAyuda,
    cerrarAyuda,
    manual,
    errorManual,
    cargarManual,
    moduloObj,
    subareaObj,
    moduloId,
    subareaId,
    setModuloSeleccionado,
    setSubareaSeleccionada,
    registrarSubarea,
    contextoDetectado,
  }

  return <AyudaContext.Provider value={value}>{children}</AyudaContext.Provider>
}

export function useAyuda() {
  const ctx = useContext(AyudaContext)
  if (!ctx) {
    throw new Error('useAyuda debe utilizarse dentro de un AyudaProvider')
  }
  return ctx
}
