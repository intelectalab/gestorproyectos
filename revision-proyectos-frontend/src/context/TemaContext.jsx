import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import api from '@/api/axios'
import { useAuth } from '@/context/AuthContext'

/**
 * Tema claro u oscuro. Se guarda en el navegador y, con sesion, en la cuenta
 * del usuario para que lo vea igual en cualquier equipo.
 */
const TemaContext = createContext(null)
const CLAVE = 'rp_tema'

function aplicar(tema) {
  document.documentElement.classList.toggle('dark', tema === 'oscuro')
  try {
    localStorage.setItem(CLAVE, tema)
  } catch {
    // Navegador sin almacenamiento: el tema solo dura esta visita.
  }
}

export function TemaProvider({ children }) {
  const { usuario } = useAuth()
  const [tema, setTema] = useState(() => {
    try {
      return localStorage.getItem(CLAVE) === 'oscuro' ? 'oscuro' : 'claro'
    } catch {
      return 'claro'
    }
  })

  // Al iniciar sesion manda la preferencia guardada en la cuenta.
  useEffect(() => {
    if (usuario?.tema) setTema(usuario.tema)
  }, [usuario?.tema])

  useEffect(() => {
    aplicar(tema)
  }, [tema])

  const alternarTema = useCallback(() => {
    const nuevo = tema === 'oscuro' ? 'claro' : 'oscuro'
    setTema(nuevo)
    if (usuario) api.put('auth/tema', { tema: nuevo }).catch(() => {})
  }, [tema, usuario])

  return <TemaContext.Provider value={{ tema, alternarTema }}>{children}</TemaContext.Provider>
}

export function useTema() {
  return useContext(TemaContext)
}
