import { useEffect, useState } from 'react'
import { History } from 'lucide-react'
import api from '@/api/axios'
import { Cargando } from '@/components/common/Estados'
import Modal from '@/components/common/Modal'
import Boton from '@/components/common/Boton'
import { notificarError } from '@/utils/errores'
import { formatearFechaHora } from '@/utils/fechas'

function mostrar(valor) {
  if (valor === null || valor === undefined || valor === '') return '—'
  if (typeof valor === 'boolean') return valor ? 'Sí' : 'No'
  if (Array.isArray(valor)) return valor.join(', ') || '—'
  if (typeof valor === 'object') return JSON.stringify(valor)
  return String(valor)
}

/** Detalle de un registro del historial: valores antes y despues del cambio. */
export default function ModalDetalleActividad({ registroId, onCerrar }) {
  const [detalle, setDetalle] = useState(null)

  useEffect(() => {
    if (!registroId) return
    setDetalle(null)
    api.get(`actividad/${registroId}`)
      .then(({ data }) => setDetalle(data))
      .catch((err) => {
        notificarError(err)
        onCerrar()
      })
  }, [registroId, onCerrar])

  const antes = detalle?.valores_anteriores || {}
  const despues = detalle?.valores_nuevos || {}
  const campos = [...new Set([...Object.keys(antes), ...Object.keys(despues)])]

  return (
    <Modal
      abierto={!!registroId}
      onCerrar={onCerrar}
      icono={History}
      tamano="lg"
      titulo="Detalle del movimiento"
      descripcion={detalle?.descripcion}
      pie={<Boton variante="secundario" onClick={onCerrar}>Cerrar</Boton>}
    >
      {!detalle ? (
        <Cargando />
      ) : (
        <>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
            <dt className="text-slate-500">Fecha</dt><dd>{formatearFechaHora(detalle.fecha)}</dd>
            <dt className="text-slate-500">Usuario</dt><dd>{detalle.usuario}{detalle.rol ? ` (${detalle.rol})` : ''}</dd>
            {detalle.soporte_por && (
              <><dt className="text-slate-500">Sesión de soporte</dt><dd>Lo hizo {detalle.soporte_por} con la cuenta de esta persona</dd></>
            )}
            <dt className="text-slate-500">IP</dt><dd className="font-mono">{detalle.ip || '—'}</dd>
            <dt className="text-slate-500">Navegador</dt><dd className="break-all text-slate-500">{detalle.navegador || '—'}</dd>
            {detalle.oculto && (
              <>
                <dt className="text-slate-500">Oculto</dt>
                <dd className="text-amber-700 dark:text-amber-400">
                  Por {detalle.oculto_por || 'Sistema'} el {formatearFechaHora(detalle.oculto_at)}
                  {detalle.oculto_motivo ? `. Motivo: ${detalle.oculto_motivo}` : ''}
                </dd>
              </>
            )}
          </dl>

          {campos.length > 0 && (
            <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
              <table className="w-full min-w-[420px] text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 dark:bg-slate-800/60">
                  <tr>
                    <th className="px-3 py-2 font-medium">Campo</th>
                    <th className="px-3 py-2 font-medium">Antes</th>
                    <th className="px-3 py-2 font-medium">Después</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {campos.map((c) => (
                    <tr key={c}>
                      <td className="px-3 py-2 font-mono text-slate-500">{c}</td>
                      <td className="px-3 py-2 text-red-600 dark:text-red-400">{c in antes ? mostrar(antes[c]) : '—'}</td>
                      <td className="px-3 py-2 text-emerald-700 dark:text-emerald-400">{c in despues ? mostrar(despues[c]) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </Modal>
  )
}
