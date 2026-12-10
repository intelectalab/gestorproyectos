import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import toast from 'react-hot-toast'
import { Award, Camera, ExternalLink, FileDown, KeyRound, Save, ShieldCheck, Smartphone, Trash2, UserRound } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import Avatar from '@/components/common/Avatar'
import Campo, { claseControl } from '@/components/common/Campo'
import { Aviso, Cargando, ErrorCarga, Tarjeta } from '@/components/common/Estados'
import Insignia from '@/components/common/Insignia'
import PageHeader from '@/components/common/PageHeader'
import { CamposPerfil, nombresPerfil, perfilesDesdeApi, perfilesParaApi } from '@/components/usuarios/CamposPerfil'
import SeccionDosFactor from '@/components/seguridad/DosFactor'
import SeccionCv from '@/components/usuarios/SeccionCv'
import { useAuth } from '@/context/AuthContext'
import { useSistema } from '@/context/SistemaContext'
import { erroresDeCampos, mensajeError, notificarError } from '@/utils/errores'
import { descargarArchivo, leerErrorBlob } from '@/utils/archivos'
import { formatearFecha, formatearFechaHora } from '@/utils/fechas'

/** Constancias emitidas a la persona como integrante de un proyecto (F17). Se oculta si no tiene. */
function MisConstancias() {
  const { e } = useSistema()
  const [lista, setLista] = useState([])
  const [descargando, setDescargando] = useState(null)

  useEffect(() => {
    api.get('perfil/constancias').then(({ data }) => setLista(data)).catch(() => setLista([]))
  }, [])

  const pdf = async (c) => {
    setDescargando(c.id)
    try {
      await descargarArchivo(`constancias/${c.id}/pdf`, `Constancia ${c.codigo}.pdf`)
    } catch (error) {
      notificarError(await leerErrorBlob(error), 'No se pudo descargar la constancia.')
    } finally {
      setDescargando(null)
    }
  }

  if (lista.length === 0) return null
  return (
    <Tarjeta className="p-4">
      <h2 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
        <Award className="size-4 text-acento" /> Mis {e('termino.constancia', 'plural').toLowerCase()}
      </h2>
      <ul className="space-y-2.5">
        {lista.map((c) => (
          <li key={c.id} className="text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">{c.codigo}</span>
              <Insignia tono={c.estado === 'vigente' ? 'exito' : 'peligro'}>{c.estado === 'vigente' ? 'Vigente' : 'Anulada'}</Insignia>
            </div>
            <p className="text-slate-600 dark:text-slate-300">{c.proyecto_codigo} · {c.cargo}</p>
            <p className="text-slate-400">Emitida el {formatearFecha(c.emitida_at)}</p>
            <div className="mt-1 flex gap-2">
              <Boton tamano="sm" variante="secundario" icono={FileDown} cargando={descargando === c.id} onClick={() => pdf(c)}>PDF</Boton>
              <a href={c.url_verificacion} target="_blank" rel="noopener noreferrer"
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
                <ExternalLink className="size-3.5" /> Verificar
              </a>
            </div>
          </li>
        ))}
      </ul>
    </Tarjeta>
  )
}

/**
 * Mi perfil: cada persona revisa sus datos, actualiza su contacto, los datos
 * de su rol (jefe o consultor), su currículum y sus constancias.
 */
/** Foto de perfil: JPG, PNG o WEBP de hasta 1 MB. Se ve en la barra superior, el equipo y los hilos. */
function SeccionFoto({ fotoId, usuarioId, nombre, onCambio }) {
  const { sesion, actualizarSesion } = useAuth()
  const [procesando, setProcesando] = useState(false)

  const aplicar = (nuevo) => {
    onCambio(nuevo)
    if (sesion && !sesion.soporte) actualizarSesion({ ...sesion, usuario: { ...sesion.usuario, foto_id: nuevo } })
  }

  const subir = async (archivo) => {
    if (!archivo) return
    const datos = new FormData()
    datos.append('foto', archivo)
    setProcesando(true)
    try {
      const { data } = await api.post('perfil/foto', datos)
      toast.success(data.message)
      aplicar(data.foto_id)
    } catch (error) {
      notificarError(error, 'No se pudo guardar la foto.')
    } finally {
      setProcesando(false)
    }
  }

  const quitar = async () => {
    setProcesando(true)
    try {
      const { data } = await api.delete('perfil/foto')
      toast.success(data.message)
      aplicar(null)
    } catch (error) {
      notificarError(error)
    } finally {
      setProcesando(false)
    }
  }

  return (
    <Tarjeta className="p-4">
      <h2 className="mb-3 text-xs font-semibold text-slate-700 dark:text-slate-200">Foto de perfil</h2>
      <div className="flex items-center gap-3">
        <Avatar usuarioId={usuarioId} fotoId={fotoId} nombre={nombre} tamano="lg" />
        <div className="space-y-1.5">
          <label className={`inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-primario hover:underline ${procesando ? 'pointer-events-none opacity-50' : ''}`}>
            <Camera className="size-3.5" /> {fotoId ? 'Cambiar foto' : 'Subir foto'}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(ev) => { subir(ev.target.files?.[0]); ev.target.value = '' }} />
          </label>
          {fotoId && (
            <button type="button" onClick={quitar} disabled={procesando} className="flex items-center gap-1.5 text-xs text-red-600 hover:underline disabled:opacity-50">
              <Trash2 className="size-3.5" /> Quitar foto
            </button>
          )}
          <p className="text-xs text-slate-400">JPG, PNG o WEBP, hasta 1 MB. No se muestra en el portal público.</p>
        </div>
      </div>
    </Tarjeta>
  )
}

export default function MiPerfilPage() {
  const navigate = useNavigate()
  const { e } = useSistema()
  const { sesion, refrescar } = useAuth()
  const [perfil, setPerfil] = useState(null)
  const [opciones, setOpciones] = useState(null)
  const [datos, setDatos] = useState(null)
  const [errores, setErrores] = useState({})
  const [guardando, setGuardando] = useState(false)
  const [errorCarga, setErrorCarga] = useState(null)

  const aplicar = useCallback((p) => {
    setPerfil(p)
    setDatos({ email: p.email, celular: p.celular || '', telefono: p.telefono || '', password_actual: '', ...perfilesDesdeApi(p) })
  }, [])

  const cargar = useCallback(() => {
    setErrorCarga(null)
    Promise.all([api.get('perfil'), api.get('perfil/opciones')])
      .then(([p, o]) => {
        aplicar(p.data)
        setOpciones(o.data)
      })
      .catch((err) => setErrorCarga(mensajeError(err, 'No se pudo cargar su perfil.')))
  }, [aplicar])

  useEffect(() => {
    cargar()
  }, [cargar])

  const poner = (campo, valor) => {
    setDatos((d) => ({ ...d, [campo]: valor }))
    setErrores((x) => ({ ...x, [campo]: undefined }))
  }

  const guardar = async (ev) => {
    ev.preventDefault()
    setGuardando(true)
    try {
      const cuerpo = { email: datos.email, celular: datos.celular || null, telefono: datos.telefono || null, ...perfilesParaApi(datos) }
      if (cambiaCorreo) cuerpo.password_actual = datos.password_actual
      if (!perfil.es_jefe) delete cuerpo.perfil_jefe
      if (!perfil.es_consultor) delete cuerpo.perfil_consultor
      const { data } = await api.put('perfil', cuerpo)
      toast.success(data.message)
      aplicar(data.perfil)
      setErrores({})
      refrescar().catch(() => {})
    } catch (error) {
      setErrores(erroresDeCampos(error))
      notificarError(error, 'No se pudieron guardar sus datos.')
    } finally {
      setGuardando(false)
    }
  }

  if (errorCarga) return <ErrorCarga mensaje={errorCarga} onReintentar={cargar} />
  if (!perfil || !datos) return <Cargando />
  const cambiaCorreo = datos.email.trim().toLowerCase() !== (perfil.email || '').toLowerCase()

  const dato = (titulo, valor) => (
    <div>
      <dt className="text-xs text-slate-500">{titulo}</dt>
      <dd className="text-xs font-medium text-slate-800 dark:text-slate-100">{valor || '—'}</dd>
    </div>
  )

  return (
    <>
      <PageHeader icono={UserRound} titulo={e('menu.perfil')} descripcion="Revise sus datos y mantenga actualizado su contacto y su currículum." />

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <Tarjeta className="p-4 sm:p-5">
          <form onSubmit={guardar} noValidate className="grid gap-3 sm:grid-cols-2">
            <dl className="grid gap-3 rounded-lg bg-slate-50 p-3 sm:col-span-2 sm:grid-cols-3 dark:bg-slate-800/50">
              {dato('Nombres y apellidos', perfil.nombre_completo)}
              {dato(perfil.tipo_documento, perfil.numero_documento)}
              {dato(e('campo.username'), perfil.username)}
            </dl>
            <p className="text-xs text-slate-400 sm:col-span-2">Si su nombre o documento tienen un error, pida al administrador que los corrija.</p>

            <Campo etiqueta={e('campo.email')} htmlFor="mp-email" requerido error={errores.email} className="sm:col-span-2">
              <input id="mp-email" type="email" value={datos.email} onChange={(ev) => poner('email', ev.target.value)} maxLength={150}
                disabled={!!sesion?.soporte} className={claseControl(errores.email)} />
            </Campo>
            {cambiaCorreo && (
              <Campo etiqueta="Contraseña actual" htmlFor="mp-pass" requerido error={errores.password_actual} className="sm:col-span-2"
                ayuda="Por seguridad, cambiar el correo exige su contraseña. Se avisará al correo anterior.">
                <input id="mp-pass" type="password" autoComplete="current-password" value={datos.password_actual}
                  onChange={(ev) => poner('password_actual', ev.target.value)} className={claseControl(errores.password_actual)} />
              </Campo>
            )}
            <Campo etiqueta={e('campo.celular')} htmlFor="mp-cel" error={errores.celular}>
              <input id="mp-cel" value={datos.celular} onChange={(ev) => poner('celular', ev.target.value)} maxLength={20} inputMode="tel"
                className={claseControl(errores.celular)} />
            </Campo>
            <Campo etiqueta={e('campo.telefono')} htmlFor="mp-tel" error={errores.telefono}>
              <input id="mp-tel" value={datos.telefono} onChange={(ev) => poner('telefono', ev.target.value)} maxLength={20} inputMode="tel"
                className={claseControl(errores.telefono)} />
            </Campo>

            <CamposPerfil
              mostrarJefe={perfil.es_jefe}
              mostrarConsultor={perfil.es_consultor}
              valores={datos}
              onChange={setDatos}
              opciones={opciones}
              errores={errores}
              nombres={nombresPerfil(perfil)}
            />

            <div className="flex justify-end sm:col-span-2">
              <Boton type="submit" icono={Save} cargando={guardando}>Guardar mis datos</Boton>
            </div>
          </form>
        </Tarjeta>

        <div className="space-y-4">
          <SeccionFoto fotoId={perfil.foto_id} usuarioId={perfil.id} nombre={perfil.nombre_completo}
            onCambio={(fotoId) => setPerfil((p) => ({ ...p, foto_id: fotoId }))} />
          {(perfil.es_jefe || perfil.es_consultor) && (
            <SeccionCv url="perfil/cv" cv={perfil.cv} onCambio={(cv) => setPerfil((p) => ({ ...p, cv }))} />
          )}

          <MisConstancias />

          <Tarjeta className="p-4">
            <h2 className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-200">Mis perfiles</h2>
            <div className="flex flex-wrap gap-1">
              {perfil.roles.map((r) => <Insignia key={r.id} tono="primario">{r.nombre}</Insignia>)}
            </div>
          </Tarjeta>

          <Tarjeta className="p-4">
            <h2 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <ShieldCheck className="size-4 text-acento" /> Seguridad
            </h2>
            <dl className="space-y-2">
              {dato('Ingreso actual', formatearFechaHora(perfil.ultimo_acceso_at))}
              {dato('Último cambio de contraseña', perfil.password_cambiado_at ? formatearFechaHora(perfil.password_cambiado_at) : 'Nunca')}
            </dl>
            {!sesion?.soporte && (
              <Boton variante="secundario" icono={KeyRound} className="mt-3 w-full" onClick={() => navigate('/cambiar-password')}>
                Cambiar contraseña
              </Boton>
            )}
          </Tarjeta>

          {!sesion?.soporte && (
            <Tarjeta className="p-4">
              <h2 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <Smartphone className="size-4 text-acento" /> Verificación en dos pasos
              </h2>
              <SeccionDosFactor />
            </Tarjeta>
          )}

          {!perfil.es_jefe && !perfil.es_consultor && (
            <Aviso>Su perfil no requiere currículum ni datos de jefe o consultor.</Aviso>
          )}
        </div>
      </div>
    </>
  )
}
