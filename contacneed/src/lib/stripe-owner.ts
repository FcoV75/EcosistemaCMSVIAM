/** La sesión o suscripción solo cuenta si metadata.userId coincide exactamente. */
export function sesionPerteneceAlUsuario(
  metadataUserId: string | null | undefined,
  userId: string,
) {
  const meta = String(metadataUserId || '').trim()
  const id = String(userId || '').trim()
  return Boolean(meta && id && meta === id)
}
