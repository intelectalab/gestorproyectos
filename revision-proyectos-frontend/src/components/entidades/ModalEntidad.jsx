import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import toast from 'react-hot-toast'
import { ArchiveRestore, Building2, Save, Search } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import Campo, { Casilla, claseControl } from '@/components/common/Campo'
import { Aviso, Cargando } from '@/components/common/Estados'
import Modal from '@/components/common/Modal'
import SelectBuscable from '@/components/common/SelectBuscable'
import ContactosEditor from '@/components/entidades/ContactosEditor'
import { useAuth } from '@/context/AuthContext'
import { useSistema } from '@/context/SistemaContext'
import { datosPapelera, erroresDeCampos, mensajeError, notificarError } from '@/utils/errores'
import { opcionesDe, useCatalogos, useDistritos } from '@/utils/opciones'

const VACIO = {
  ruc: '', razon_social: '', nombre_comercial: '', tipo_entidad_id: '', sector_id: '', direccion: '',
  distrito_id: '', telefono: '', email: '', pagina_web: '', observaciones: '', activo: true,
}

/** Crear o editar una entidad con sus contactos. entidadId = null para crear. */
export default function ModalEntidad({ abierto, entidadId, onCerrar, onGuardado }) {
  const navigate = useNavigate()
  const { e } = useSistema()
  const { puede } = useAuth()
  const catalogos = useCatalogos(['tipos_entidad', 'sectores'])
  const distritos = useDistritos()
  const [datos, setDatos] = useState(VACIO)
  const [contactos, setContactos] = useState([])
  const [nombres, setNombres] = useState({})
  const [errores, setErrores] = useState({})
  const [papelera, setPapelera] = useState(null)
  const [cargando, setCargando] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [consultando, setConsultando] = useState(false)
  const editando = !!entidadId

  useEffect(() => {
    if (!abierto) return
    setErrores({})
    setPapelera(null)
    if (!entidadId) {
      setDatos(VACIO)
      setContactos([])
      setNombres({})
      return
    }
    setCargando(true)
    api.get(`entidades/${entidadId}`)
      .then(({ data }) => {
        setDatos(Object.fromEntries(Object.keys(VACIO).map((k) => [k, data[k] ?? VACIO[k]])))
        setContactos(data.contactos.map((c) => ({ ...c, cargo: c.cargo || '', email: c.email || '', celular: c.celular || '', telefono: c.telefono || '' })))
        setNombres({ tipo: data.tipo_entidad, sector: data.sector })
      })
      .catch((err) => {
        notificarError(err)
        onCerrar()
      })
      .finally(() => setCargando(false))
  }, [abierto, entidadId, onCerrar])

  const poner = (campo, valor) => {
    setDatos((d) => ({ ...d, [campo]: valor }))
    setErrores((x) => ({ ...x, [campo]: undefined }))
  }
  const alEscribir = (campo) => (ev) => poner(campo, ev.target.value)

  const consultarRuc = async () => {
    setConsultando(true)
    setErrores((x) => ({ ...x, ruc: undefined }))
    setPapelera(null)
    try {
      const { data } = await api.get('entidades/consultar-ruc', { params: { ruc: datos.ruc, ignorar_id: entidadId || undefined } })
      setDatos((d) => ({
        ...d,
        razon_social: data.datos.razon_social || d.razon_social,
        direccion: data.datos.direccion || d.direccion,
        distrito_id: data.datos.distrito_id || d.distrito_id,
      }))
      toast.success(data.message)
    } catch (error) {
      const enPapelera = datosPapelera(error)
      if (enPapelera) setPapelera(error.response.data.message)
      else if (error.response?.status === 422 && error.response.data?.errors?.ruc) setErrores((x) => ({ ...x, ruc: error.response.data.errors.ruc[0] }))
      else if (!error.manejado) toast.error(mensajeError(error))
    } finally {
      setConsultando(false)
    }
  }

  const guardar = async (ev) => {
    ev.preventDefault()
    setGuardando(true)
    setPapelera(null)
    try {
      const cuerpo = {
        ...datos,
        tipo_entidad_id: datos.tipo_entidad_id || null,
        sector_id: datos.sector_id || null,
        distrito_id: datos.distrito_id || null,
        contactos: contactos.map(({ _clave, ...c }) => c),
      }
      const { data } = editando ? await api.put(`entidades/${entidadId}`, cuerpo) : await api.post('entidades', cuerpo)
      toast.success(data.message)
      onGuardado(data.entidad)
    } catch (error) {
      setErrores(erroresDeCampos(error))
      if (datosPapelera(error)) setPapelera(error.response.data.message)
      else notificarError(error, 'No se pudo guardar la entidad.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      bloquearCierre={guardando}
      tamano="xl"
      icono={Building2}
      titulo={editando ? `Editar ${e('termino.entidad').toLowerCase()}` : `Nueva ${e('termino.entidad').toLowerCase()}`}
      descripcion="Los campos con * son obligatorios."
      pie={
        <>
          <Boton variante="secundario" onClick={onCerrar} disabled={guardando}>Cancelar</Boton>
          <Boton type="submit" form="form-entidad" cargando={guardando} icono={Save} disabled={cargando}>Guardar</Boton>
        </>
      }
    >
      {cargando ? (
        <Cargando />
      ) : (
        <form id="form-entidad" onSubmit={guardar} noValidate className="grid gap-5 lg:grid-cols-[1fr_340px]">
          <div className="grid content-start gap-3 sm:grid-cols-2">
            {papelera && (
              <Aviso tono="aviso" icono={ArchiveRestore} titulo="La entidad está en la Papelera" className="sm:col-span-2">
                <p>{papelera}</p>
                {puede('papelera', 'editar') && (
                  <button type="button" onClick={() => navigate('/papelera')} className="mt-1 font-semibold underline underline-offset-2">
                    Ir a la Papelera
                  </button>
                )}
              </Aviso>
            )}

            <Campo etiqueta={e('campo.ruc')} htmlFor="en-ruc" requerido error={errores.ruc} ayuda="11 dígitos. Se valida el dígito verificador.">
              <div className="flex gap-2">
                <input id="en-ruc" value={datos.ruc} onChange={(ev) => poner('ruc', ev.target.value.replace(/\D/g, '').slice(0, 11))}
                  inputMode="numeric" className={claseControl(errores.ruc)} />
                <Boton variante="secundario" icono={Search} cargando={consultando} disabled={datos.ruc.length !== 11} onClick={consultarRuc}
                  title="Consultar en SUNAT">
                  Consultar
                </Boton>
              </div>
            </Campo>
            <Campo etiqueta={e('campo.tipo_entidad')} htmlFor="en-tipo" requerido error={errores.tipo_entidad_id}>
              <SelectBuscable
                id="en-tipo"
                opciones={opcionesDe(catalogos.tipos_entidad, datos.tipo_entidad_id, nombres.tipo)}
                valor={datos.tipo_entidad_id}
                onChange={(v) => poner('tipo_entidad_id', v)}
                error={!!errores.tipo_entidad_id}
              />
            </Campo>
            <Campo etiqueta={e('campo.razon_social')} htmlFor="en-rs" requerido error={errores.razon_social} className="sm:col-span-2">
              <input id="en-rs" value={datos.razon_social} onChange={alEscribir('razon_social')} maxLength={200} className={claseControl(errores.razon_social)} />
            </Campo>
            <Campo etiqueta={e('campo.nombre_comercial')} htmlFor="en-nc" error={errores.nombre_comercial}>
              <input id="en-nc" value={datos.nombre_comercial || ''} onChange={alEscribir('nombre_comercial')} maxLength={200} className={claseControl(errores.nombre_comercial)} />
            </Campo>
            <Campo etiqueta={e('campo.sector')} htmlFor="en-sector" error={errores.sector_id}>
              <SelectBuscable
                id="en-sector"
                opciones={opcionesDe(catalogos.sectores, datos.sector_id, nombres.sector)}
                valor={datos.sector_id}
                onChange={(v) => poner('sector_id', v)}
                permitirVacio
                error={!!errores.sector_id}
              />
            </Campo>
            <Campo etiqueta={e('campo.ubicacion')} htmlFor="en-dist" error={errores.distrito_id} ayuda="Busque el distrito; se muestra su provincia y departamento.">
              <SelectBuscable
                id="en-dist"
                opciones={distritos}
                valor={datos.distrito_id}
                onChange={(v) => poner('distrito_id', v)}
                placeholder={distritos.length ? 'Seleccione el distrito' : 'Cargando distritos...'}
                permitirVacio
                error={!!errores.distrito_id}
              />
            </Campo>
            <Campo etiqueta={e('campo.direccion')} htmlFor="en-dir" error={errores.direccion}>
              <input id="en-dir" value={datos.direccion || ''} onChange={alEscribir('direccion')} maxLength={255} className={claseControl(errores.direccion)} />
            </Campo>
            <Campo etiqueta="Teléfono" htmlFor="en-tel" error={errores.telefono}>
              <input id="en-tel" value={datos.telefono || ''} onChange={alEscribir('telefono')} maxLength={20} inputMode="tel" className={claseControl(errores.telefono)} />
            </Campo>
            <Campo etiqueta="Correo" htmlFor="en-mail" error={errores.email}>
              <input id="en-mail" type="email" value={datos.email || ''} onChange={alEscribir('email')} maxLength={150} className={claseControl(errores.email)} />
            </Campo>
            <Campo etiqueta={e('campo.pagina_web')} htmlFor="en-web" error={errores.pagina_web} className="sm:col-span-2">
              <input id="en-web" value={datos.pagina_web || ''} onChange={alEscribir('pagina_web')} maxLength={200} placeholder="www.ejemplo.com.pe" className={claseControl(errores.pagina_web)} />
            </Campo>
            <Campo etiqueta="Observaciones" htmlFor="en-obs" error={errores.observaciones} className="sm:col-span-2">
              <textarea id="en-obs" value={datos.observaciones || ''} onChange={alEscribir('observaciones')} maxLength={2000} rows={2}
                className={`${claseControl(errores.observaciones)} h-auto py-2`} />
            </Campo>
            <div className="sm:col-span-2">
              <Casilla id="en-activo" etiqueta="Activa" descripcion="Las entidades inactivas no aparecen al registrar proyectos nuevos."
                checked={datos.activo} onChange={(v) => poner('activo', v)} />
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-200">{e('termino.contacto', 'plural')}</h3>
            <ContactosEditor contactos={contactos} onChange={setContactos} errores={errores} />
          </div>
        </form>
      )}
    </Modal>
  )
}
