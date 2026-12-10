import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { CLAVE_TOKEN, EVENTO_SESION_EXPIRADA } from '@/api/axios'
import { limpiarCacheAsistente, obtenerIndice } from '@/api/asistente'
import { continuarEleccion, perfilDe, responder, textoError } from '@/components/asistente/motor'
import { useAuth } from '@/context/AuthContext'
import { useSistema } from '@/context/SistemaContext'
import { interpretar } from '@/utils/asistenteIntenciones'

/*
 * Estado del asistente: panel abierto o cerrado, historial de la conversacion (solo en el
 * navegador, mientras dura la sesion; nunca se guarda en el servidor) y proyecto de contexto.
 */
const AsistenteContext = createContext(null)
const CLAVE_HISTORIAL = 'rp_asistente_historial'
const MAX_MENSAJES = 60
let secuencia = 0
const nuevoId = () => `${Date.now().toString(36)}-${(secuencia++).toString(36)}`

const claveSesion = () => (localStorage.getItem(CLAVE_TOKEN) || '').slice(-16)

function leerHistorial() {
  try {
    const guardado = JSON.parse(sessionStorage.getItem(CLAVE_HISTORIAL) || 'null')
    return guardado?.sesion === claveSesion() ? guardado.mensajes : []
  } catch {
    return []
  }
}

export function AsistenteProvider({ children }) {
  const { usuario, rolActivo, puede } = useAuth()
  const { e, modulo } = useSistema()
  const [abierto, setAbierto] = useState(false)
  const [mensajes, setMensajes] = useState(leerHistorial)
  const [pensando, setPensando] = useState(false)
  const [proyectoContexto, setProyectoContexto] = useState(null)
  const [prefijos, setPrefijos] = useState(null)
  const perfil = perfilDe(usuario, rolActivo)

  // Guarda el historial de esta sesion en el navegador.
  useEffect(() => {
    try {
      sessionStorage.setItem(CLAVE_HISTORIAL, JSON.stringify({ sesion: claveSesion(), mensajes: mensajes.slice(-MAX_MENSAJES) }))
    } catch {
      // Sin almacenamiento: el historial vive solo en memoria.
    }
  }, [mensajes])

  // Al cerrar o perder la sesion se borra todo lo del asistente guardado en el navegador.
  useEffect(() => {
    const limpiar = () => {
      limpiarCacheAsistente()
      try { sessionStorage.removeItem(CLAVE_HISTORIAL) } catch { /* nada */ }
    }
    window.addEventListener(EVENTO_SESION_EXPIRADA, limpiar)
    return () => {
      window.removeEventListener(EVENTO_SESION_EXPIRADA, limpiar)
      // El layout se desmonta al cerrar sesion: si ya no hay token, se limpia.
      if (!localStorage.getItem(CLAVE_TOKEN)) limpiar()
    }
  }, [])

  // Al cambiar de perfil, la conversacion anterior ya no aplica.
  const rolPrevio = useRef(rolActivo?.id)
  useEffect(() => {
    if (rolPrevio.current !== undefined && rolPrevio.current !== rolActivo?.id) {
      setMensajes([])
      setProyectoContexto(null)
      setPrefijos(null)
    }
    rolPrevio.current = rolActivo?.id
  }, [rolActivo?.id])

  const ctx = useMemo(() => ({
    perfil, puede, modulo, e, rolId: rolActivo?.id, proyectoContexto,
  }), [perfil, puede, modulo, e, rolActivo?.id, proyectoContexto])

  const agregar = useCallback((m) => setMensajes((lista) => [...lista, { id: nuevoId(), ...m }].slice(-MAX_MENSAJES)), [])

  const ejecutar = useCallback(async (tarea) => {
    setPensando(true)
    try {
      const respuesta = await tarea()
      agregar({ autor: 'asistente', ...respuesta })
    } catch (error) {
      agregar({ autor: 'asistente', tipo: 'texto', tono: 'error', texto: textoError(error) })
    } finally {
      setPensando(false)
    }
  }, [agregar])

  const asegurarPrefijos = useCallback(async () => {
    if (prefijos) return prefijos
    try {
      const indice = await obtenerIndice(rolActivo?.id)
      setPrefijos(indice.prefijos)
      return indice.prefijos
    } catch {
      return null
    }
  }, [prefijos, rolActivo])

  const preguntar = useCallback(async (texto) => {
    const limpio = String(texto || '').trim().slice(0, 300)
    if (!limpio) return
    agregar({ autor: 'usuario', tipo: 'texto', texto: limpio })
    await ejecutar(async () => {
      const pref = await asegurarPrefijos()
      const interp = interpretar(limpio, {
        prefijos: pref || undefined,
        etiquetas: { jefe: [e('rol.jefe'), e('rol.jefe', 'plural')], consultor: [e('rol.consultor'), e('rol.consultor', 'plural')] },
      })
      return responder(interp, ctx)
    })
  }, [agregar, ejecutar, asegurarPrefijos, ctx, e])

  const elegirOpcion = useCallback(async (mensaje, opcion) => {
    agregar({ autor: 'usuario', tipo: 'texto', texto: opcion.codigo ? `${opcion.codigo} ${opcion.nombre}` : opcion.nombre })
    await ejecutar(() => continuarEleccion(mensaje, opcion, ctx))
  }, [agregar, ejecutar, ctx])

  /** Abre el chat con el contexto de un proyecto (boton de la ficha del proyecto). */
  const abrirConProyecto = useCallback(async (proyecto) => {
    setAbierto(true)
    setProyectoContexto({ id: proyecto.id, codigo: proyecto.codigo, titulo: proyecto.titulo })
    agregar({ autor: 'usuario', tipo: 'texto', texto: `¿Cómo va ${proyecto.codigo}?` })
    await ejecutar(() => responder({ intencion: 'proyecto', codigo: proyecto.codigo }, { ...ctx, proyectoContexto: proyecto }))
  }, [agregar, ejecutar, ctx])

  const valor = useMemo(() => ({
    abierto,
    abrir: () => setAbierto(true),
    cerrar: () => setAbierto(false),
    alternar: () => setAbierto((a) => !a),
    mensajes,
    pensando,
    perfil,
    proyectoContexto,
    quitarContexto: () => setProyectoContexto(null),
    preguntar,
    elegirOpcion,
    abrirConProyecto,
    agregarRespuesta: (m) => agregar({ autor: 'asistente', ...m }),
    actualizar: (id, cambios) => setMensajes((lista) => lista.map((m) => (m.id === id ? { ...m, ...cambios } : m))),
    limpiar: () => { setMensajes([]); setProyectoContexto(null) },
  }), [abierto, mensajes, pensando, perfil, proyectoContexto, preguntar, elegirOpcion, abrirConProyecto, agregar])

  return <AsistenteContext.Provider value={valor}>{children}</AsistenteContext.Provider>
}

export function useAsistente() {
  return useContext(AsistenteContext)
}
