import {
  AlarmClock, Award, BadgeCheck, Bell, CalendarCheck, CalendarClock, CalendarRange, CheckCircle2, ClipboardList, Clock, FolderKanban, Lock,
  MessageSquare, MessageSquarePlus, MessageSquareWarning, NotebookPen, RotateCcw, Send, ShieldAlert, ShieldCheck, ToggleLeft, UserCheck, UserPlus, Handshake,
} from 'lucide-react'
import { formatearFechaHora, tiempoRelativo } from '@/utils/fechas'

/** Iconos de los tipos de notificacion (config/notificaciones.php del backend). */
const ICONOS = {
  AlarmClock, Award, BadgeCheck, CalendarCheck, CalendarClock, CalendarRange, CheckCircle2, ClipboardList, Clock, FolderKanban, Lock,
  MessageSquare, MessageSquarePlus, MessageSquareWarning, NotebookPen, RotateCcw, Send, ShieldAlert, ShieldCheck, ToggleLeft, UserCheck, UserPlus, Handshake,
}

const URGENTES = ['entregable_vencido', 'cuenta_bloqueada', 'conflicto_declarado', 'entregable_observado']

/** Una notificacion en una lista (campana o pagina). */
export function ItemNotificacion({ n, onAbrir, acciones, compacta = false }) {
  const Icono = ICONOS[n.icono] || Bell
  const urgente = URGENTES.includes(n.tipo)
  return (
    <div className={`flex gap-3 px-3 py-2.5 ${n.leida ? '' : 'bg-primario-suave/60'}`}>
      <span className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full ${urgente ? 'bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300'}`}>
        <Icono className="size-3.5" />
      </span>
      <button type="button" onClick={() => onAbrir(n)} className="min-w-0 flex-1 text-left">
        <span className={`block text-xs ${n.leida ? 'text-slate-600 dark:text-slate-300' : 'font-semibold text-slate-800 dark:text-slate-100'}`}>{n.titulo}</span>
        {n.mensaje && <span className={`block text-xs text-slate-500 ${compacta ? 'line-clamp-1' : 'line-clamp-2'}`}>{n.mensaje}</span>}
        <span className="block text-[11px] text-slate-400" title={formatearFechaHora(n.fecha)}>
          {n.proyecto && `${n.proyecto} · `}{tiempoRelativo(n.fecha)}
        </span>
      </button>
      {!n.leida && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primario" aria-label="Sin leer" />}
      {acciones}
    </div>
  )
}
