import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { CheckCircle2, Download, FileSpreadsheet, Upload, XCircle } from 'lucide-react'
import api from '@/api/axios'
import Boton from '@/components/common/Boton'
import { Aviso } from '@/components/common/Estados'
import Insignia from '@/components/common/Insignia'
import Modal from '@/components/common/Modal'
import { descargarArchivo, leerErrorBlob } from '@/utils/archivos'
import { mensajeError, notificarError } from '@/utils/errores'

/** Lista de credenciales como archivo CSV (se abre en Excel). */
function descargarCredenciales(creados) {
  const celda = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const filas = [['Nombre', 'Usuario', 'Correo', 'Contraseña temporal', 'Enviada por correo'],
    ...creados.map((c) => [c.nombre, c.usuario, c.email, c.password_temporal, c.por_correo ? 'Sí' : 'No'])]
  // BOM para que Excel lea las tildes.
  const blob = new Blob([`﻿${filas.map((f) => f.map(celda).join(';')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' })
  const enlace = document.createElement('a')
  enlace.href = URL.createObjectURL(blob)
  enlace.download = 'Usuarios importados - credenciales.csv'
  document.body.appendChild(enlace)
  enlace.click()
  enlace.remove()
  setTimeout(() => URL.revokeObjectURL(enlace.href), 1000)
}

/**
 * Importar usuarios desde la plantilla de Excel:
 * 1) descargar la plantilla, 2) subir y revisar fila por fila, 3) importar las validas
 * y ver (una sola vez) las contrasenas temporales.
 */
export default function ModalImportarUsuarios({ abierto, onCerrar, onImportado }) {
  const [archivo, setArchivo] = useState(null)
  const [revision, setRevision] = useState(null)
  const [creados, setCreados] = useState(null)
  const [procesando, setProcesando] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!abierto) return
    setArchivo(null)
    setRevision(null)
    setCreados(null)
    setError(null)
  }, [abierto])

  const plantilla = async () => {
    setProcesando('plantilla')
    try {
      await descargarArchivo('usuarios/importar/plantilla', 'Plantilla de usuarios.xlsx')
    } catch (e) {
      notificarError(await leerErrorBlob(e), 'No se pudo descargar la plantilla.')
    } finally {
      setProcesando(null)
    }
  }

  const enviar = async (ruta, accion) => {
    const datos = new FormData()
    datos.append('archivo', archivo)
    setProcesando(accion)
    setError(null)
    try {
      const { data } = await api.post(ruta, datos)
      return data
    } catch (e) {
      setError(mensajeError(e))
      return null
    } finally {
      setProcesando(null)
    }
  }

  const revisar = async () => {
    const data = await enviar('usuarios/importar/revisar', 'revisar')
    if (data) setRevision(data)
  }

  const importar = async () => {
    const data = await enviar('usuarios/importar', 'importar')
    if (data) {
      toast.success(data.message)
      setCreados(data.creados)
      onImportado?.()
    }
  }

  const cerrar = () => {
    if (procesando) return
    onCerrar()
  }

  return (
    <Modal abierto={abierto} onCerrar={cerrar} bloquearCierre={!!procesando} tamano="xl" icono={FileSpreadsheet} titulo="Importar usuarios desde Excel"
      descripcion="Se importan los perfiles administrador, jefe y consultor. Cada persona recibe una contraseña temporal y debe cambiarla al ingresar."
      pie={creados ? (
        <>
          <Boton variante="secundario" icono={Download} onClick={() => descargarCredenciales(creados)}>Descargar lista de credenciales</Boton>
          <Boton onClick={cerrar}>Cerrar</Boton>
        </>
      ) : (
        <>
          <Boton variante="secundario" onClick={cerrar} disabled={!!procesando}>Cancelar</Boton>
          {revision?.validas > 0
            ? <Boton icono={Upload} cargando={procesando === 'importar'} onClick={importar}>Importar {revision.validas} usuario(s)</Boton>
            : <Boton icono={CheckCircle2} cargando={procesando === 'revisar'} disabled={!archivo} onClick={revisar}>Revisar archivo</Boton>}
        </>
      )}>
      {creados ? (
        <div className="space-y-3">
          <Aviso tono="aviso">Copie o descargue las contraseñas temporales ahora: no se volverán a mostrar.</Aviso>
          <div className="max-h-[50vh] overflow-auto rounded-lg border border-slate-200 dark:border-slate-700">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 text-slate-500 dark:bg-slate-800">
                <tr><th className="px-3 py-2">Nombre</th><th className="px-3 py-2">Usuario</th><th className="px-3 py-2">Contraseña temporal</th><th className="px-3 py-2">Correo</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {creados.map((c) => (
                  <tr key={c.usuario}>
                    <td className="px-3 py-2">{c.nombre}</td>
                    <td className="px-3 py-2 font-mono">{c.usuario}</td>
                    <td className="px-3 py-2 font-mono">{c.password_temporal}</td>
                    <td className="px-3 py-2">{c.por_correo ? <Insignia tono="exito">Enviada</Insignia> : <Insignia>No enviada</Insignia>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <ol className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
            <li>1. Descargue la plantilla y llene la hoja &quot;Usuarios&quot; (una persona por fila). Los perfiles y áreas válidos están en la hoja &quot;Listas&quot;.</li>
            <li>2. Suba el archivo y revise los errores de cada fila. Puede corregir el archivo y volver a subirlo.</li>
            <li>3. Importe: solo se crean las filas sin errores.</li>
          </ol>
          <div className="flex flex-wrap items-center gap-2">
            <Boton variante="secundario" tamano="sm" icono={Download} cargando={procesando === 'plantilla'} onClick={plantilla}>Descargar plantilla</Boton>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-3 py-1.5 text-xs text-slate-600 hover:border-primario hover:text-primario dark:border-slate-600 dark:text-slate-300">
              <Upload className="size-3.5" /> {archivo ? archivo.name : 'Elegir archivo Excel'}
              <input type="file" accept=".xlsx,.xls" className="sr-only"
                onChange={(ev) => { setArchivo(ev.target.files?.[0] || null); setRevision(null); setError(null); ev.target.value = '' }} />
            </label>
          </div>
          {error && <Aviso tono="peligro">{error}</Aviso>}
          {revision && (
            <div className="space-y-2">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                <strong>{revision.validas}</strong> fila(s) listas para importar · <strong>{revision.con_errores}</strong> con errores.
              </p>
              <div className="max-h-[45vh] overflow-auto rounded-lg border border-slate-200 dark:border-slate-700">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 text-slate-500 dark:bg-slate-800">
                    <tr><th className="px-3 py-2">Fila</th><th className="px-3 py-2">Persona</th><th className="px-3 py-2">Usuario</th><th className="px-3 py-2">Perfiles</th><th className="px-3 py-2">Resultado</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {revision.filas.map((f) => (
                      <tr key={f.fila} className={f.errores.length ? 'bg-red-50/50 dark:bg-red-950/20' : ''}>
                        <td className="px-3 py-2 text-slate-400">{f.fila}</td>
                        <td className="px-3 py-2">{f.datos ? `${f.datos.nombres} ${f.datos.apellidos}` : '—'}</td>
                        <td className="px-3 py-2 font-mono">{f.datos?.username || '—'}</td>
                        <td className="px-3 py-2">{f.datos?.perfiles?.join(', ') || '—'}</td>
                        <td className="px-3 py-2">
                          {f.errores.length === 0
                            ? <span className="inline-flex items-center gap-1 text-emerald-600"><CheckCircle2 className="size-3.5" /> Lista</span>
                            : <span className="inline-flex items-start gap-1 text-red-600"><XCircle className="mt-0.5 size-3.5 shrink-0" /> {f.errores.join('; ')}</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}
