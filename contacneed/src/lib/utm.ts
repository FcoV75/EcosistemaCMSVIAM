/** UTM de aterrizaje: persisten en session/localStorage y viajan al checkout. */

export const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'] as const
export type UtmKey = (typeof UTM_KEYS)[number]
export type UtmBag = Partial<Record<UtmKey, string>>

const STORE = 'ecosistema_utm'

function sanitizar(value: unknown) {
  return String(value || '')
    .trim()
    .replace(/[^\w.\-+ :/@]/g, '')
    .slice(0, 80)
}

function leerAlmacen(): UtmBag {
  if (typeof window === 'undefined') return {}
  let raw = ''
  try {
    raw = sessionStorage.getItem(STORE) || ''
  } catch {
    raw = ''
  }
  if (!raw) {
    try {
      raw = localStorage.getItem(STORE) || ''
    } catch {
      raw = ''
    }
  }
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw) as UtmBag
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function guardarAlmacen(data: UtmBag) {
  if (typeof window === 'undefined') return
  const raw = JSON.stringify(data)
  try {
    sessionStorage.setItem(STORE, raw)
  } catch {
    /* ignore */
  }
  try {
    localStorage.setItem(STORE, raw)
  } catch {
    /* ignore */
  }
}

export function capturarUtmDesdeUrl(search = typeof window !== 'undefined' ? window.location.search : '') {
  const actual = leerAlmacen()
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  let cambio = false
  for (const key of UTM_KEYS) {
    const valor = sanitizar(params.get(key))
    if (valor) {
      actual[key] = valor
      cambio = true
    }
  }
  if (cambio) guardarAlmacen(actual)
  return actual
}

export function obtenerUtm(): UtmBag {
  const stored = leerAlmacen()
  const live = capturarUtmDesdeUrl()
  const out: UtmBag = {}
  for (const key of UTM_KEYS) {
    const valor = live[key] || stored[key]
    if (valor) out[key] = valor
  }
  return out
}

export function metadataUtm(extra: Record<string, string> = {}) {
  return { ...extra, ...obtenerUtm() }
}

export function extraerUtmDeFuente(source: Record<string, unknown> = {}) {
  const nested =
    source.utm && typeof source.utm === 'object' ? (source.utm as Record<string, unknown>) : {}
  const out: UtmBag = {}
  for (const key of UTM_KEYS) {
    const short = key.replace(/^utm_/, '')
    const valor = sanitizar(source[key] ?? nested[key] ?? nested[short] ?? '')
    if (valor) out[key] = valor
  }
  return out
}
