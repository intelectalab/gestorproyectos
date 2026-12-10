import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import api from '@/api/axios'
import { aplicarFavicon, aplicarTipografiaYRadio } from '@/utils/apariencia'
import { aplicarColores } from '@/utils/colores'
import { mensajeError } from '@/utils/errores'

/**
 * Datos publicos del sistema: configuracion de la institucion, colores,
 * etiquetas globales y perfiles del login. Se cargan sin iniciar sesion.
 */
const SistemaContext = createContext(null)

export function SistemaProvider({ children }) {
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState(null)

  const recargar = useCallback(async () => {
    try {
      const { data } = await api.get('publico/arranque')
      setDatos(data)
      setError(null)
      const c = data.configuracion
      aplicarColores(c['apariencia.color_primario'], c['apariencia.color_acento'])
      aplicarTipografiaYRadio(c['apariencia.tipografia'], c['apariencia.radio'])
      aplicarFavicon(c['apariencia.favicon'] || c['institucion.logo'])
      document.title = c['institucion.nombre_sistema'] || 'Revisión de Proyectos'
    } catch (e) {
      setError(mensajeError(e, 'No se pudo cargar la configuración del sistema.'))
    }
  }, [])

  useEffect(() => {
    recargar()
  }, [recargar])

  const valor = useMemo(() => {
    const etiquetas = datos?.etiquetas || {}
    return {
      listo: !!datos,
      error,
      recargar,
      rolesLogin: datos?.roles_login || [],
      politicaPassword: datos?.politica_password || null,
      /** Modulo opcional encendido: modulo('etica'). */
      modulo: (clave) => !!datos?.modulos?.[clave],
      versionEtiquetas: datos?.etiquetas_version,
      config: (clave, porDefecto = null) => datos?.configuracion?.[clave] ?? porDefecto,
      /** Texto de una etiqueta global: e('rol.jefe'), e('rol.jefe', 'plural'). */
      e: (clave, forma = 'singular') => etiquetas[clave]?.[forma] ?? clave,
    }
  }, [datos, error, recargar])

  return <SistemaContext.Provider value={valor}>{children}</SistemaContext.Provider>
}

export function useSistema() {
  return useContext(SistemaContext)
}
