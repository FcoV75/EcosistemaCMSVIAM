import { createServerFn } from '@tanstack/react-start'
import { requireAdminUser } from '../lib/auth'

const MENSAJES: Record<string, string> = {
  unauthorized: 'El secreto de cortesías no coincide. Revisa VIDA_CORTESIAS_SECRET en Netlify y en Supabase.',
  invalid_email: 'Escribe un correo válido.',
  invalid_months: 'Elige entre 1 y 120 meses, o para siempre.',
  unavailable: 'Vida Diaria no pudo guardar la cortesía. Inténtalo de nuevo.',
}

function endpoint() {
  return (
    process.env.VIDA_CORTESIAS_URL ?? 'https://adbqdyejxetspfltrioz.supabase.co/functions/v1/cortesias'
  ).trim()
}

async function call(body: Record<string, unknown>) {
  const admin = await requireAdminUser()
  if (!admin) throw new Error('Acceso denegado: se requiere administrador')
  const secret = (process.env.VIDA_CORTESIAS_SECRET ?? '').trim()
  if (!secret) {
    return { ok: false as const, error: 'Falta VIDA_CORTESIAS_SECRET en Netlify.' }
  }
  let res: Response
  try {
    res = await fetch(endpoint(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-cortesias-secret': secret },
      body: JSON.stringify(body),
    })
  } catch {
    return { ok: false as const, error: 'No se pudo contactar a Vida Diaria.' }
  }
  const json = (await res.json().catch(() => ({}))) as { error?: string; cortesias?: unknown; until?: string | null }
  if (!res.ok) return { ok: false as const, error: MENSAJES[json.error ?? ''] ?? 'No se pudo completar.' }
  return { ok: true as const, ...json }
}

export const listCortesiasVidaFn = createServerFn({ method: 'GET' }).handler(() => call({ action: 'list' }))

type GrantInput = { email: string; months?: number; forever?: boolean; note?: string }

export const otorgarCortesiaVidaFn = createServerFn({ method: 'POST' })
  .inputValidator((d: GrantInput) => d)
  .handler(({ data }) => call({ action: 'grant', email: data.email, months: data.months, forever: data.forever, note: data.note }))

export const quitarCortesiaVidaFn = createServerFn({ method: 'POST' })
  .inputValidator((d: { email: string }) => d)
  .handler(({ data }) => call({ action: 'revoke', email: data.email }))
