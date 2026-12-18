/** Hábitos de «Hoy» en este navegador. La clave lleva el id de la cuenta. */

export type MarcasHabito = Record<string, boolean>

type AlmacenHabitos = {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
  removeItem: (key: string) => void
}

export function fechaHoyLocal(fecha: Date = new Date()) {
  return `${fecha.getFullYear()}-${fecha.getMonth() + 1}-${fecha.getDate()}`
}

/** Clave anterior, sin usuario. Solo se lee una vez para migrar y luego se borra. */
export function claveHabitosHoyLegacy(fecha = fechaHoyLocal()) {
  return `cn-vida-hoy-${fecha}`
}

export function claveHabitosHoy(userId: string, fecha = fechaHoyLocal()) {
  const id = String(userId || '').trim()
  if (!id) return ''
  return `cn-vida-hoy-${id}-${fecha}`
}

function marcasValidas(raw: string | null): MarcasHabito {
  if (!raw) return {}
  try {
    const data = JSON.parse(raw) as unknown
    if (!data || typeof data !== 'object' || Array.isArray(data)) return {}
    const out: MarcasHabito = {}
    for (const [key, value] of Object.entries(data)) {
      if (typeof value === 'boolean' && key.length > 0 && key.length <= 40) out[key] = value
    }
    return out
  } catch {
    return {}
  }
}

/**
 * Lee los hábitos del día de esta cuenta.
 * Si aún no tiene clave propia y existe la clave vieja (sin usuario),
 * la copia a esta cuenta y la borra para que otra cuenta del mismo navegador no la herede.
 */
export function leerHabitosHoy(
  almacen: AlmacenHabitos,
  userId: string,
  fecha = fechaHoyLocal(),
): MarcasHabito {
  const clave = claveHabitosHoy(userId, fecha)
  if (!clave) return {}
  const propioRaw = almacen.getItem(clave)
  if (propioRaw !== null) return marcasValidas(propioRaw)
  const legacyClave = claveHabitosHoyLegacy(fecha)
  const legacyRaw = almacen.getItem(legacyClave)
  if (legacyRaw === null) return {}
  const legacy = marcasValidas(legacyRaw)
  try {
    almacen.setItem(clave, JSON.stringify(legacy))
  } catch {
    return legacy
  }
  try {
    almacen.removeItem(legacyClave)
  } catch {
    /* esta cuenta ya tiene su copia */
  }
  return legacy
}

export function guardarHabitosHoy(
  almacen: AlmacenHabitos,
  userId: string,
  marcas: MarcasHabito,
  fecha = fechaHoyLocal(),
) {
  const clave = claveHabitosHoy(userId, fecha)
  if (!clave) return
  almacen.setItem(clave, JSON.stringify(marcas))
}
