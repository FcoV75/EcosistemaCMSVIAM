/**
 * Una compra de pago único solo está pagada con payment_status === 'paid'.
 * Las suscripciones conservan la regla previa: complete y no unpaid.
 */
export function sesionPagada(session) {
  if (!session) return false;
  if (session.mode === 'subscription') {
    if (session.payment_status === 'paid') return true;
    if (session.payment_status === 'no_payment_required') return true;
    if (session.status === 'complete' && session.payment_status !== 'unpaid') return true;
    return false;
  }
  return session.payment_status === 'paid';
}

export function sesionPendiente(session) {
  if (!session) return false;
  if (sesionPagada(session)) return false;
  const pago = session.payment_status;
  return pago === 'unpaid' || pago === 'pending' || session.status === 'open' || session.status === 'complete';
}
