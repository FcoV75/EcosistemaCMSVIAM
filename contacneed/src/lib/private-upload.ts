import { getSupabaseBrowserClient } from './supabase.browser'
import { PRIVATE_BUCKET, esRefPrivada } from './private-media'
import { prepararSubidaPrivadaFn, subirMedioPrivadoFn } from '../server/private-media.functions'

const MAX_BASE64_BYTES = 3_500_000

function fileToBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const raw = String(reader.result || '')
      const comma = raw.indexOf(',')
      resolve(comma >= 0 ? raw.slice(comma + 1) : raw)
    }
    reader.onerror = () => reject(new Error('No se pudo leer el archivo'))
    reader.readAsDataURL(file)
  })
}

/** Sube audios clínicos y adjuntos de chat a un bucket privado. Nunca usa el preset público. */
export async function uploadArchivoPrivado(
  file: File,
  scope: 'expediente' | 'chat',
  peerId?: string,
) {
  try {
    const prep = await prepararSubidaPrivadaFn({
      data: { fileName: file.name || 'archivo', mimeType: file.type || null, scope, peerId: peerId || null },
    })
    const supabase = getSupabaseBrowserClient()
    const uploaded = await supabase.storage.from(PRIVATE_BUCKET).uploadToSignedUrl(prep.path, prep.token, file, {
      contentType: file.type || 'application/octet-stream',
    })
    if (uploaded.error) throw new Error(uploaded.error.message)
    if (!esRefPrivada(prep.ref)) throw new Error('La referencia privada no es válida')
    return prep.ref
  } catch (signedError) {
    if (file.size > MAX_BASE64_BYTES) {
      throw signedError instanceof Error
        ? signedError
        : new Error('No se pudo subir el archivo al almacenamiento privado')
    }
    const base64 = await fileToBase64(file)
    const saved = await subirMedioPrivadoFn({
      data: {
        fileName: file.name || 'archivo',
        mimeType: file.type || null,
        scope,
        peerId: peerId || null,
        base64,
      },
    })
    return saved.ref
  }
}
