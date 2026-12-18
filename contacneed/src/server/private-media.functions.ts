import { createServerFn } from '@tanstack/react-start'
import { requireActiveUser } from '../lib/auth'
import type { AmbitoMedioPrivado } from '../lib/private-media'

export const prepararSubidaPrivadaFn = createServerFn({ method: 'POST' })
  .inputValidator(
    (d: { fileName: string; mimeType?: string | null; scope: AmbitoMedioPrivado; peerId?: string | null }) => d,
  )
  .handler(async ({ data }) => {
    const { user } = await requireActiveUser()
    if (data.scope !== 'expediente' && data.scope !== 'chat') {
      throw new Error('Tipo de archivo no permitido')
    }
    const { prepararSubidaFirmada } = await import('./private-media.server')
    return prepararSubidaFirmada({
      ownerId: user.id,
      scope: data.scope,
      peerId: data.peerId,
      fileName: data.fileName,
    })
  })

export const subirMedioPrivadoFn = createServerFn({ method: 'POST' })
  .inputValidator(
    (d: {
      fileName: string
      mimeType?: string | null
      scope: AmbitoMedioPrivado
      peerId?: string | null
      base64: string
    }) => d,
  )
  .handler(async ({ data }) => {
    const { user } = await requireActiveUser()
    const { guardarBufferPrivado } = await import('./private-media.server')
    return guardarBufferPrivado({
      ownerId: user.id,
      scope: data.scope,
      peerId: data.peerId,
      fileName: data.fileName,
      mimeType: data.mimeType,
      buffer: Buffer.from(String(data.base64 || ''), 'base64'),
    })
  })

export const firmarMedioPrivadoFn = createServerFn({ method: 'POST' })
  .inputValidator((d: { ref: string }) => d)
  .handler(async ({ data }) => {
    const { user } = await requireActiveUser()
    const { firmarRefPrivada } = await import('./private-media.server')
    return firmarRefPrivada(data.ref, user.id)
  })
