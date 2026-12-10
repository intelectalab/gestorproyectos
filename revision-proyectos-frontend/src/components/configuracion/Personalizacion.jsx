import { useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { CircleCheck, FolderKanban, ImageOff, ImagePlus, LayoutDashboard, RotateCcw, TriangleAlert, Users } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import { ImagenLogo } from '@/components/common/Logo'
import { variablesApariencia } from '@/utils/apariencia'
import { FONDO_OSCURO, TEXTO_OSCURO, ajustarContraste, contraste, primarioModoOscuro } from '@/utils/colores'
import { notificarError } from '@/utils/errores'

/**
 * Piezas de la personalizacion visual en Configuracion: archivos (logo oscuro, favicon,
 * fondo del login, firma), revision de contraste y vista previa de la apariencia.
 * Nada de esto se aplica a los demas hasta pulsar "Guardar cambios".
 */

/** Boton "Restablecer valores originales" de una seccion: solo llena el formulario. */
export function BotonRestablecer({ onClick, disabled }) {
  return (
    <Boton variante="secundario" tamano="sm" icono={RotateCcw} onClick={onClick} disabled={disabled}>
      Restablecer valores originales
    </Boton>
  )
}

/** Direccion para mostrar un archivo con sesion (la firma no es publica). */
function useArchivoPrivado(tipo, ruta, activo) {
  const [leido, setLeido] = useState({ ruta: null, url: null })
  useEffect(() => {
    if (!activo || !ruta) return undefined
    let vigente = true
    let creada = null
    api.get(`configuracion/archivo/${tipo}`, { params: { ruta }, responseType: 'blob' })
      .then(({ data }) => {
        if (!vigente) return
        creada = URL.createObjectURL(data)
        setLeido({ ruta, url: creada })
      })
      .catch(() => vigente && setLeido({ ruta, url: null }))
    return () => {
      vigente = false
      if (creada) URL.revokeObjectURL(creada)
    }
  }, [tipo, ruta, activo])
  return activo && leido.ruta === ruta ? leido.url : null
}

/**
 * Archivo de la personalizacion. Al elegirlo se sube al servidor (sin aplicarse) y el
 * formulario guarda su ruta; se aplica al pulsar "Guardar cambios".
 */
export function ArchivoPersonalizado({
  tipo, etiqueta, ayuda, acepta, ruta, guardado, local, onCambio, editable, fondoOscuro = false, privado = false, alto = 'h-24',
}) {
  const entrada = useRef(null)
  const [subiendo, setSubiendo] = useState(false)
  const esGuardado = !!ruta && ruta === guardado?.ruta
  const privadaUrl = useArchivoPrivado(tipo, ruta, privado && !local)
  const src = local || (privado ? privadaUrl : esGuardado ? guardado?.url : null)

  const subir = async (archivo) => {
    if (!archivo) return
    const formulario = new FormData()
    formulario.append('archivo', archivo)
    setSubiendo(true)
    try {
      const { data } = await api.post(`configuracion/archivo/${tipo}`, formulario)
      onCambio(data.ruta, URL.createObjectURL(archivo))
      toast.success(data.message)
    } catch (error) {
      notificarError(error, 'No se pudo subir el archivo.')
    } finally {
      setSubiendo(false)
      if (entrada.current) entrada.current.value = ''
    }
  }

  return (
    <div>
      <p className="mb-1 text-xs font-semibold text-slate-700 dark:text-slate-200">{etiqueta}</p>
      <div className={`flex ${alto} items-center justify-center overflow-hidden rounded-lg border border-dashed border-slate-300 p-2 dark:border-slate-700
        ${fondoOscuro ? 'bg-slate-800' : 'bg-slate-50 dark:bg-slate-800/40'}`}>
        {src ? (
          <img src={src} alt={etiqueta} className="max-h-full max-w-full object-contain" />
        ) : (
          <span className={`px-2 text-center text-xs ${fondoOscuro ? 'text-slate-300' : 'text-slate-400'}`}>{ruta ? 'Archivo listo para guardar' : 'Sin archivo'}</span>
        )}
      </div>
      {ayuda && <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">{ayuda}</p>}
      {ruta && !esGuardado && <p className="mt-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">Sin guardar: los demás lo verán al pulsar &quot;Guardar cambios&quot;.</p>}
      {editable && (
        <div className="mt-2 flex flex-wrap gap-2">
          <input ref={entrada} type="file" accept={acepta} className="hidden" onChange={(ev) => subir(ev.target.files?.[0])} aria-label={`Archivo: ${etiqueta}`} />
          <Boton variante="secundario" tamano="sm" icono={ImagePlus} cargando={subiendo} onClick={() => entrada.current?.click()}>
            {ruta ? 'Cambiar' : 'Subir'}
          </Boton>
          {ruta && <Boton variante="fantasma" tamano="sm" icono={ImageOff} disabled={subiendo} onClick={() => onCambio(null, null)}>Quitar</Boton>}
        </div>
      )}
    </div>
  )
}

function Fila({ titulo, detalle, fondo, texto, valor, minimo, propuesta, onUsar, editable, nota }) {
  const cumple = valor >= minimo
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-slate-100 py-2 last:border-0 dark:border-slate-800">
      <span className="inline-flex h-7 w-16 shrink-0 items-center justify-center rounded-md border border-black/10 text-[11px] font-semibold" style={{ background: fondo, color: texto }}>
        Aa
      </span>
      <div className="min-w-40 flex-1">
        <p className="text-xs font-medium text-slate-700 dark:text-slate-200">{titulo}</p>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">{detalle}</p>
      </div>
      <span className={`inline-flex items-center gap-1 text-xs font-semibold ${cumple ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
        {cumple ? <CircleCheck className="size-3.5" /> : <TriangleAlert className="size-3.5" />}
        {valor.toFixed(1)} : 1 <span className="font-normal text-slate-400">(mín. {minimo})</span>
      </span>
      {!cumple && propuesta && editable && (
        <Boton tamano="sm" variante="secundario" onClick={() => onUsar(propuesta)}>
          <span className="inline-block size-3 rounded-sm border border-black/10" style={{ background: propuesta }} /> Usar {propuesta}
        </Boton>
      )}
      {nota && <p className="w-full text-[11px] text-slate-500 dark:text-slate-400">{nota}</p>}
    </div>
  )
}

/**
 * Revision de contraste AA de los colores en modo claro y oscuro, con una variante
 * corregida cuando no se cumple. El principal del modo oscuro se aclara solo.
 */
export function PanelContraste({ primario, acento, onPrimario, onAcento, editable }) {
  const valido = (c) => /^#[0-9a-f]{6}$/i.test(c || '')
  if (!valido(primario) || !valido(acento)) return null
  const claro = primarioModoOscuro(primario)

  return (
    <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
      <p className="mb-1 text-xs font-semibold text-slate-800 dark:text-slate-100">Contraste (accesibilidad AA)</p>
      <p className="mb-1 text-[11px] text-slate-500">Texto normal: 4.5 a 1. Títulos grandes e iconos: 3 a 1.</p>
      <Fila titulo="Botones (texto blanco sobre el principal)" detalle="Modo claro. También aplica a enlaces y menú activo sobre blanco."
        fondo={primario} texto="#FFFFFF" valor={contraste(primario, '#FFFFFF')} minimo={4.5}
        propuesta={ajustarContraste(primario, '#FFFFFF', 4.5)} onUsar={onPrimario} editable={editable} />
      <Fila titulo="Modo oscuro (principal aclarado)" detalle={`Se usa ${claro} sobre las tarjetas oscuras.`}
        fondo={FONDO_OSCURO} texto={claro} valor={Math.min(contraste(claro, FONDO_OSCURO), contraste(claro, TEXTO_OSCURO))} minimo={4.5}
        nota="El sistema aclara el color principal en modo oscuro hasta que se lea bien; no hace falta elegir otro." />
      <Fila titulo="Acento sobre fondo claro" detalle="Iconos y textos destacados."
        fondo="#FFFFFF" texto={acento} valor={contraste(acento, '#FFFFFF')} minimo={3}
        propuesta={ajustarContraste(acento, '#FFFFFF', 3)} onUsar={onAcento} editable={editable} />
      <Fila titulo="Acento sobre el principal" detalle="Título resaltado del panel del login."
        fondo={primario} texto={acento} valor={contraste(acento, primario)} minimo={3}
        propuesta={ajustarContraste(acento, primario, 3)} onUsar={onAcento} editable={editable} />
      <Fila titulo="Acento en modo oscuro" detalle="Iconos y textos destacados sobre las tarjetas oscuras."
        fondo={FONDO_OSCURO} texto={acento} valor={contraste(acento, FONDO_OSCURO)} minimo={3} />
    </div>
  )
}

/** Muestra de la interfaz con los valores sin guardar (colores, tipografia, esquinas, logo). */
function MuestraInterfaz({ oscuro, valores, logoUrl, logoOscuroUrl }) {
  const primario = valores.apariencia.color_primario
  const estilo = {
    ...variablesApariencia(valores.apariencia.tipografia, valores.apariencia.radio),
    '--primario': oscuro ? primarioModoOscuro(primario) : primario,
    '--acento': valores.apariencia.color_acento,
    fontFamily: 'var(--fuente)',
  }
  const sigla = valores.institucion?.sigla || 'SRP'
  return (
    <div className={oscuro ? 'dark' : 'tema-claro'}>
      <div style={estilo} className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">
        <div className="flex min-h-44">
          <div className="w-36 shrink-0 space-y-1 border-r border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-2 flex items-center gap-1.5">
              {logoUrl ? (
                <ImagenLogo logo={logoUrl} logoOscuro={logoOscuroUrl} fondoOscuro={oscuro} alt="Logo" alto="h-6" />
              ) : (
                <span className="flex size-6 items-center justify-center rounded-lg bg-primario text-[9px] font-bold text-white dark:text-slate-950">{sigla}</span>
              )}
            </div>
            <span className="flex items-center gap-1.5 rounded-lg bg-primario-suave px-2 py-1 font-medium text-primario"><LayoutDashboard className="size-3.5" /> Panel</span>
            <span className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-slate-500"><FolderKanban className="size-3.5" /> Proyectos</span>
            <span className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-slate-500"><Users className="size-3.5" /> Usuarios</span>
          </div>
          <div className="flex-1 space-y-2 p-3">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">Proyectos en ejecución</p>
            <div className="rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-900">
              <p className="font-medium text-slate-800 dark:text-slate-100">PIA-2026-0001</p>
              <p className="text-[11px] text-slate-500">Texto de ejemplo con la tipografía elegida.</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="inline-flex h-7 items-center rounded-lg bg-primario px-2.5 font-semibold text-white dark:text-slate-950">Botón</span>
                <span className="font-medium text-primario underline">Enlace</span>
                <span className="rounded-md bg-acento-suave px-1.5 py-0.5 font-medium text-acento">Insignia</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export function VistaPreviaApariencia(props) {
  return (
    <div className="space-y-3">
      <div>
        <p className="mb-1 text-xs font-medium text-slate-500">Modo claro</p>
        <MuestraInterfaz {...props} oscuro={false} />
      </div>
      <div>
        <p className="mb-1 text-xs font-medium text-slate-500">Modo oscuro</p>
        <MuestraInterfaz {...props} oscuro />
      </div>
      <p className="text-[11px] text-slate-400">Vista previa con los valores del formulario. Se aplican a todos al pulsar &quot;Guardar cambios&quot;.</p>
    </div>
  )
}
