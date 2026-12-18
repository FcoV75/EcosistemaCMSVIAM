import { perfilNecesitaOnboarding } from './signup-validation'

export type PerfilVinculable = {
  id?: string
  correo?: string | null
  nombre?: string | null
  avatar_url?: string | null
  tipo_miembro?: string | null
  habilidad_empirica?: string | null
  descripcion_profesion?: string | null
  cedula?: string | null
  fecha_registro?: string | null
  onboarding_completado_at?: string | null
  onboarding_pospuesto_hasta?: string | null
  onboarding_pospuestos?: number | null
  verificado?: boolean | null
  es_pro?: boolean | null
  is_admin?: boolean | null
  es_fundador?: boolean | null
  codigo_referido?: string | null
}

function texto(value: unknown) {
  const raw = String(value ?? '').trim()
  return raw || null
}

/** Prefiere la cuenta del mismo correo que ya no debe ver el formulario de oficio. */
export function elegirFuenteMismoCorreo(otras: PerfilVinculable[]) {
  const filas = otras.filter((row) => row && row.id)
  const estable = filas.find((row) => !perfilNecesitaOnboarding(row))
  return estable || filas[0] || null
}

export function construirFilaOAuth(input: {
  userId: string
  email: string
  nombreGoogle: string
  avatarGoogle: string | null
  fuente: PerfilVinculable | null
  ahoraIso: string
  codigoReferido: string
}) {
  const fuente = input.fuente
  const fila: Record<string, unknown> = {
    id: input.userId,
    correo: input.email || null,
    nombre: texto(fuente?.nombre) || input.nombreGoogle,
    avatar_url: texto(fuente?.avatar_url) || input.avatarGoogle,
    tipo_miembro: fuente?.tipo_miembro ?? null,
    habilidad_empirica: fuente?.habilidad_empirica ?? null,
    descripcion_profesion: fuente?.descripcion_profesion ?? null,
    cedula: fuente?.cedula ?? null,
    fecha_registro: texto(fuente?.fecha_registro) || input.ahoraIso,
    onboarding_completado_at: fuente?.onboarding_completado_at ?? null,
    onboarding_pospuesto_hasta: fuente?.onboarding_pospuesto_hasta ?? null,
    onboarding_pospuestos: fuente?.onboarding_pospuestos ?? null,
    verificado: true,
    es_pro: Boolean(fuente?.es_pro),
    is_admin: Boolean(fuente?.is_admin),
    es_fundador: Boolean(fuente?.es_fundador),
    bloqueado: false,
    codigo_referido: input.codigoReferido,
  }

  const needs_onboarding = perfilNecesitaOnboarding(
    {
      tipo_miembro: (fila.tipo_miembro as string | null) ?? null,
      habilidad_empirica: (fila.habilidad_empirica as string | null) ?? null,
      descripcion_profesion: (fila.descripcion_profesion as string | null) ?? null,
      cedula: (fila.cedula as string | null) ?? null,
      fecha_registro: (fila.fecha_registro as string | null) ?? null,
      onboarding_completado_at: (fila.onboarding_completado_at as string | null) ?? null,
      onboarding_pospuesto_hasta: (fila.onboarding_pospuesto_hasta as string | null) ?? null,
      onboarding_pospuestos: (fila.onboarding_pospuestos as number | null) ?? null,
    },
    { otrasCuentasMismoCorreo: fuente ? [fuente] : [] },
  )

  return { fila, needs_onboarding, fuenteId: fuente?.id || null }
}

/** Rellena huecos de una sesión vacía sin pisar oficio que ya esté guardado. */
export function parcheHerencia(
  existing: PerfilVinculable,
  fuente: PerfilVinculable,
  cosmetico: { email?: string | null; nombre?: string | null; avatar?: string | null },
) {
  const patch: Record<string, unknown> = {}
  if (cosmetico.email && !texto(existing.correo)) patch.correo = cosmetico.email
  if (cosmetico.nombre && !texto(existing.nombre)) patch.nombre = cosmetico.nombre
  if (cosmetico.avatar && !texto(existing.avatar_url)) patch.avatar_url = cosmetico.avatar
  if (!existing.verificado) patch.verificado = true

  const copiar: Array<keyof PerfilVinculable> = [
    'tipo_miembro',
    'habilidad_empirica',
    'descripcion_profesion',
    'cedula',
    'fecha_registro',
    'onboarding_completado_at',
    'onboarding_pospuesto_hasta',
    'onboarding_pospuestos',
    'es_pro',
    'is_admin',
    'es_fundador',
  ]
  for (const key of copiar) {
    const actual = existing[key]
    const flag = key === 'es_pro' || key === 'is_admin' || key === 'es_fundador'
    const vacio =
      actual == null ||
      (typeof actual === 'string' && actual.trim() === '') ||
      (flag && actual === false && Boolean(fuente[key]))
    if (!vacio) continue
    const valor = fuente[key]
    if (valor == null || valor === '') continue
    if (typeof valor === 'boolean' && valor === false) continue
    patch[key] = valor
  }
  return patch
}
