export const PRIVATE_BUCKET = 'contacneed-privado'
export const PRIVATE_REF_PREFIX = 'cn-privado:'
export const SIGNED_URL_SECONDS = 600

export type AmbitoMedioPrivado = 'expediente' | 'chat'

export function nombreArchivoSeguro(fileName: string) {
  const base = String(fileName || 'archivo')
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 80)
  return base || 'archivo'
}

export function esUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}

export function rutaMedioPrivado(
  ownerId: string,
  scope: AmbitoMedioPrivado,
  fileName: string,
  peerId?: string | null,
) {
  const owner = String(ownerId || '').trim()
  if (!esUuid(owner)) throw new Error('Dueño del archivo inválido')
  const safe = nombreArchivoSeguro(fileName)
  const stamp = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
  if (scope === 'chat') {
    const peer = String(peerId || '').trim()
    if (!esUuid(peer)) throw new Error('El adjunto de chat necesita el otro participante')
    return `${owner}/chat/${peer}/${stamp}-${safe}`
  }
  return `${owner}/expediente/${stamp}-${safe}`
}

export function refPrivada(path: string) {
  return `${PRIVATE_REF_PREFIX}${path}`
}

export function esRefPrivada(value: string | null | undefined) {
  return String(value || '').startsWith(PRIVATE_REF_PREFIX)
}

export function parseRefPrivada(value: string | null | undefined) {
  const raw = String(value || '').trim()
  if (!raw.startsWith(PRIVATE_REF_PREFIX)) return null
  const path = raw.slice(PRIVATE_REF_PREFIX.length)
  if (!path || path.startsWith('/') || path.includes('..') || path.includes('\\')) return null
  return path
}

/** El dueño siempre puede firmar. En chat, también el participante nombrado en la ruta. */
export function puedeFirmarMedio(path: string, requesterId: string) {
  const requester = String(requesterId || '').trim()
  if (!esUuid(requester)) return false
  const parts = path.split('/').filter(Boolean)
  if (parts.length < 3) return false
  if (parts[0] === requester) return true
  return parts[1] === 'chat' && parts[2] === requester
}

export function refPrivadaAutorizada(
  ref: string,
  ownerId: string,
  scope: AmbitoMedioPrivado,
  peerId?: string | null,
) {
  const path = parseRefPrivada(ref)
  if (!path) return false
  const parts = path.split('/')
  if (parts[0] !== ownerId) return false
  if (scope === 'expediente') return parts[1] === 'expediente'
  if (parts[1] !== 'chat') return false
  if (peerId && parts[2] !== peerId) return false
  return true
}
