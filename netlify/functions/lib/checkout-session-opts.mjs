/**
 * Opciones comunes de Stripe Checkout.
 * allow_promotion_codes y discounts no pueden ir juntos: Stripe rechaza ambos.
 */
export function opcionesPromoCheckout() {
  return { allow_promotion_codes: true };
}

export function sesionTieneDescuentoManual(opts = {}) {
  return Array.isArray(opts.discounts) && opts.discounts.length > 0;
}
