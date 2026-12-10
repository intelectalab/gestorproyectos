import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { BadgeCheck, Search, ShieldX } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import Campo, { claseControl } from '@/components/common/Campo'
import { Aviso, Cargando, Tarjeta } from '@/components/common/Estados'
import { useSistema } from '@/context/SistemaContext'
import { mensajeError } from '@/utils/errores'
import { formatearFecha } from '@/utils/fechas'

/** Verificacion publica de una constancia (el QR de la constancia abre esta pagina). */
export default function PortalVerificarPage() {
  const { e } = useSistema()
  const [parametros, setParametros] = useSearchParams()
  const codigo = parametros.get('codigo') || ''
  const [texto, setTexto] = useState(codigo)
  const [resultado, setResultado] = useState(null)
  const [cargando, setCargando] = useState(false)

  useEffect(() => {
    setTexto(codigo)
    if (!codigo) {
      setResultado(null)
      return
    }
    setCargando(true)
    api.get(`publico/constancias/${encodeURIComponent(codigo)}`)
      .then(({ data }) => setResultado({ ok: true, c: data }))
      .catch((err) => setResultado({ ok: false, mensaje: mensajeError(err, 'No se pudo verificar la constancia.') }))
      .finally(() => setCargando(false))
  }, [codigo])

  const verificar = (ev) => {
    ev.preventDefault()
    if (texto.trim()) setParametros({ codigo: texto.trim().toUpperCase() })
  }

  const c = resultado?.c
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-xl font-semibold text-slate-800 dark:text-slate-100">Verificar {e('termino.constancia').toLowerCase()}</h1>
      <p className="mb-4 text-sm text-slate-500">Ingrese el código impreso en la constancia o escanee su código QR.</p>
      <Tarjeta className="mb-4 p-4">
        <form onSubmit={verificar} className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <Campo etiqueta="Código de verificación" htmlFor="codigo" className="flex-1">
            <input id="codigo" value={texto} onChange={(ev) => setTexto(ev.target.value)} placeholder="CST-2026-0001" autoComplete="off"
              className={`${claseControl()} font-mono uppercase`} />
          </Campo>
          <Boton type="submit" icono={Search}>Verificar</Boton>
        </form>
      </Tarjeta>

      {cargando ? <Cargando /> : resultado && (resultado.ok ? (
        <>
          {c.estado === 'vigente'
            ? <Aviso tono="exito" icono={BadgeCheck} titulo="Constancia válida" className="mb-4">Emitida el {formatearFecha(c.emitida_at)} y vigente.</Aviso>
            : <Aviso tono="peligro" icono={ShieldX} titulo="Constancia anulada" className="mb-4">Anulada el {formatearFecha(c.anulada_at)}. {c.motivo_anulacion}</Aviso>}
          <Tarjeta className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{c.institucion}</p>
            <h2 className="mt-1 text-base font-semibold text-slate-800 dark:text-slate-100">{c.titulo_constancia}</h2>
            {c.integrante && (
              <p className="mt-3 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                Certifica que <b>{c.integrante.nombre}</b> participó como <b>{c.integrante.cargo.toLowerCase()}</b>
                {c.integrante.desde && ` desde el ${formatearFecha(c.integrante.desde)}`}
                {c.integrante.hasta ? ` hasta el ${formatearFecha(c.integrante.hasta)}` : ' hasta su culminación'}, en el proyecto:
              </p>
            )}
            <p className="mt-3 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
              Proyecto <b>{c.titulo}</b>, código <span className="font-mono">{c.proyecto_codigo}</span>, ejecutado con <b>{c.entidad}</b>
              {c.fecha_inicio && ` del ${formatearFecha(c.fecha_inicio)} al ${formatearFecha(c.fecha_fin)}`}
              {c.nota_final !== null && <>, con una calificación final de <b>{Number(c.nota_final).toFixed(2)}</b>{c.escala_max && ` sobre ${Number(c.escala_max)}`}</>}.
            </p>
            <dl className="mt-4 grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-[180px_1fr]">
              {(c.integrante ? [] : [...c.jefes, ...c.consultores]).map((x) => (
                <div key={`${x.cargo}-${x.nombre}`} className="contents">
                  <dt className="text-xs text-slate-500">{x.cargo}</dt><dd className="text-slate-800 dark:text-slate-100">{x.nombre}</dd>
                </div>
              ))}
              <dt className="text-xs text-slate-500">Código</dt><dd className="font-mono text-slate-800 dark:text-slate-100">{c.codigo}</dd>
              <dt className="text-xs text-slate-500">Emitida</dt><dd className="text-slate-800 dark:text-slate-100">{formatearFecha(c.emitida_at)}</dd>
            </dl>
          </Tarjeta>
        </>
      ) : <Aviso tono="peligro" icono={ShieldX}>{resultado.mensaje}</Aviso>)}
    </div>
  )
}
