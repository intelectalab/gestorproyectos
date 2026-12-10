import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Award, BadgeCheck, Ban, ExternalLink, FileDown, Users } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { Aviso, Cargando, EstadoVacio, Tarjeta } from '@/components/common/Estados'
import Insignia from '@/components/common/Insignia'
import { ModalMotivo } from '@/components/entregables/Modales'
import { useSistema } from '@/context/SistemaContext'
import { descargarArchivo, leerErrorBlob } from '@/utils/archivos'
import { notificarError } from '@/utils/errores'
import { formatearFecha, formatearFechaHora } from '@/utils/fechas'

/** Pestana "Constancia": la del proyecto y las de cada integrante (F17): emitir, anular y descargar. */
export default function TabConstancia({ proyectoId }) {
  const { e } = useSistema()
  const [datos, setDatos] = useState(null)
  const [modal, setModal] = useState(null)
  const [procesando, setProcesando] = useState(null)

  const cargar = useCallback(async () => {
    try {
      const { data } = await api.get(`proyectos/${proyectoId}/constancias`)
      setDatos(data)
    } catch (error) {
      notificarError(error)
      setDatos(false)
    }
  }, [proyectoId])

  useEffect(() => {
    cargar()
  }, [cargar])

  const emitir = async () => {
    setProcesando('emitir')
    try {
      const { data } = await api.post(`proyectos/${proyectoId}/constancias`)
      toast.success(data.message)
      setModal(null)
      cargar()
    } catch (error) {
      notificarError(error)
    } finally {
      setProcesando(null)
    }
  }

  const emitirIntegrantes = async () => {
    setProcesando('integrantes')
    try {
      const { data } = await api.post(`proyectos/${proyectoId}/constancias/integrantes`, {})
      toast.success(data.message)
      setModal(null)
      cargar()
    } catch (error) {
      notificarError(error)
    } finally {
      setProcesando(null)
    }
  }

  const pdf = async (c) => {
    setProcesando(`pdf${c.id}`)
    try {
      await descargarArchivo(`constancias/${c.id}/pdf`, `Constancia ${c.codigo}${c.integrante ? ` - ${c.integrante.nombre}` : ''}.pdf`)
    } catch (error) {
      notificarError(await leerErrorBlob(error), 'No se pudo generar el PDF.')
    } finally {
      setProcesando(null)
    }
  }

  if (datos === null) return <Cargando />
  if (datos === false) return <EstadoVacio titulo="No se pudo cargar la constancia" />

  return (
    <Tarjeta>
      <div className="flex flex-col gap-2 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
        <div>
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{e('termino.constancia')} de culminación</h2>
          <p className="text-xs text-slate-500">
            Nota final del proyecto: <b>{datos.nota_final !== null ? Number(datos.nota_final).toFixed(2) : '—'}</b>. Cada constancia tiene un código QR que se verifica en el portal público.
          </p>
        </div>
        {datos.permisos.emitir && <Boton icono={Award} onClick={() => setModal({ tipo: 'emitir' })}>Emitir {e('termino.constancia').toLowerCase()}</Boton>}
      </div>
      {datos.motivo_no_emitir && datos.constancias.length === 0 && <Aviso className="m-4">{datos.motivo_no_emitir}</Aviso>}
      {datos.constancias.length === 0 ? (
        !datos.motivo_no_emitir && <EstadoVacio icono={Award} titulo="Aún no se emitió la constancia" />
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {datos.constancias.map((c) => (
            <li key={c.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-semibold text-slate-800 dark:text-slate-100">{c.codigo}</span>
                  {c.integrante ? <Insignia tono="neutro" icono={Users}>{c.integrante.nombre} · {c.integrante.cargo}</Insignia> : <Insignia tono="primario">Del proyecto</Insignia>}
                  {c.estado === 'vigente' ? <Insignia tono="exito" icono={BadgeCheck}>Vigente</Insignia> : <Insignia tono="peligro" icono={Ban}>Anulada</Insignia>}
                </div>
                <p className="text-xs text-slate-500">
                  Emitida el {formatearFecha(c.emitida_at)} por {c.emitida_por}{c.nota_final !== null && ` · nota ${Number(c.nota_final).toFixed(2)}`}
                </p>
                {c.estado === 'anulada' && <p className="text-xs text-red-600 dark:text-red-400">Anulada por {c.anulada_por} el {formatearFecha(c.anulada_at)}: {c.motivo_anulacion}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                <a href={c.url_verificacion} target="_blank" rel="noopener noreferrer"
                  className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
                  <ExternalLink className="size-3.5" /> Verificar
                </a>
                <Boton tamano="sm" variante="secundario" icono={FileDown} cargando={procesando === `pdf${c.id}`} onClick={() => pdf(c)}>PDF</Boton>
                {datos.permisos.anular && c.estado === 'vigente' && (
                  <Boton tamano="sm" variante="fantasma" icono={Ban} onClick={() => setModal({ tipo: 'anular', constancia: c })}>Anular</Boton>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {datos.integrantes.length > 0 && (
        <div className="border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{e('termino.constancia', 'plural')} de los integrantes</h3>
              <p className="text-xs text-slate-500">Una por persona, con su cargo y su periodo de participación. Incluye a quienes salieron del equipo.</p>
            </div>
            {datos.permisos.emitir_integrantes && <Boton variante="secundario" icono={Users} onClick={() => setModal({ tipo: 'integrantes' })}>Emitir las pendientes</Boton>}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead className="border-y border-slate-100 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-800/40">
                <tr>
                  <th className="px-4 py-2 font-medium">Persona</th>
                  <th className="px-4 py-2 font-medium">Cargo</th>
                  <th className="px-4 py-2 font-medium">Participación</th>
                  <th className="px-4 py-2 font-medium">{e('termino.constancia')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {datos.integrantes.map((i) => (
                  <tr key={i.user_id}>
                    <td className="px-4 py-2 font-medium text-slate-700 dark:text-slate-200">{i.nombre}</td>
                    <td className="px-4 py-2 text-slate-600 dark:text-slate-300">{i.cargo}</td>
                    <td className="px-4 py-2 text-slate-500">{formatearFecha(i.desde)} – {i.hasta ? formatearFecha(i.hasta) : 'culminación'}</td>
                    <td className="px-4 py-2">{i.constancia ? <span className="font-mono">{i.constancia}</span> : <Insignia tono="aviso">Pendiente</Insignia>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog abierto={modal?.tipo === 'integrantes'} titulo={`Emitir ${e('termino.constancia', 'plural').toLowerCase()} de los integrantes`} textoConfirmar="Emitir"
        cargando={procesando === 'integrantes'} onConfirmar={emitirIntegrantes} onCancelar={() => setModal(null)}
        mensaje={`Se emitirá una constancia con su propio código y QR para cada integrante que aún no tenga una vigente (${datos.integrantes.filter((i) => !i.constancia).length}). Cada persona recibirá un aviso y podrá descargarla desde Mi perfil.`} />
      <ConfirmDialog abierto={modal?.tipo === 'emitir'} titulo={`Emitir ${e('termino.constancia').toLowerCase()}`} textoConfirmar="Emitir" cargando={procesando === 'emitir'}
        mensaje="Se generará el código de verificación y quedará fija la información impresa (título, entidad, periodo, equipo y nota final)."
        onConfirmar={emitir} onCancelar={() => setModal(null)} />
      <ModalMotivo abierto={modal?.tipo === 'anular'} titulo={`Anular ${modal?.constancia?.codigo || ''}`} minimo={10} textoBoton="Anular constancia"
        descripcion="La constancia seguirá existiendo, pero el portal mostrará que está anulada."
        url={`constancias/${modal?.constancia?.id}/anular`} onCerrar={() => setModal(null)} onGuardado={() => { setModal(null); cargar() }} />
    </Tarjeta>
  )
}
