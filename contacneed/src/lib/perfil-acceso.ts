export type DecisionLecturaPerfil = 'propio' | 'admin' | 'denegado'

/**
 * getServerProfileFn solo entrega el perfil si la sesión autenticada
 * es el id pedido, o un admin verificado en servidor (nunca un flag del cliente).
 */
export function decisionLecturaPerfilServidor(input: {
  sessionUserId: string | null | undefined
  requestedUserId: string | null | undefined
  sessionEsAdminVerificado: boolean
}): DecisionLecturaPerfil {
  const sessionId = String(input.sessionUserId || '').trim()
  const requested = String(input.requestedUserId || '').trim()
  if (!sessionId || !requested) return 'denegado'
  if (sessionId === requested) return 'propio'
  if (input.sessionEsAdminVerificado) return 'admin'
  return 'denegado'
}

/** Correo y cédula solo salen para el dueño o un admin ya verificado en servidor. */
export function perfilSinDatosSensiblesDeTerceros<T extends { correo?: unknown; cedula?: unknown }>(
  profile: T,
  decision: DecisionLecturaPerfil,
): T | null {
  if (decision === 'denegado') return null
  if (decision === 'propio' || decision === 'admin') return profile
  return null
}

export function puedeVerCelularPublico(input: { esDueno: boolean; esContacto: boolean }) {
  return input.esDueno || input.esContacto
}
