/**
 * Enlaces de anuncios: solo https:// absoluto o ruta interna /...
 * Rechaza javascript:, data:, protocol-relative y http://.
 */
export function enlacePublicoSeguro(raw: string | null | undefined): string | null {
  const value = String(raw || '').trim()
  if (!value || value.length > 500) return null
  if (/[\s<>"'`]/.test(value)) return null

  if (value.startsWith('/')) {
    if (value.startsWith('//') || value.includes('\\') || value.includes('..')) return null
    return value
  }

  let url: URL
  try {
    url = new URL(value)
  } catch {
    return null
  }
  if (url.protocol !== 'https:') return null
  if (!url.hostname || url.username || url.password) return null
  return url.toString()
}
