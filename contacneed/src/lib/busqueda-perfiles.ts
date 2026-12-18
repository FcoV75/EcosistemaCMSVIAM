const ritmo = new Map<string, number[]>()

export const BUSQUEDA_LIMITE = 24
export const ENCUENTRO_LIMITE = 8

export function reiniciarRitmoBusqueda() {
  ritmo.clear()
}

export function consumirRitmo(key: string, max: number, windowMs: number, now = Date.now()) {
  const prev = (ritmo.get(key) || []).filter((t) => now - t < windowMs)
  if (prev.length >= max) {
    ritmo.set(key, prev)
    return false
  }
  prev.push(now)
  ritmo.set(key, prev)
  return true
}

/** Texto seguro para filtros PostgREST ilike (sin comas, comodines ni operadores). */
export function terminoBusquedaSeguro(raw: string) {
  const clean = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[,%_()*\\.:'"]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (clean.length < 2) return null
  return clean.slice(0, 60)
}

export function clausulaIlikePerfiles(term: string) {
  const like = term.replace(/ /g, '%')
  const cols = ['nombre', 'habilidad_empirica', 'descripcion_profesion', 'municipio', 'tipo_miembro']
  return cols.map((col) => `${col}.ilike.%${like}%`).join(',')
}

export function tokensEncuentro(necesidad: string) {
  const term = terminoBusquedaSeguro(necesidad)
  if (!term) return []
  return term
    .split(' ')
    .filter((word) => word.length > 3)
    .slice(0, 4)
}

export function clausulaEncuentro(tokens: string[]) {
  const cols = ['habilidad_empirica', 'descripcion_profesion', 'nombre']
  return tokens.flatMap((token) => cols.map((col) => `${col}.ilike.%${token}%`)).join(',')
}
