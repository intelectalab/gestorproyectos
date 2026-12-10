import { useId } from 'react'
import Campo, { claseControl } from '@/components/common/Campo'
import SelectBuscable from '@/components/common/SelectBuscable'
import { useSistema } from '@/context/SistemaContext'
import { opcionesDe } from '@/utils/opciones'

export const PERFIL_JEFE_VACIO = { area_id: '', temas: [], cti_vitae_url: '', orcid: '' }
export const PERFIL_CONSULTOR_VACIO = { tipo_centro_id: '', centro_estudios: '', especialidad: '', area_id: '', cti_vitae_url: '', orcid: '' }

/** Convierte el perfil que envia la API en valores del formulario. */
export function perfilesDesdeApi(datos) {
  return {
    perfil_jefe: {
      area_id: datos?.perfil_jefe?.area_id ?? '',
      temas: (datos?.perfil_jefe?.temas || []).map((t) => t.id),
      cti_vitae_url: datos?.perfil_jefe?.cti_vitae_url ?? '',
      orcid: datos?.perfil_jefe?.orcid ?? '',
    },
    perfil_consultor: {
      tipo_centro_id: datos?.perfil_consultor?.tipo_centro_id ?? '',
      centro_estudios: datos?.perfil_consultor?.centro_estudios ?? '',
      especialidad: datos?.perfil_consultor?.especialidad ?? '',
      area_id: datos?.perfil_consultor?.area_id ?? '',
      cti_vitae_url: datos?.perfil_consultor?.cti_vitae_url ?? '',
      orcid: datos?.perfil_consultor?.orcid ?? '',
    },
  }
}

/** Convierte los valores del formulario al formato que espera la API (vacios a null). */
export function perfilesParaApi(valores) {
  const nulo = (v) => (v === '' || v === undefined ? null : v)
  return {
    perfil_jefe: {
      area_id: nulo(valores.perfil_jefe.area_id), temas: valores.perfil_jefe.temas,
      cti_vitae_url: nulo(valores.perfil_jefe.cti_vitae_url), orcid: nulo(valores.perfil_jefe.orcid),
    },
    perfil_consultor: {
      tipo_centro_id: nulo(valores.perfil_consultor.tipo_centro_id),
      centro_estudios: nulo(valores.perfil_consultor.centro_estudios),
      especialidad: nulo(valores.perfil_consultor.especialidad),
      area_id: nulo(valores.perfil_consultor.area_id),
      cti_vitae_url: nulo(valores.perfil_consultor.cti_vitae_url),
      orcid: nulo(valores.perfil_consultor.orcid),
    },
  }
}

/**
 * Campos del perfil de jefe y/o consultor. nombres: nombres actuales de los
 * elementos (para mostrar los que ya no estan activos en el catalogo).
 */
export function CamposPerfil({ mostrarJefe, mostrarConsultor, valores, onChange, opciones, errores = {}, nombres = {} }) {
  const { e, modulo } = useSistema()
  // Enlace CTI Vitae y ORCID: solo con el modulo opcional encendido.
  const investigador = (perfil) => modulo('ctivitae') && (
    <>
      <Campo etiqueta="Enlace CTI Vitae" htmlFor={`${idLista}-${perfil}-cti`} error={errores[`${perfil}.cti_vitae_url`]}>
        <input id={`${idLista}-${perfil}-cti`} type="url" value={valores[perfil].cti_vitae_url || ''} maxLength={255}
          onChange={(ev) => poner(perfil, 'cti_vitae_url', ev.target.value)} placeholder="https://ctivitae.concytec.gob.pe/..."
          className={claseControl(errores[`${perfil}.cti_vitae_url`])} />
      </Campo>
      <Campo etiqueta="ORCID" htmlFor={`${idLista}-${perfil}-orcid`} error={errores[`${perfil}.orcid`]} ayuda="Formato 0000-0000-0000-000X.">
        <input id={`${idLista}-${perfil}-orcid`} value={valores[perfil].orcid || ''} maxLength={19}
          onChange={(ev) => poner(perfil, 'orcid', ev.target.value.toUpperCase())} placeholder="0000-0000-0000-0000"
          className={`${claseControl(errores[`${perfil}.orcid`])} font-mono`} />
      </Campo>
    </>
  )
  const idLista = useId()
  const poner = (perfil, campo, valor) => onChange({ ...valores, [perfil]: { ...valores[perfil], [campo]: valor } })

  // Temas inactivos que la persona ya tenia se muestran para no perderlos.
  const temas = [...(opciones?.temas || [])]
  for (const t of nombres.temas || []) {
    if (!temas.some((x) => x.id === t.id)) temas.push({ id: t.id, nombre: `${t.nombre} (inactivo)` })
  }

  return (
    <>
      {mostrarJefe && (
        <fieldset className="grid gap-3 rounded-lg border border-slate-200 p-3 sm:col-span-2 sm:grid-cols-2 dark:border-slate-700">
          <legend className="px-1 text-xs font-semibold text-slate-700 dark:text-slate-200">Perfil de {e('rol.jefe').toLowerCase()}</legend>
          <Campo etiqueta={e('campo.area')} error={errores['perfil_jefe.area_id']}>
            <SelectBuscable
              opciones={opcionesDe(opciones?.areas, valores.perfil_jefe.area_id, nombres.areaJefe)}
              valor={valores.perfil_jefe.area_id}
              onChange={(v) => poner('perfil_jefe', 'area_id', v)}
              permitirVacio
            />
          </Campo>
          <Campo etiqueta={e('campo.temas')} error={errores['perfil_jefe.temas'] || errores['perfil_jefe.temas.0']}
            ayuda="Sirven para sugerirlo al asignar proyectos.">
            <SelectBuscable
              multiple
              opciones={temas.map((t) => ({ valor: t.id, etiqueta: t.nombre }))}
              valor={valores.perfil_jefe.temas}
              onChange={(v) => poner('perfil_jefe', 'temas', v)}
              placeholder="Seleccione los temas"
            />
          </Campo>
          {investigador('perfil_jefe')}
        </fieldset>
      )}

      {mostrarConsultor && (
        <fieldset className="grid gap-3 rounded-lg border border-slate-200 p-3 sm:col-span-2 sm:grid-cols-2 dark:border-slate-700">
          <legend className="px-1 text-xs font-semibold text-slate-700 dark:text-slate-200">Perfil de {e('rol.consultor').toLowerCase()}</legend>
          <Campo etiqueta={e('campo.tipo_centro')} error={errores['perfil_consultor.tipo_centro_id']}>
            <SelectBuscable
              opciones={opcionesDe(opciones?.tipos_centro_estudios, valores.perfil_consultor.tipo_centro_id, nombres.tipoCentro)}
              valor={valores.perfil_consultor.tipo_centro_id}
              onChange={(v) => poner('perfil_consultor', 'tipo_centro_id', v)}
              permitirVacio
            />
          </Campo>
          <Campo etiqueta={e('campo.centro_estudios')} htmlFor={`${idLista}-centro`} error={errores['perfil_consultor.centro_estudios']}
            ayuda="Elija uno de la lista para escribirlo igual que los demás.">
            <input id={`${idLista}-centro`} list={`${idLista}-centros`} value={valores.perfil_consultor.centro_estudios}
              onChange={(ev) => poner('perfil_consultor', 'centro_estudios', ev.target.value)} maxLength={200}
              className={claseControl(errores['perfil_consultor.centro_estudios'])} />
            <datalist id={`${idLista}-centros`}>
              {(opciones?.centros_estudio || []).map((c) => <option key={c} value={c} />)}
            </datalist>
          </Campo>
          <Campo etiqueta={e('campo.especialidad')} htmlFor={`${idLista}-esp`} error={errores['perfil_consultor.especialidad']}>
            <input id={`${idLista}-esp`} value={valores.perfil_consultor.especialidad}
              onChange={(ev) => poner('perfil_consultor', 'especialidad', ev.target.value)} maxLength={150}
              className={claseControl(errores['perfil_consultor.especialidad'])} />
          </Campo>
          <Campo etiqueta={e('campo.area')} error={errores['perfil_consultor.area_id']}>
            <SelectBuscable
              opciones={opcionesDe(opciones?.areas, valores.perfil_consultor.area_id, nombres.areaConsultor)}
              valor={valores.perfil_consultor.area_id}
              onChange={(v) => poner('perfil_consultor', 'area_id', v)}
              permitirVacio
            />
          </Campo>
          {investigador('perfil_consultor')}
        </fieldset>
      )}
    </>
  )
}

/** Nombres actuales de los elementos del perfil (para opciones inactivas). */
export function nombresPerfil(datos) {
  return {
    areaJefe: datos?.perfil_jefe?.area,
    temas: datos?.perfil_jefe?.temas || [],
    tipoCentro: datos?.perfil_consultor?.tipo_centro,
    areaConsultor: datos?.perfil_consultor?.area,
  }
}
