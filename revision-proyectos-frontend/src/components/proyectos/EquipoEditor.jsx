import { Plus, Star, Trash2 } from 'lucide-react'
import Boton, { BotonIcono } from '@/components/common/Boton'
import Campo from '@/components/common/Campo'
import SelectBuscable from '@/components/common/SelectBuscable'
import { useSistema } from '@/context/SistemaContext'

export const EQUIPO_VACIO = { jefe_principal_id: '', co_jefe_id: '', consultores: [] }

/**
 * Editor del equipo: jefe principal, co-jefe y consultores (uno principal).
 * Los jefes del area del proyecto aparecen primero como sugeridos.
 */
export default function EquipoEditor({ equipo, onChange, jefes = [], consultores = [], areaId, errores = {} }) {
  const { e } = useSistema()
  const poner = (campo, valor) => onChange({ ...equipo, [campo]: valor })

  const opcionesJefes = [...jefes]
    .sort((a, b) => Number(String(b.area_id) === String(areaId)) - Number(String(a.area_id) === String(areaId)))
    .map((j) => ({
      valor: j.id,
      etiqueta: `${j.nombre}${areaId && String(j.area_id) === String(areaId) ? ' (sugerido por área)' : ''}`,
      detalle: [j.detalle, `${j.proyectos_activos} proyecto(s) en ejecución`].filter(Boolean).join(' · '),
    }))
  const opcionesConsultores = consultores.map((c) => ({
    valor: c.id,
    etiqueta: c.nombre,
    detalle: [c.detalle, `${c.proyectos_activos} proyecto(s) en ejecución`].filter(Boolean).join(' · '),
  }))

  const cambiarConsultor = (indice, campo, valor) => {
    poner('consultores', equipo.consultores.map((c, i) => {
      if (campo === 'principal') return { ...c, principal: i === indice }
      return i === indice ? { ...c, [campo]: valor } : c
    }))
  }

  const quitar = (indice) => {
    const restantes = equipo.consultores.filter((_, i) => i !== indice)
    if (equipo.consultores[indice]?.principal && restantes.length) restantes[0] = { ...restantes[0], principal: true }
    poner('consultores', restantes)
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Campo etiqueta={e('cargo.jefe_principal')} requerido error={errores['equipo.jefe_principal_id']}
        ayuda="Al guardar se le pedirá declarar si tiene conflicto de interés.">
        <SelectBuscable opciones={opcionesJefes} valor={equipo.jefe_principal_id} onChange={(v) => poner('jefe_principal_id', v)}
          placeholder={`Seleccione el ${e('rol.jefe').toLowerCase()}`} error={!!errores['equipo.jefe_principal_id']} permitirVacio />
      </Campo>
      <Campo etiqueta={`${e('cargo.co_jefe')} (opcional)`} error={errores['equipo.co_jefe_id']}>
        <SelectBuscable opciones={opcionesJefes.filter((o) => String(o.valor) !== String(equipo.jefe_principal_id))}
          valor={equipo.co_jefe_id} onChange={(v) => poner('co_jefe_id', v)} placeholder="Ninguno" permitirVacio />
      </Campo>

      <div className="md:col-span-2">
        <p className="mb-1 text-xs font-medium text-slate-600 dark:text-slate-300">
          {e('rol.consultor', 'plural')}<span className="ml-0.5 text-red-500">*</span>
        </p>
        <div className="space-y-2">
          {equipo.consultores.length === 0 && (
            <p className="rounded-lg border border-dashed border-slate-200 px-3 py-3 text-center text-xs text-slate-500 dark:border-slate-700">
              Agregue al menos un {e('rol.consultor').toLowerCase()}.
            </p>
          )}
          {equipo.consultores.map((c, i) => (
            <div key={i} className="flex flex-col gap-2 rounded-lg border border-slate-200 p-2 sm:flex-row sm:items-center dark:border-slate-700">
              <div className="min-w-0 flex-1">
                <SelectBuscable
                  opciones={opcionesConsultores.filter((o) => String(o.valor) === String(c.user_id)
                    || !equipo.consultores.some((x) => String(x.user_id) === String(o.valor)))}
                  valor={c.user_id}
                  onChange={(v) => cambiarConsultor(i, 'user_id', v)}
                  placeholder={`Seleccione el ${e('rol.consultor').toLowerCase()}`}
                />
              </div>
              <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                <input type="radio" name="consultor-principal" checked={!!c.principal} onChange={() => cambiarConsultor(i, 'principal', true)}
                  className="accent-[var(--primario)]" />
                {c.principal ? <span className="inline-flex items-center gap-1 font-medium text-primario"><Star className="size-3.5" /> {e('cargo.consultor_principal')}</span> : 'Principal'}
              </label>
              <BotonIcono icono={Trash2} titulo="Quitar" tono="peligro" onClick={() => quitar(i)} />
            </div>
          ))}
        </div>
        {errores['equipo.consultores'] && <p className="mt-1 text-xs text-red-600">{errores['equipo.consultores']}</p>}
        <Boton variante="secundario" tamano="sm" icono={Plus} className="mt-2" disabled={equipo.consultores.length >= 10}
          onClick={() => poner('consultores', [...equipo.consultores, { user_id: '', principal: equipo.consultores.length === 0 }])}>
          Agregar {e('rol.consultor').toLowerCase()}
        </Boton>
      </div>
    </div>
  )
}
