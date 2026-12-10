import { Plus, Star, Trash2 } from 'lucide-react'
import Boton, { BotonIcono } from '@/components/common/Boton'
import { claseControl } from '@/components/common/Campo'
import { InsigniaAcceso } from '@/components/entidades/ModalAccesosContraparte'
import { useSistema } from '@/context/SistemaContext'

export const CONTACTO_VACIO = { id: null, nombres: '', cargo: '', email: '', celular: '', telefono: '', es_principal: false }

/**
 * Lista editable de contactos de una entidad. errores: { 'contactos.0.email': '...' }.
 * Cada fila tiene una clave local (_clave) para que React no mezcle filas al quitar.
 */
export default function ContactosEditor({ contactos, onChange, errores = {} }) {
  const { e } = useSistema()

  const cambiar = (indice, campo, valor) => {
    onChange(contactos.map((c, i) => {
      if (campo === 'es_principal') return { ...c, es_principal: i === indice }
      return i === indice ? { ...c, [campo]: valor } : c
    }))
  }

  const agregar = () => {
    onChange([...contactos, { ...CONTACTO_VACIO, _clave: crypto.randomUUID(), es_principal: contactos.length === 0 }])
  }

  const quitar = (indice) => {
    const restantes = contactos.filter((_, i) => i !== indice)
    // Si se quita el principal, el primero que quede pasa a serlo.
    if (contactos[indice].es_principal && restantes.length) restantes[0] = { ...restantes[0], es_principal: true }
    onChange(restantes)
  }

  const error = (i, campo) => errores[`contactos.${i}.${campo}`]

  return (
    <div className="space-y-2">
      {contactos.length === 0 && (
        <p className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-500 dark:border-slate-700">
          Sin {e('termino.contacto', 'plural').toLowerCase()}. Agregue al menos uno para coordinar con la entidad.
        </p>
      )}

      {contactos.map((c, i) => (
        <div key={c.id || c._clave} className={`rounded-lg border p-3 ${c.es_principal ? 'border-primario-borde bg-primario-suave/40' : 'border-slate-200 dark:border-slate-700'}`}>
          <div className="mb-2 flex items-center justify-between gap-2">
            <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
              <input
                type="radio"
                name="contacto-principal"
                checked={c.es_principal}
                onChange={() => cambiar(i, 'es_principal', true)}
                className="accent-[var(--primario)]"
              />
              {c.es_principal ? <span className="inline-flex items-center gap-1 text-primario"><Star className="size-3.5" /> Contacto principal</span> : 'Marcar como principal'}
            </label>
            <span className="flex items-center gap-1">
              <InsigniaAcceso acceso={c.acceso} />
              <BotonIcono icono={Trash2} titulo="Quitar contacto" tono="peligro" onClick={() => quitar(i)} />
            </span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <input value={c.nombres} onChange={(ev) => cambiar(i, 'nombres', ev.target.value)} maxLength={150}
                placeholder="Nombres y apellidos *" aria-label="Nombres y apellidos del contacto" className={claseControl(error(i, 'nombres'))} />
              {error(i, 'nombres') && <p className="mt-0.5 text-xs text-red-600">{error(i, 'nombres')}</p>}
            </div>
            <input value={c.cargo || ''} onChange={(ev) => cambiar(i, 'cargo', ev.target.value)} maxLength={120}
              placeholder={e('campo.cargo')} aria-label="Cargo del contacto" className={claseControl()} />
            <div>
              <input type="email" value={c.email || ''} onChange={(ev) => cambiar(i, 'email', ev.target.value)} maxLength={150}
                placeholder="Correo" aria-label="Correo del contacto" className={claseControl(error(i, 'email'))} />
              {error(i, 'email') && <p className="mt-0.5 text-xs text-red-600">{error(i, 'email')}</p>}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input value={c.celular || ''} onChange={(ev) => cambiar(i, 'celular', ev.target.value)} maxLength={20} inputMode="tel"
                placeholder="Celular" aria-label="Celular del contacto" className={claseControl(error(i, 'celular'))} />
              <input value={c.telefono || ''} onChange={(ev) => cambiar(i, 'telefono', ev.target.value)} maxLength={20} inputMode="tel"
                placeholder="Teléfono" aria-label="Teléfono del contacto" className={claseControl(error(i, 'telefono'))} />
            </div>
          </div>
        </div>
      ))}

      {errores.contactos && <p className="text-xs text-red-600">{errores.contactos}</p>}
      <Boton variante="secundario" tamano="sm" icono={Plus} onClick={agregar} disabled={contactos.length >= 20}>
        Agregar {e('termino.contacto').toLowerCase()}
      </Boton>
    </div>
  )
}
