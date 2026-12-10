import { CheckCheck, MapPin } from 'lucide-react'
import Insignia from '@/components/common/Insignia'
import { useSistema } from '@/context/SistemaContext'
import { formatearFecha } from '@/utils/fechas'

/** Listado de actas (tabla en escritorio, tarjetas en movil). */
export default function TablaActas({ actas, conProyecto = false, onAbrir }) {
  const { e } = useSistema()
  const lectura = (a) => (
    <Insignia tono={a.lecturas.confirmadas === a.lecturas.total ? 'exito' : 'aviso'} icono={a.lecturas.confirmadas === a.lecturas.total ? CheckCheck : undefined}>
      {a.lecturas.confirmadas} de {a.lecturas.total} leídas
    </Insignia>
  )
  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[820px] text-left text-xs">
          <thead className="border-b border-slate-100 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-800/40">
            <tr>
              <th className="px-4 py-2.5 font-medium">N.º</th>
              {conProyecto && <th className="px-4 py-2.5 font-medium">{e('termino.proyecto')}</th>}
              <th className="px-4 py-2.5 font-medium">Fecha</th>
              <th className="px-4 py-2.5 font-medium">Modalidad o tipo</th>
              <th className="px-4 py-2.5 font-medium">Participantes</th>
              <th className="px-4 py-2.5 font-medium">{e('termino.acuerdo', 'plural')}</th>
              <th className="px-4 py-2.5 font-medium">Lectura</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {actas.map((a) => (
              <tr key={a.id} onClick={() => onAbrir(a)} className="cursor-pointer hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                <td className="whitespace-nowrap px-4 py-2.5 font-mono font-medium text-slate-700 dark:text-slate-200">
                  <button type="button" onClick={(ev) => { ev.stopPropagation(); onAbrir(a) }} className="hover:text-primario hover:underline">{a.codigo}</button>
                  {a.tipo === 'visita' && <div className="mt-0.5"><Insignia tono="primario" icono={MapPin}>{a.tipo_nombre}</Insignia></div>}
                </td>
                {conProyecto && (
                  <td className="px-4 py-2.5">
                    <div className="font-mono text-slate-600 dark:text-slate-300">{a.proyecto?.codigo}</div>
                    <div className="max-w-[240px] truncate text-slate-500">{a.proyecto?.titulo}</div>
                  </td>
                )}
                <td className="whitespace-nowrap px-4 py-2.5 text-slate-600 dark:text-slate-300">{formatearFecha(a.fecha)}</td>
                <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{a.tipo === 'visita' ? `Visita ${(a.tipo_visita_nombre || '').toLowerCase()}` : a.modalidad_nombre}{a.lugar && <div className="max-w-[180px] truncate text-slate-400">{a.lugar}</div>}</td>
                <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300" title={a.participantes_nombres.join(', ')}>
                  <div className="max-w-[220px] truncate">{a.participantes_nombres.slice(0, 2).join(', ')}</div>
                  {a.participantes_nombres.length > 2 && <div className="text-slate-400">y {a.participantes_nombres.length - 2} más</div>}
                </td>
                <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{a.acuerdos_total}</td>
                <td className="whitespace-nowrap px-4 py-2.5">{lectura(a)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="divide-y divide-slate-100 md:hidden dark:divide-slate-800">
        {actas.map((a) => (
          <li key={a.id}>
            <button type="button" onClick={() => onAbrir(a)} className="w-full px-4 py-3 text-left hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-medium text-slate-800 dark:text-slate-100">{a.codigo} · {formatearFecha(a.fecha)}</span>
                {lectura(a)}
              </div>
              {conProyecto && <p className="text-xs text-slate-500">{a.proyecto?.codigo}</p>}
              <p className="truncate text-xs text-slate-500">{a.tipo === 'visita' ? `${a.tipo_nombre} ${(a.tipo_visita_nombre || '').toLowerCase()}` : a.modalidad_nombre} · {a.participantes_nombres.join(', ')}</p>
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}
