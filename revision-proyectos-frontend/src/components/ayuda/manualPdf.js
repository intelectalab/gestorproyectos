import { descargarArchivo, leerErrorBlob } from '@/utils/archivos'
import { notificarError } from '@/utils/errores'

/** Descarga el manual en PDF. Pesa varios MB: se descarga sin limite de tiempo. */
export async function descargarManualPdf() {
  try {
    await descargarArchivo('manual/descargar', 'Manual de uso.pdf', { timeout: 0 })
  } catch (error) {
    notificarError(await leerErrorBlob(error), 'No se pudo descargar el manual.')
  }
}
