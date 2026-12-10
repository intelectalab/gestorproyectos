import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { Bell, CheckCheck } from 'lucide-react'
import api from '@/api/axios'
import { ItemNotificacion } from '@/components/notificaciones/Comunes'

const CADA_MS = 60000

/** Campana de la barra superior: cantidad sin leer y las ultimas notificaciones. */
export default function Campana() {
  const navigate = useNavigate()
  const [abierta, setAbierta] = useState(false)
  const [datos, setDatos] = useState({ no_leidas: 0, ultimas: [] })
  const ref = useRef(null)

  const cargar = useCallback(async () => {
    try {
      // X-Automatica: la consulta periodica no cuenta como actividad (cierre por inactividad).
      const { data } = await api.get('notificaciones/resumen', { headers: { 'X-Automatica': '1' } })
      setDatos(data)
    } catch {
      // Silencioso: la campana no debe interrumpir el trabajo si falla una consulta.
    }
  }, [])

  // Consulta al entrar, cada minuto y al volver a la pestana del navegador.
  useEffect(() => {
    cargar()
    const intervalo = setInterval(() => { if (!document.hidden) cargar() }, CADA_MS)
    const alVolver = () => { if (!document.hidden) cargar() }
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      clearInterval(intervalo)
      document.removeEventListener('visibilitychange', alVolver)
    }
  }, [cargar])

  useEffect(() => {
    if (!abierta) return
    cargar()
    const alClic = (ev) => { if (!ref.current?.contains(ev.target)) setAbierta(false) }
    const alTecla = (ev) => { if (ev.key === 'Escape') setAbierta(false) }
    document.addEventListener('mousedown', alClic)
    document.addEventListener('keydown', alTecla)
    return () => {
      document.removeEventListener('mousedown', alClic)
      document.removeEventListener('keydown', alTecla)
    }
  }, [abierta, cargar])

  const abrir = async (n) => {
    setAbierta(false)
    if (!n.leida) {
      try {
        const { data } = await api.post(`notificaciones/${n.id}/leer`)
        setDatos((d) => ({ no_leidas: data.no_leidas, ultimas: d.ultimas.map((x) => (x.id === n.id ? { ...x, leida: true } : x)) }))
      } catch { /* si falla, igual se navega */ }
    }
    if (n.url) navigate(n.url)
  }

  const leerTodas = async () => {
    try {
      await api.post('notificaciones/leer-todas')
      setDatos((d) => ({ no_leidas: 0, ultimas: d.ultimas.map((x) => ({ ...x, leida: true })) }))
    } catch { /* sin cambios */ }
  }

  const total = datos.no_leidas
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setAbierta((v) => !v)} aria-expanded={abierta}
        aria-label={total ? `Notificaciones: ${total} sin leer` : 'Notificaciones'} title="Notificaciones"
        className="relative rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800">
        <Bell className="size-4" />
        {total > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold leading-none text-white">
            {total > 99 ? '99+' : total}
          </span>
        )}
      </button>
      {abierta && (
        <div className="absolute right-0 mt-1 w-[min(22rem,calc(100vw-1rem))] overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2 dark:border-slate-800">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">Notificaciones</span>
            {total > 0 && (
              <button type="button" onClick={leerTodas} className="inline-flex items-center gap-1 text-xs text-primario hover:underline">
                <CheckCheck className="size-3.5" /> Marcar todo como leído
              </button>
            )}
          </div>
          <div className="max-h-96 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
            {datos.ultimas.length === 0
              ? <p className="px-3 py-8 text-center text-xs text-slate-400">No tiene notificaciones.</p>
              : datos.ultimas.map((n) => <ItemNotificacion key={n.id} n={n} onAbrir={abrir} compacta />)}
          </div>
          <button type="button" onClick={() => { setAbierta(false); navigate('/notificaciones') }}
            className="block w-full border-t border-slate-100 px-3 py-2 text-center text-xs font-medium text-primario hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800">
            Ver todas y preferencias
          </button>
        </div>
      )}
    </div>
  )
}
