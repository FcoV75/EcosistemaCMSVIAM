/** Stripe rechaza allow_promotion_codes junto con discounts. */
export function opcionesPromoCheckout() {
  return { allow_promotion_codes: true as const }
}
