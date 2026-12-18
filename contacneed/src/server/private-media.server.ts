import {
  PRIVATE_BUCKET,
  SIGNED_URL_SECONDS,
  parseRefPrivada,
  puedeFirmarMedio,
  refPrivada,
  rutaMedioPrivado,
  type AmbitoMedioPrivado,
} from '../lib/private-media'
import { createSupabaseAdminClient } from '../lib/supabase.server'

const MAX_BUFFER_BYTES = 4 * 1024 * 1024

async function asegurarBucket(admin: ReturnType<typeof createSupabaseAdminClient>) {
  const existing = await admin.storage.getBucket(PRIVATE_BUCKET)
  if (!existing.error && existing.data) {
    if (existing.data.public) {
      await admin.storage.updateBucket(PRIVATE_BUCKET, { public: false })
    }
    return
  }
  const created = await admin.storage.createBucket(PRIVATE_BUCKET, {
    public: false,
    fileSizeLimit: 20 * 1024 * 1024,
  })
  if (created.error && !/already exists|duplicate/i.test(created.error.message)) {
    throw new Error(`No se pudo preparar el almacenamiento privado: ${created.error.message}`)
  }
}

export async function guardarBufferPrivado(input: {
  ownerId: string
  scope: AmbitoMedioPrivado
  peerId?: string | null
  fileName: string
  mimeType?: string | null
  buffer: Buffer
}) {
  if (!input.buffer.length) throw new Error('Archivo vacío')
  if (input.buffer.length > MAX_BUFFER_BYTES) {
    throw new Error('El archivo supera 4 MB por esta vía. Usa la subida firmada.')
  }
  const path = rutaMedioPrivado(input.ownerId, input.scope, input.fileName, input.peerId)
  const admin = createSupabaseAdminClient()
  await asegurarBucket(admin)
  const { error } = await admin.storage.from(PRIVATE_BUCKET).upload(path, input.buffer, {
    contentType: input.mimeType?.trim() || 'application/octet-stream',
    upsert: false,
  })
  if (error) throw new Error(error.message)
  return { ref: refPrivada(path), path }
}

export async function prepararSubidaFirmada(input: {
  ownerId: string
  scope: AmbitoMedioPrivado
  peerId?: string | null
  fileName: string
}) {
  const path = rutaMedioPrivado(input.ownerId, input.scope, input.fileName, input.peerId)
  const admin = createSupabaseAdminClient()
  await asegurarBucket(admin)
  const signed = await admin.storage.from(PRIVATE_BUCKET).createSignedUploadUrl(path)
  if (signed.error || !signed.data?.token) {
    throw new Error(signed.error?.message || 'No se pudo firmar la subida privada')
  }
  return {
    path,
    token: signed.data.token,
    ref: refPrivada(path),
    bucket: PRIVATE_BUCKET,
  }
}

export async function firmarRefPrivada(ref: string, requesterId: string) {
  const path = parseRefPrivada(ref)
  if (!path || !puedeFirmarMedio(path, requesterId)) {
    throw new Error('No autorizado para abrir este archivo')
  }
  const admin = createSupabaseAdminClient()
  const signed = await admin.storage.from(PRIVATE_BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS)
  if (signed.error || !signed.data?.signedUrl) {
    throw new Error(signed.error?.message || 'No se pudo abrir el archivo privado')
  }
  return { url: signed.data.signedUrl, expiresIn: SIGNED_URL_SECONDS }
}
