import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { ArchiveRestore, Plus, Save, Scale, Trash2, TriangleAlert } from 'lucide-react'
import api from '@/api/axios'
import Boton, { BotonIcono } from '@/components/common/Boton'
import Campo, { Casilla, claseControl } from '@/components/common/Campo'
import { Aviso } from '@/components/common/Estados'
import Modal from '@/components/common/Modal'
import { datosPapelera, erroresDeCampos, notificarError } from '@/utils/errores'

const VACIA = {
  nombre: '', descripcion: '', escala_min: 0, escala_max: 20, activo: true, es_predeterminada: false,
  criterios: [{ nombre: '', descripcion: '', peso: 100 }],
  niveles: [{ nombre: 'Inicio', nota_min: 0, nota_max: 10 }, { nombre: 'En proceso', nota_min: 11, nota_max: 13 }, { nombre: 'Logrado', nota_min: 14, nota_max: 17 }, { nombre: 'Destacado', nota_min: 18, nota_max: 20 }],
}

/** Crear o editar una rubrica con sus criterios y niveles. */
export default function ModalRubrica({ abierto, rubrica, onCerrar, onGuardado }) {
  const [datos, setDatos] = useState(VACIA)
  const [errores, setErrores] = useState({})
  const [papelera, setPapelera] = useState(null)
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (!abierto) return
    setErrores({})
    setPapelera(null)
    setDatos(rubrica ? {
      ...rubrica,
      criterios: rubrica.criterios.map((c) => ({ nombre: c.nombre, descripcion: c.descripcion || '', peso: Number(c.peso) })),
      niveles: rubrica.niveles.map((n) => ({ nombre: n.nombre, nota_min: Number(n.nota_min), nota_max: Number(n.nota_max) })),
    } : VACIA)
  }, [abierto, rubrica])

  const poner = (campo, valor) => setDatos((d) => ({ ...d, [campo]: valor }))
  const ponerFila = (lista, i, campo, valor) => poner(lista, datos[lista].map((x, j) => (j === i ? { ...x, [campo]: valor } : x)))
  const suma = datos.criterios.reduce((s, c) => s + (Number(c.peso) || 0), 0)

  const guardar = async () => {
    setGuardando(true)
    setPapelera(null)
    try {
      const cuerpo = {
        ...datos,
        escala_min: Number(datos.escala_min), escala_max: Number(datos.escala_max),
        criterios: datos.criterios.map((c) => ({ ...c, peso: Number(c.peso) })),
        niveles: datos.niveles.map((n) => ({ ...n, nota_min: Number(n.nota_min), nota_max: Number(n.nota_max) })),
      }
      const { data } = rubrica ? await api.put(`rubricas/${rubrica.id}`, cuerpo) : await api.post('rubricas', cuerpo)
      toast.success(data.message)
      onGuardado()
    } catch (error) {
      setErrores(erroresDeCampos(error))
      if (datosPapelera(error)) setPapelera(error.response.data.message)
      else notificarError(error, 'No se pudo guardar la rúbrica.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} bloquearCierre={guardando} tamano="xl" icono={Scale}
      titulo={rubrica ? 'Editar rúbrica' : 'Nueva rúbrica'} descripcion="Los cambios no modifican las calificaciones ya registradas."
      pie={<><Boton variante="secundario" onClick={onCerrar} disabled={guardando}>Cancelar</Boton><Boton icono={Save} cargando={guardando} onClick={guardar}>Guardar</Boton></>}>
      <div className="space-y-4">
        {papelera && <Aviso tono="aviso" icono={ArchiveRestore}>{papelera}</Aviso>}
        <div className="grid gap-3 sm:grid-cols-4">
          <Campo etiqueta="Nombre" requerido error={errores.nombre} className="sm:col-span-2">
            <input value={datos.nombre} onChange={(ev) => poner('nombre', ev.target.value)} maxLength={120} className={claseControl(errores.nombre)} />
          </Campo>
          <Campo etiqueta="Nota mínima" requerido error={errores.escala_min}>
            <input type="number" value={datos.escala_min} onChange={(ev) => poner('escala_min', ev.target.value)} className={claseControl(errores.escala_min)} />
          </Campo>
          <Campo etiqueta="Nota máxima" requerido error={errores.escala_max}>
            <input type="number" value={datos.escala_max} onChange={(ev) => poner('escala_max', ev.target.value)} className={claseControl(errores.escala_max)} />
          </Campo>
          <Campo etiqueta="Descripción" className="sm:col-span-4">
            <input value={datos.descripcion || ''} onChange={(ev) => poner('descripcion', ev.target.value)} maxLength={255} className={claseControl()} />
          </Campo>
          <div className="flex flex-wrap gap-4 sm:col-span-4">
            <Casilla id="ru-activo" etiqueta="Activa" checked={datos.activo} onChange={(v) => poner('activo', v)} disabled={rubrica?.es_predeterminada} />
            <Casilla id="ru-pred" etiqueta="Predeterminada (se usa si el proyecto no elige otra)" checked={datos.es_predeterminada}
              onChange={(v) => poner('es_predeterminada', v)} disabled={rubrica?.es_predeterminada} />
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">Criterios</p>
            <span className={`text-xs font-semibold ${Math.abs(suma - 100) < 0.001 ? 'text-emerald-600' : 'text-red-600'}`}>Suma: {suma} %</span>
          </div>
          {errores.criterios && <Aviso tono="peligro" icono={TriangleAlert} className="mb-2">{errores.criterios}</Aviso>}
          <div className="space-y-1.5">
            {datos.criterios.map((c, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2">
                <input value={c.nombre} onChange={(ev) => ponerFila('criterios', i, 'nombre', ev.target.value)} maxLength={120} placeholder="Criterio"
                  aria-label="Nombre del criterio" className={`${claseControl(errores[`criterios.${i}.nombre`])} min-w-40 flex-1`} />
                <input value={c.descripcion} onChange={(ev) => ponerFila('criterios', i, 'descripcion', ev.target.value)} maxLength={255} placeholder="Descripción"
                  aria-label="Descripción del criterio" className={`${claseControl()} min-w-40 flex-[2]`} />
                <input type="number" value={c.peso} onChange={(ev) => ponerFila('criterios', i, 'peso', ev.target.value)} min={1} max={100}
                  aria-label="Peso del criterio" className={`${claseControl(errores[`criterios.${i}.peso`])} w-20 text-right`} />
                <BotonIcono icono={Trash2} titulo="Quitar" tono="peligro" disabled={datos.criterios.length === 1}
                  onClick={() => poner('criterios', datos.criterios.filter((_, j) => j !== i))} />
              </div>
            ))}
          </div>
          <Boton variante="fantasma" tamano="sm" icono={Plus} className="mt-1.5" onClick={() => poner('criterios', [...datos.criterios, { nombre: '', descripcion: '', peso: 0 }])}>Agregar criterio</Boton>
        </div>

        <div>
          <p className="mb-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">Niveles de logro</p>
          {errores.niveles && <Aviso tono="peligro" icono={TriangleAlert} className="mb-2">{errores.niveles}</Aviso>}
          <div className="space-y-1.5">
            {datos.niveles.map((n, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2">
                <input value={n.nombre} onChange={(ev) => ponerFila('niveles', i, 'nombre', ev.target.value)} maxLength={60} placeholder="Nivel"
                  aria-label="Nombre del nivel" className={`${claseControl()} min-w-32 flex-1`} />
                <span className="text-xs text-slate-500">de</span>
                <input type="number" value={n.nota_min} onChange={(ev) => ponerFila('niveles', i, 'nota_min', ev.target.value)} aria-label="Nota desde" className={`${claseControl()} w-20 text-right`} />
                <span className="text-xs text-slate-500">a</span>
                <input type="number" value={n.nota_max} onChange={(ev) => ponerFila('niveles', i, 'nota_max', ev.target.value)} aria-label="Nota hasta" className={`${claseControl()} w-20 text-right`} />
                <BotonIcono icono={Trash2} titulo="Quitar" tono="peligro" disabled={datos.niveles.length === 1}
                  onClick={() => poner('niveles', datos.niveles.filter((_, j) => j !== i))} />
              </div>
            ))}
          </div>
          <Boton variante="fantasma" tamano="sm" icono={Plus} className="mt-1.5" onClick={() => poner('niveles', [...datos.niveles, { nombre: '', nota_min: 0, nota_max: 0 }])}>Agregar nivel</Boton>
        </div>
      </div>
    </Modal>
  )
}
