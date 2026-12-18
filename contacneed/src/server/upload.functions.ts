import { createServerFn } from '@tanstack/react-start'
import { requireActiveUser } from '../lib/auth'
import { guardarBufferPrivado } from './private-media.server'

function safeDocumentName(fileName: string, mimeType?: string | null) {
  const base = (fileName || 'documento').trim() || 'documento'
  if (/\.[a-z0-9]{2,5}$/i.test(base)) return base
  if ((mimeType || '').includes('pdf')) return `${base}.pdf`
  if ((mimeType || '').includes('word')) return `${base}.docx`
  return `${base}.bin`
}

/**
 * Documentos del chat: bucket privado, nunca el preset público de Cloudinary.
 * Límite ~4 MB por el body de la función serverless.
 */
export const uploadChatDocumentFn = createServerFn({ method: 'POST' })
  .inputValidator(
    (d: {
      fileName: string
      mimeType?: string | null
      base64: string
      sizeBytes?: number
      peerId?: string | null
    }) => d,
  )
  .handler(async ({ data }) => {
    const { user } = await requireActiveUser()

    const base64 = data.base64?.trim()
    if (!base64) throw new Error('Archivo vacío')

    const buffer = Buffer.from(base64, 'base64')
    if (!buffer.length) throw new Error('No se pudo leer el archivo')

    const fileName = safeDocumentName(data.fileName, data.mimeType)
    const mime =
      data.mimeType?.trim() ||
      (/\.pdf$/i.test(fileName) ? 'application/pdf' : 'application/octet-stream')

    const saved = await guardarBufferPrivado({
      ownerId: user.id,
      scope: 'chat',
      peerId: data.peerId,
      fileName,
      mimeType: mime,
      buffer,
    })

    return {
      url: saved.ref,
      mimeType: mime,
      fileName,
      sizeBytes: buffer.length,
    }
  })
