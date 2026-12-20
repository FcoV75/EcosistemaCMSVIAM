import type { SupabaseClient } from '@supabase/supabase-js'
import { ensureLegacyCmsCode } from './cms-legacy-code'

export type ContacNeedProStatus = {
  active: boolean
  plan: 'monthly' | 'annual' | null
  expiresAt: string | null
  permanent: boolean
  cancelAtPeriodEnd: boolean
}

function planToProfile(plan: string | null | undefined): 'monthly' | 'annual' | null {
  if (plan === 'anual' || plan === 'annual') return 'annual'
  if (plan === 'mensual' || plan === 'monthly') return 'monthly'
  return null
}

export function entitlementVigente(row: {
  status: string
  expires_at: string | null
}) {
  if (!row || row.status !== 'active') return false
  if (!row.expires_at) return true
  return new Date(row.expires_at).getTime() > Date.now()
}

/**
 * Fuente de verdad: entitlement vigente (expires_at / permanente).
 * No usa el flag sticky perfiles.es_pro.
 */
export async function claimGuestEntitlementsByEmail(
  supabase: SupabaseClient,
  userId: string,
  email?: string | null,
) {
  let mail = String(email || '')
    .trim()
    .toLowerCase()
  if (!mail) {
    const { data: perfil } = await supabase
      .from('perfiles')
      .select('correo')
      .eq('id', userId)
      .maybeSingle()
    mail = String(perfil?.correo || '')
      .trim()
      .toLowerCase()
  }
  if (!mail) return { claimed: 0 }

  const { data, error } = await supabase
    .from('ecosistema_entitlements')
    .select('id, metadata')
    .is('user_id', null)
    .eq('status', 'active')
    .limit(400)
  if (error || !data?.length) return { claimed: 0 }

  const ids = data
    .filter((row) => String((row.metadata as { email?: string } | null)?.email || '').trim().toLowerCase() === mail)
    .map((row) => row.id)
    .filter(Boolean)
  if (!ids.length) return { claimed: 0 }

  const { error: upErr } = await supabase
    .from('ecosistema_entitlements')
    .update({ user_id: userId, updated_at: new Date().toISOString() })
    .in('id', ids)
    .is('user_id', null)
  if (upErr) {
    console.warn('claimGuestEntitlementsByEmail:', upErr.message)
    return { claimed: 0 }
  }
  return { claimed: ids.length }
}

export async function getContacNeedProStatus(
  supabase: SupabaseClient,
  userId: string,
): Promise<ContacNeedProStatus> {
  try {
    await claimGuestEntitlementsByEmail(supabase, userId)
    const { data, error } = await supabase
      .from('ecosistema_entitlements')
      .select('id, producto, plan, expires_at, status, metadata')
      .eq('user_id', userId)
      .in('producto', ['contacneed_pro', 'cms_plus'])
      .eq('status', 'active')
      .limit(8)

    if (error) {
      console.warn('ContacNeed PRO entitlement:', error.message)
      return {
        active: false,
        plan: null,
        expiresAt: null,
        permanent: false,
        cancelAtPeriodEnd: false,
      }
    }

    // Marca expirados (status active pero expires_at pasado) para no dejar PRO sticky
    const toExpire = (data || []).filter(
      (r) => r.status === 'active' && r.expires_at && new Date(r.expires_at).getTime() <= Date.now(),
    )
    if (toExpire.length) {
      const ids = toExpire.map((r) => r.id).filter(Boolean)
      if (ids.length) {
        await supabase
          .from('ecosistema_entitlements')
          .update({ status: 'expired', updated_at: new Date().toISOString() })
          .in('id', ids)
      }
    }

    const vigentes = (data || []).filter(entitlementVigente)
    if (!vigentes.length) {
      return {
        active: false,
        plan: null,
        expiresAt: null,
        permanent: false,
        cancelAtPeriodEnd: false,
      }
    }

    const pro =
      vigentes.find((r) => r.producto === 'contacneed_pro') ||
      vigentes.find((r) => r.producto === 'cms_plus') ||
      vigentes[0]

    const meta = (pro.metadata || {}) as Record<string, unknown>
    const permanent =
      meta.permanent === true || pro.plan === 'propietario' || !pro.expires_at
    const billingFromMeta =
      meta.billing === 'anual' ? 'anual' : meta.billing === 'mensual' ? 'mensual' : null

    return {
      active: true,
      plan: planToProfile(billingFromMeta || pro.plan),
      expiresAt: pro.expires_at,
      permanent,
      cancelAtPeriodEnd: meta.cancel_at_period_end === true,
    }
  } catch (err) {
    console.warn('ContacNeed PRO entitlement:', err)
    return {
      active: false,
      plan: null,
      expiresAt: null,
      permanent: false,
      cancelAtPeriodEnd: false,
    }
  }
}

/** Alinea perfiles.es_pro con la vigencia real del entitlement (anti-sticky). */
export async function syncPerfilEsPro(supabase: SupabaseClient, userId: string) {
  const pro = await getContacNeedProStatus(supabase, userId)
  await supabase
    .from('perfiles')
    .update({
      es_pro: pro.active,
      pro_plan_type: pro.active ? pro.plan : null,
    })
    .eq('id', userId)
  return pro
}

export async function upsertContacNeedPro(
  supabase: SupabaseClient,
  userId: string,
  planType: 'monthly' | 'annual',
  stripeSessionId?: string | null,
  options?: {
    email?: string | null
    notifySource?: string | null
    permanent?: boolean
    expiresAt?: string | null
    metadata?: Record<string, unknown>
  },
) {
  const plan = options?.permanent ? 'propietario' : planType === 'annual' ? 'anual' : 'mensual'
  const expiresAt = options?.permanent
    ? null
    : options?.expiresAt !== undefined
      ? options.expiresAt
      : new Date(Date.now() + (planType === 'annual' ? 365 : 30) * 86400000).toISOString()

  const { data: existente } = await supabase
    .from('ecosistema_entitlements')
    .select('id, legacy_code, metadata')
    .eq('user_id', userId)
    .eq('producto', 'contacneed_pro')
    .eq('status', 'active')
    .maybeSingle()

  const legacyCode =
    (existente?.legacy_code && String(existente.legacy_code).toUpperCase()) ||
    (await ensureLegacyCmsCode(supabase, {
      userId,
      email: options?.email || null,
    }))

  const prevMeta = (existente?.metadata || {}) as Record<string, unknown>
  const row = {
    user_id: userId,
    producto: 'contacneed_pro',
    plan,
    status: 'active',
    expires_at: expiresAt,
    stripe_session_id: stripeSessionId || null,
    legacy_code: legacyCode,
    metadata: {
      ...prevMeta,
      ...(options?.metadata || {}),
      source: options?.notifySource || 'contacneed',
      codigo_cms: legacyCode,
      email: options?.email || null,
      ...(options?.permanent ? { permanent: true } : {}),
      cancel_at_period_end: false,
    },
    updated_at: new Date().toISOString(),
  }

  if (existente?.id) {
    const { error } = await supabase
      .from('ecosistema_entitlements')
      .update(row)
      .eq('id', existente.id)
    if (error) throw error
  } else {
    const { error } = await supabase.from('ecosistema_entitlements').insert(row)
    if (error) throw error
  }

  await syncPerfilEsPro(supabase, userId)
  return { legacyCode, expiresAt, permanent: Boolean(options?.permanent) }
}

export async function revokeContacNeedPro(supabase: SupabaseClient, userId: string) {
  const { error } = await supabase
    .from('ecosistema_entitlements')
    .update({ status: 'cancelled', updated_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('producto', 'contacneed_pro')
    .eq('status', 'active')
  if (error) throw error
  await syncPerfilEsPro(supabase, userId)
}

/** Marca cancelación al fin de periodo: sigue activo hasta expires_at (pagado). */
export async function markEntitlementCancelAtPeriodEnd(
  supabase: SupabaseClient,
  {
    userId,
    productos,
    periodEndIso,
    stripeSubscriptionId,
  }: {
    userId: string
    productos: string[]
    periodEndIso: string
    stripeSubscriptionId?: string | null
  },
) {
  const { data: rows } = await supabase
    .from('ecosistema_entitlements')
    .select('id, metadata, expires_at')
    .eq('user_id', userId)
    .in('producto', productos)
    .eq('status', 'active')

  const now = new Date().toISOString()
  for (const row of rows || []) {
    const meta = (row.metadata || {}) as Record<string, unknown>
    if (meta.permanent === true) continue
    await supabase
      .from('ecosistema_entitlements')
      .update({
        expires_at: periodEndIso,
        metadata: {
          ...meta,
          cancel_at_period_end: true,
          cancelled_requested_at: now,
          ...(stripeSubscriptionId ? { stripe_subscription_id: stripeSubscriptionId } : {}),
        },
        updated_at: now,
      })
      .eq('id', row.id)
  }
  // Sigue vigente hasta period end → es_pro permanece true
  await syncPerfilEsPro(supabase, userId)
}

export async function countActiveContacNeedPro(supabase: SupabaseClient): Promise<number> {
  const { data, error } = await supabase
    .from('ecosistema_entitlements')
    .select('id, expires_at, status')
    .eq('producto', 'contacneed_pro')
    .eq('status', 'active')

  if (error) throw error
  return (data || []).filter(entitlementVigente).length
}
