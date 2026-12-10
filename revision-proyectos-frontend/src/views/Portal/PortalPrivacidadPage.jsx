import { useEffect, useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import api from '@/api/axios'
import { Cargando, EstadoVacio, Tarjeta } from '@/components/common/Estados'
import ContenidoHtml from '@/components/editor/ContenidoHtml'
import { mensajeError } from '@/utils/errores'

/**
 * Politica de privacidad de la institucion (Ley N.° 29733) en el portal publico.
 * El texto se edita en Configuracion > Institucion y llega ya limpio del servidor.
 */
export default function PortalPrivacidadPage() {
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    api.get('publico/portal/privacidad')
      .then(({ data }) => setDatos(data))
      .catch((e) => setError(mensajeError(e, 'No se pudo cargar la política de privacidad.')))
  }, [])

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="flex items-center gap-2 text-xl font-semibold text-slate-800 dark:text-slate-100">
        <ShieldCheck className="size-5 text-primario" /> Política de privacidad
      </h1>
      <p className="mt-1 text-xs text-slate-500">
        Tratamiento de datos personales conforme a la Ley N.° 29733, Ley de Protección de Datos Personales.
      </p>
      <Tarjeta className="mt-4 p-5">
        {error && <EstadoVacio titulo={error} />}
        {!error && !datos && <Cargando />}
        {datos && !datos.texto && <EstadoVacio titulo="La institución todavía no publicó su política de privacidad." />}
        {datos?.texto && (
          <>
            <ContenidoHtml html={datos.texto} className="text-sm" />
            <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800">
              {datos.institucion} · Versión {datos.version}
              {datos.correo && <> · Consultas: <a href={`mailto:${datos.correo}`} className="text-primario hover:underline">{datos.correo}</a></>}
            </p>
          </>
        )}
      </Tarjeta>
    </div>
  )
}
