import Stripe from 'stripe'

export default async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 })
  }

  const stripeSecret = process.env.STRIPE_SECRET_KEY
  if (!stripeSecret) {
    return new Response(JSON.stringify({ error: 'Stripe no configurado en Netlify.' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const stripe = new Stripe(stripeSecret)
  const url = new URL(req.url)
  const origin = process.env.URL ?? process.env.VITE_SITE_URL ?? url.origin

  try {
    const body = await req.json()
    const planTipo = String(body.planTipo || body.plan || 'mensual').toLowerCase()
    const esAnual = planTipo === 'anual' || planTipo === 'annual'
    // Canonical metadata for confirm/webhook (always english keys used by ContacNeed).
    const plan = esAnual ? 'annual' : 'monthly'
    const userId = body.userId ? String(body.userId) : undefined
    const utm = {}
    for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content']) {
      const value = String(body[key] || '').trim().slice(0, 80)
      if (value) utm[key] = value
    }
    const metadata = {
      producto: 'contacneed_pro',
      plan,
      checkout_guest: userId ? '0' : '1',
      ...(userId ? { userId } : {}),
      ...utm,
    }

    const graciasImg =
      process.env.CMS_CHECKOUT_IMAGE_URL ||
      'https://centromultidisciplinarioags.com/Assets/Images/Gracias_Pago_CMS.png'

    const session = await stripe.checkout.sessions.create({
      line_items: [
        {
          price_data: {
            currency: 'mxn',
            product_data: {
              name: esAnual ? 'ContacNeed PRO — Anual' : 'ContacNeed PRO — Mensual',
              description: esAnual ? '12 meses · 2 meses de regalo' : 'Membresía mensual PRO',
              images: [graciasImg],
            },
            unit_amount: esAnual ? 300000 : 30000,
            recurring: { interval: esAnual ? 'year' : 'month' },
          },
          quantity: 1,
        },
      ],
      mode: 'subscription',
      success_url:
        body.successUrl ?? `${origin}/?payment_success=true&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: body.cancelUrl ?? `${origin}/?payment_cancelled=true`,
      metadata,
      subscription_data: { metadata },
      allow_promotion_codes: true,
    })

    return new Response(JSON.stringify({ url: session.url, sessionId: session.id }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }
}
