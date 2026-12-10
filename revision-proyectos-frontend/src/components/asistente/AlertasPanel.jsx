import { useEffect, useState } from 'react'
import { CalendarClock, Handshake, MessageCircleQuestion } from 'lucide-react'
import { obtenerResumen } from '@/api/asistente'
import { useAsistente } from '@/components/asistente/AsistenteContext'
import { Aviso } from '@/components/common/Estados'
import { useSistema } from '@/context/SistemaContext'

function Enlace({ pregunta, onConsultar, children }) {
  return <button type="button" onClick={() => onConsultar(pregunta)} className="font-medium underline underline-offset-2 hover:text-primario">{children}</button>
}

/**
 * Alertas del resumen del asistente que el panel aun no muestra (sin duplicar avisos):
 *  - todos: actividades del cronograma atrasadas y acuerdos de acta vencidos;
 *  - consultor: ademas, sus entregables por vencer (el panel ya avisa los vencidos).
 * Lo que el panel ya tiene (vencidos, por revisar, conflictos) no se repite aqui.
 */
export default function AlertasPanel({ rol }) {
  const { e } = useSistema()
  const { abrir, preguntar } = useAsistente()
  const [datos, setDatos] = useState(null)

  useEffect(() => {
    let vigente = true
    // Si falla, el panel sigue igual: estas alertas son un complemento.
    obtenerResumen().then((d) => { if (vigente) setDatos(d) }).catch(() => {})
    return () => { vigente = false }
  }, [rol])

  if (!datos) return null
  const atrasadas = datos.actividades?.atrasadas || 0
  const acuerdos = datos.acuerdos?.vencidos || 0
  const porVencer = rol === 'consultor' ? datos.entregables?.por_vencer || 0 : 0
  if (!atrasadas && !acuerdos && !porVencer) return null

  const consultar = (pregunta) => {
    abrir()
    preguntar(pregunta)
  }

  return (
    <Aviso tono="aviso" icono={MessageCircleQuestion} className="mb-4" titulo="El asistente encontró pendientes">
      <ul className="mt-0.5 space-y-0.5">
        {porVencer > 0 && (
          <li className="flex items-center gap-1.5"><CalendarClock className="size-3.5 shrink-0" />
            <Enlace onConsultar={consultar} pregunta="¿Qué tengo pendiente?">{porVencer} {e('termino.entregable', porVencer === 1 ? 'singular' : 'plural').toLowerCase()} por vencer</Enlace> en los próximos {datos.dias_aviso} días</li>
        )}
        {atrasadas > 0 && (
          <li className="flex items-center gap-1.5"><CalendarClock className="size-3.5 shrink-0" />
            <Enlace onConsultar={consultar} pregunta="Actividades atrasadas">{atrasadas} actividad(es) del {e('termino.cronograma').toLowerCase()} atrasada(s)</Enlace></li>
        )}
        {acuerdos > 0 && (
          <li className="flex items-center gap-1.5"><Handshake className="size-3.5 shrink-0" />
            <Enlace onConsultar={consultar} pregunta="Acuerdos pendientes">{acuerdos} acuerdo(s) de acta con la fecha de compromiso vencida</Enlace></li>
        )}
      </ul>
    </Aviso>
  )
}
