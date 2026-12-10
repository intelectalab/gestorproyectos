import { useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { Download, FileText, Trash2, Upload } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import { useSistema } from '@/context/SistemaContext'
import { descargarArchivo, leerErrorBlob, tamanoLegible } from '@/utils/archivos'
import { notificarError } from '@/utils/errores'
import { formatearFechaHora } from '@/utils/fechas'

/**
 * Curriculum de una persona: ver, descargar, reemplazar (nueva version) y quitar.
 * url: 'usuarios/5/cv' (administrador) o 'perfil/cv' (Mi perfil).
 */
export default function SeccionCv({ url, cv, onCambio, editable = true }) {
  const { e } = useSistema()
  const entrada = useRef(null)
  const [subiendo, setSubiendo] = useState(false)
  const [quitando, setQuitando] = useState(false)

  const subir = async (archivo) => {
    if (!archivo) return
    if (archivo.size > 5 * 1024 * 1024) {
      toast.error('El currículum no debe pesar más de 5 MB.')
      return
    }
    const formulario = new FormData()
    formulario.append('cv', archivo)
    setSubiendo(true)
    try {
      const { data } = await api.post(url, formulario)
      toast.success(data.message)
      onCambio(data.cv)
    } catch (error) {
      notificarError(error, 'No se pudo subir el currículum.')
    } finally {
      setSubiendo(false)
      if (entrada.current) entrada.current.value = ''
    }
  }

  const quitar = async () => {
    setQuitando(true)
    try {
      const { data } = await api.delete(url)
      toast.success(data.message)
      onCambio(data.cv)
    } catch (error) {
      notificarError(error)
    } finally {
      setQuitando(false)
    }
  }

  const descargar = async () => {
    try {
      await descargarArchivo(url, 'curriculum')
    } catch (error) {
      notificarError(await leerErrorBlob(error), 'No se pudo descargar el currículum.')
    }
  }

  return (
    <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
      <p className="mb-2 text-xs font-medium text-slate-600 dark:text-slate-300">{e('campo.cv')}</p>
      {cv ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primario-suave text-primario">
            <FileText className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-slate-800 dark:text-slate-100">{cv.nombre}</p>
            <p className="text-xs text-slate-500">
              {cv.extension} · {tamanoLegible(cv.tamano)} · versión {cv.version} · {formatearFechaHora(cv.subido_at)}
              {cv.subido_por && ` · ${cv.subido_por}`}
            </p>
          </div>
          <div className="flex gap-1">
            <Boton variante="secundario" tamano="sm" icono={Download} onClick={descargar}>Descargar</Boton>
            {editable && (
              <>
                <Boton variante="secundario" tamano="sm" icono={Upload} cargando={subiendo} onClick={() => entrada.current?.click()}>Reemplazar</Boton>
                <Boton variante="fantasma" tamano="sm" icono={Trash2} cargando={quitando} onClick={quitar} title="Quitar (va a la Papelera)">Quitar</Boton>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-slate-500">Sin currículum. PDF o Word, máximo 5 MB.</p>
          {editable && (
            <Boton variante="secundario" tamano="sm" icono={Upload} cargando={subiendo} onClick={() => entrada.current?.click()}>Subir currículum</Boton>
          )}
        </div>
      )}
      <input
        ref={entrada}
        type="file"
        accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        className="hidden"
        aria-label="Archivo del currículum"
        onChange={(ev) => subir(ev.target.files?.[0])}
      />
      {cv?.version > 1 && (
        <p className="mt-2 text-xs text-slate-400">Las versiones anteriores se conservan. Al quitar la actual, vuelve a quedar la anterior.</p>
      )}
    </div>
  )
}
