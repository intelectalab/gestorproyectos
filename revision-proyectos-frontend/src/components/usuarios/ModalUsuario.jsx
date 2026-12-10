import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import toast from 'react-hot-toast'
import { ArchiveRestore, Crown, Info, Save, Search, UserCog, UserPlus } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import Campo, { Casilla, claseControl } from '@/components/common/Campo'
import { Aviso, Cargando } from '@/components/common/Estados'
import Modal from '@/components/common/Modal'
import SelectBuscable from '@/components/common/SelectBuscable'
import { CamposPerfil, nombresPerfil, perfilesDesdeApi, perfilesParaApi, PERFIL_CONSULTOR_VACIO, PERFIL_JEFE_VACIO } from '@/components/usuarios/CamposPerfil'
import SeccionCv from '@/components/usuarios/SeccionCv'
import { useAuth } from '@/context/AuthContext'
import { useSistema } from '@/context/SistemaContext'
import { datosPapelera, erroresDeCampos, mensajeError, notificarError } from '@/utils/errores'
import { formatearFechaHora } from '@/utils/fechas'

const VACIO = {
  tipo_documento: 'DNI', numero_documento: '', nombres: '', apellidos: '', email: '', username: '',
  celular: '', telefono: '', estado: 'activo', es_superadmin: false, roles: [], password: '',
  perfil_jefe: PERFIL_JEFE_VACIO, perfil_consultor: PERFIL_CONSULTOR_VACIO,
  perfil_contraparte: { entidad_id: '', cargo: '' },
}

/**
 * Crear o editar un usuario con sus perfiles de rol. Al editar se carga el
 * detalle completo (incluye el CV). onGuardado recibe la respuesta del servidor.
 */
export default function ModalUsuario({ abierto, usuarioId, opciones, onCerrar, onGuardado }) {
  const navigate = useNavigate()
  const { e } = useSistema()
  const { usuario: actual, puede } = useAuth()
  const [datos, setDatos] = useState(VACIO)
  const [detalle, setDetalle] = useState(null)
  const [errores, setErrores] = useState({})
  const [papelera, setPapelera] = useState(null)
  const [cargando, setCargando] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [consultando, setConsultando] = useState(false)
  const [entidades, setEntidades] = useState(null)
  const editando = !!usuarioId

  useEffect(() => {
    if (!abierto) return
    setErrores({})
    setPapelera(null)
    setDetalle(null)
    if (!usuarioId) {
      setDatos(VACIO)
      return
    }
    setCargando(true)
    api.get(`usuarios/${usuarioId}`)
      .then(({ data }) => {
        setDetalle(data)
        setDatos({
          ...VACIO,
          ...Object.fromEntries(Object.keys(VACIO).filter((k) => k in data).map((k) => [k, data[k] ?? VACIO[k]])),
          roles: data.roles.map((r) => r.id),
          password: '',
          ...perfilesDesdeApi(data),
          perfil_contraparte: { entidad_id: data.perfil_contraparte?.entidad_id || '', cargo: data.perfil_contraparte?.cargo || '' },
        })
      })
      .catch((err) => {
        notificarError(err)
        onCerrar()
      })
      .finally(() => setCargando(false))
  }, [abierto, usuarioId, onCerrar])

  const poner = (campo, valor) => {
    setDatos((d) => ({ ...d, [campo]: valor }))
    setErrores((x) => ({ ...x, [campo]: undefined }))
  }
  const alEscribir = (campo) => (ev) => poner(campo, ev.target.value)

  // Los perfiles se muestran segun los roles marcados en el formulario.
  const slugsElegidos = (opciones?.roles || []).filter((r) => datos.roles.some((id) => String(id) === String(r.id))).map((r) => r.slug)
  const esJefe = slugsElegidos.includes('jefe')
  const esConsultor = slugsElegidos.includes('consultor')
  const esContraparte = slugsElegidos.includes('contraparte')

  // La lista de entidades solo se pide si se marca el perfil contraparte.
  useEffect(() => {
    if (!abierto || !esContraparte || entidades) return
    api.get('entidades', { params: { por_pagina: 100, activo: 1 } })
      .then(({ data }) => setEntidades(data.data.map((en) => ({ valor: en.id, etiqueta: en.razon_social }))))
      .catch((err) => notificarError(err))
  }, [abierto, esContraparte, entidades])

  const consultarDni = async () => {
    setConsultando(true)
    setPapelera(null)
    try {
      const { data } = await api.get('usuarios/consultar-dni', { params: { numero: datos.numero_documento, ignorar_id: usuarioId || undefined } })
      setDatos((d) => ({ ...d, nombres: data.datos.nombres || d.nombres, apellidos: data.datos.apellidos || d.apellidos }))
      toast.success(data.message)
    } catch (error) {
      if (datosPapelera(error)) setPapelera({ ...datosPapelera(error), mensaje: error.response.data.message })
      else if (error.response?.data?.errors?.numero_documento || error.response?.data?.errors?.numero) {
        setErrores((x) => ({ ...x, numero_documento: (error.response.data.errors.numero_documento || error.response.data.errors.numero)[0] }))
      } else if (!error.manejado) toast.error(mensajeError(error))
    } finally {
      setConsultando(false)
    }
  }

  const guardar = async (ev) => {
    ev.preventDefault()
    setGuardando(true)
    setPapelera(null)
    try {
      const cuerpo = { ...datos, ...perfilesParaApi(datos) }
      if (!esJefe) delete cuerpo.perfil_jefe
      if (!esConsultor) delete cuerpo.perfil_consultor
      if (esContraparte) cuerpo.perfil_contraparte = { entidad_id: datos.perfil_contraparte.entidad_id || null, cargo: datos.perfil_contraparte.cargo || null }
      else delete cuerpo.perfil_contraparte
      if (editando || !cuerpo.password) delete cuerpo.password
      const { data } = editando
        ? await api.put(`usuarios/${usuarioId}`, cuerpo)
        : await api.post('usuarios', cuerpo)
      toast.success(data.message)
      onGuardado(data)
    } catch (error) {
      setErrores(erroresDeCampos(error))
      const enPapelera = datosPapelera(error)
      if (enPapelera) setPapelera({ ...enPapelera, mensaje: error.response.data.message })
      else notificarError(error, 'No se pudo guardar el usuario.')
    } finally {
      setGuardando(false)
    }
  }

  const esPropio = editando && usuarioId === actual?.id

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      bloquearCierre={guardando}
      tamano="lg"
      icono={editando ? UserCog : UserPlus}
      titulo={editando ? `Editar ${e('termino.usuario').toLowerCase()}` : `Nuevo ${e('termino.usuario').toLowerCase()}`}
      descripcion="Los campos con * son obligatorios."
      pie={
        <>
          <Boton variante="secundario" onClick={onCerrar} disabled={guardando}>Cancelar</Boton>
          <Boton type="submit" form="form-usuario" cargando={guardando} icono={Save} disabled={cargando}>Guardar</Boton>
        </>
      }
    >
      {cargando ? <Cargando /> : (
        <form id="form-usuario" onSubmit={guardar} noValidate className="grid gap-3 sm:grid-cols-2">
          {papelera && (
            <Aviso tono="aviso" icono={ArchiveRestore} titulo="El registro está en la Papelera" className="sm:col-span-2">
              <p>{papelera.mensaje}</p>
              {puede('papelera', 'editar') && (
                <button type="button" onClick={() => navigate('/papelera')} className="mt-1 font-semibold underline underline-offset-2">
                  Ir a la Papelera
                </button>
              )}
            </Aviso>
          )}

          <Campo etiqueta={e('campo.tipo_documento')} htmlFor="u-tipo" requerido error={errores.tipo_documento}>
            <select id="u-tipo" value={datos.tipo_documento} onChange={alEscribir('tipo_documento')} className={claseControl(errores.tipo_documento)}>
              {(opciones?.tipos_documento || []).map((t) => <option key={t.valor} value={t.valor}>{t.nombre}</option>)}
            </select>
          </Campo>
          <Campo etiqueta={e('campo.numero_documento')} htmlFor="u-doc" requerido error={errores.numero_documento}
            ayuda={datos.tipo_documento === 'DNI' && !opciones?.consulta_dni_activa ? 'La consulta en RENIEC está desactivada: llene los nombres a mano.' : null}>
            <div className="flex gap-2">
              <input id="u-doc" value={datos.numero_documento} maxLength={20}
                onChange={(ev) => poner('numero_documento', datos.tipo_documento === 'DNI' ? ev.target.value.replace(/\D/g, '').slice(0, 8) : ev.target.value)}
                inputMode={datos.tipo_documento === 'DNI' ? 'numeric' : 'text'} className={claseControl(errores.numero_documento)} />
              {datos.tipo_documento === 'DNI' && (
                <Boton variante="secundario" icono={Search} cargando={consultando} disabled={datos.numero_documento.length !== 8}
                  onClick={consultarDni} title="Consultar en RENIEC">
                  Consultar
                </Boton>
              )}
            </div>
          </Campo>
          <Campo etiqueta={e('campo.nombres')} htmlFor="u-nom" requerido error={errores.nombres}>
            <input id="u-nom" value={datos.nombres} onChange={alEscribir('nombres')} maxLength={100} className={claseControl(errores.nombres)} />
          </Campo>
          <Campo etiqueta={e('campo.apellidos')} htmlFor="u-ape" requerido error={errores.apellidos}>
            <input id="u-ape" value={datos.apellidos} onChange={alEscribir('apellidos')} maxLength={150} className={claseControl(errores.apellidos)} />
          </Campo>
          <Campo etiqueta={e('campo.email')} htmlFor="u-email" requerido error={errores.email}>
            <input id="u-email" type="email" value={datos.email} onChange={alEscribir('email')} maxLength={150} className={claseControl(errores.email)} />
          </Campo>
          <Campo etiqueta={e('campo.username')} htmlFor="u-user" requerido error={errores.username} ayuda="Sin espacios. Se usa para iniciar sesión.">
            <input id="u-user" value={datos.username} onChange={alEscribir('username')} maxLength={50} autoComplete="off" className={claseControl(errores.username)} />
          </Campo>
          <Campo etiqueta={e('campo.celular')} htmlFor="u-cel" error={errores.celular}>
            <input id="u-cel" value={datos.celular || ''} onChange={alEscribir('celular')} maxLength={20} inputMode="tel" className={claseControl(errores.celular)} />
          </Campo>
          <Campo etiqueta={e('campo.telefono')} htmlFor="u-tel" error={errores.telefono}>
            <input id="u-tel" value={datos.telefono || ''} onChange={alEscribir('telefono')} maxLength={20} inputMode="tel" className={claseControl(errores.telefono)} />
          </Campo>

          <Campo
            etiqueta={`Perfiles (${e('termino.rol', 'plural').toLowerCase()})`}
            htmlFor="u-roles"
            requerido
            error={errores.roles || errores['roles.0']}
            ayuda="Puede asignar varios. Al ingresar, la persona elige con cuál trabajar."
            className="sm:col-span-2"
          >
            <SelectBuscable
              id="u-roles"
              multiple
              opciones={(opciones?.roles || []).map((r) => ({ valor: r.id, etiqueta: r.nombre }))}
              valor={datos.roles}
              onChange={(v) => poner('roles', v)}
              placeholder="Seleccione uno o más perfiles"
              error={!!errores.roles}
            />
          </Campo>

          <CamposPerfil
            mostrarJefe={esJefe}
            mostrarConsultor={esConsultor}
            valores={datos}
            onChange={(v) => setDatos(v)}
            opciones={opciones}
            errores={errores}
            nombres={nombresPerfil(detalle)}
          />

          {esContraparte && (
            <div className="grid gap-3 rounded-lg border border-slate-200 p-3 sm:col-span-2 sm:grid-cols-2 dark:border-slate-700">
              <p className="text-xs font-semibold text-slate-700 sm:col-span-2 dark:text-slate-200">Perfil de {e('rol.contraparte').toLowerCase()}</p>
              <Campo etiqueta={e('termino.entidad')} requerido error={errores['perfil_contraparte.entidad_id']}
                ayuda={`Solo verá los proyectos de esta ${e('termino.entidad').toLowerCase()}.`}>
                <SelectBuscable
                  opciones={entidades || []}
                  valor={datos.perfil_contraparte.entidad_id}
                  onChange={(v) => poner('perfil_contraparte', { ...datos.perfil_contraparte, entidad_id: v })}
                  placeholder={entidades ? `Seleccione la ${e('termino.entidad').toLowerCase()}` : 'Cargando...'}
                  error={!!errores['perfil_contraparte.entidad_id']}
                />
              </Campo>
              <Campo etiqueta={e('campo.cargo')} error={errores['perfil_contraparte.cargo']}>
                <input value={datos.perfil_contraparte.cargo} maxLength={120} className={claseControl(errores['perfil_contraparte.cargo'])}
                  onChange={(ev) => poner('perfil_contraparte', { ...datos.perfil_contraparte, cargo: ev.target.value })} />
              </Campo>
              {detalle?.perfil_contraparte?.contacto && (
                <p className="text-xs text-slate-500 sm:col-span-2">Acceso creado desde el contacto "{detalle.perfil_contraparte.contacto}".</p>
              )}
            </div>
          )}

          {editando && detalle && (
            <p className="text-xs text-slate-500 sm:col-span-2">
              Política de privacidad: {detalle.politica_aceptada_at
                ? `aceptada el ${formatearFechaHora(detalle.politica_aceptada_at)} (versión ${detalle.politica_version})`
                : 'aún no la acepta.'}
            </p>
          )}

          {(esJefe || esConsultor) && (
            <div className="sm:col-span-2">
              {editando ? (
                <SeccionCv url={`usuarios/${usuarioId}/cv`} cv={detalle?.cv} editable={puede('usuarios', 'editar')}
                  onCambio={(cv) => setDetalle((d) => ({ ...d, cv }))} />
              ) : (
                <Aviso icono={Info}>Podrá subir el currículum después de guardar, al editar el usuario. La persona también puede subirlo desde Mi perfil.</Aviso>
              )}
            </div>
          )}

          <Campo etiqueta="Estado" htmlFor="u-estado" requerido error={errores.estado}>
            <select id="u-estado" value={datos.estado} onChange={alEscribir('estado')} disabled={esPropio} className={claseControl(errores.estado)}>
              <option value="activo">Activo</option>
              <option value="inactivo">Inactivo (no puede ingresar)</option>
            </select>
          </Campo>

          {!editando && (
            <Campo etiqueta="Contraseña inicial" htmlFor="u-pass" error={errores.password}
              ayuda="Déjela vacía para generar una temporal. Se pedirá cambiarla al primer ingreso.">
              <input id="u-pass" type="password" value={datos.password} onChange={alEscribir('password')} autoComplete="new-password" className={claseControl(errores.password)} />
            </Campo>
          )}

          {actual?.es_superadmin && !esPropio && (
            <div className="sm:col-span-2 rounded-xl border border-amber-200/80 bg-amber-50/50 p-4 dark:border-amber-900/50 dark:bg-amber-950/20">
              <div className="flex items-start gap-3">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300">
                  <Crown className="size-5" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-amber-900 dark:text-amber-200">
                      Rol Maestro: Super Administrador
                    </h4>
                    <span className="rounded bg-amber-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-900 dark:text-amber-300">
                      Privilegio Máximo
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-amber-800/80 dark:text-amber-300/80">
                    Otorga control absoluto del sistema: borrado físico en papelera, servidores de correo, gestión de otros administradores y parámetros de infraestructura técnica.
                  </p>
                  <div className="mt-3 border-t border-amber-200/60 pt-3 dark:border-amber-900/40">
                    <Casilla
                      id="u-super"
                      etiqueta="Asignar rol de Super Administrador"
                      descripcion="Habilita al usuario con privilegios de infraestructura superiores a un Administrador estándar."
                      checked={datos.es_superadmin}
                      onChange={(v) => poner('es_superadmin', v)}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </form>
      )}
    </Modal>
  )
}
