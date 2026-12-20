import { getStore } from '@netlify/blobs';
import Stripe from 'stripe';
import { emitirLicencia } from './lib/cms-license.mjs';
import { syncEntitlementsFromMember } from './lib/entitlements-db.mjs';
import { extraerUtm } from './lib/utm-metadata.mjs';

export default async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  try {
    const rawBody = await req.text();
    const sig = req.headers.get('stripe-signature');
    let payload;
    let provider = 'unknown';
    let transactionId;
    let amount = 0;
    let sessionMetadata = {};
    let customerEmail = null;
    let stripeSession = null;

    // Optional: If Stripe Webhook Secret is present, verify the signature.
    // If it's a Stripe webhook, it should always have 'stripe-signature' header.
    if (sig) {
      provider = 'stripe';
      const stripeSecret = process.env.STRIPE_SECRET_KEY;
      const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;

      if (!stripeSecret) {
         console.error('Missing STRIPE_SECRET_KEY');
         return new Response('Webhook Error: Missing stripe configuration', { status: 500 });
      }
      
      const stripe = new Stripe(stripeSecret);
      
      if (endpointSecret) {
        try {
          payload = stripe.webhooks.constructEvent(rawBody, sig, endpointSecret);
        } catch (err) {
          console.error(`Webhook signature verification failed:`, err.message);
          return new Response(`Webhook Error: ${err.message}`, { status: 400 });
        }
      } else {
        console.error('STRIPE_WEBHOOK_SECRET no configurado — rechazando webhook sin verificar.');
        return new Response('Webhook Error: STRIPE_WEBHOOK_SECRET no configurado.', { status: 500 });
      }
      
      // We only care about successful checkouts for now
      if (payload.type === 'checkout.session.completed') {
        const session = payload.data.object;
        stripeSession = session;
        // In verify-payment the user might enter the checkout session id (cs_test_...)
        transactionId = session.id;
        amount = session.amount_total;
        sessionMetadata = session.metadata || {};
        customerEmail = session.customer_details?.email || session.customer_email || sessionMetadata.userEmail || null;
      } else {
        // Unhandled Stripe event
        return new Response(JSON.stringify({ received: true }), { status: 200, headers: { 'Content-Type': 'application/json' }});
      }

    } else {
      // It might be a PayPal webhook or raw test
      provider = 'paypal_or_other';
      payload = JSON.parse(rawBody);
      transactionId = payload.transaction_id || 
                      (payload.data && payload.data.object && (payload.data.object.payment_intent || payload.data.object.id)) || 
                      (payload.resource && payload.resource.id) || 
                      payload.id;
      amount = payload.amount || (payload.data && payload.data.object && payload.data.object.amount_total) || 0;
    }
                          
    if (!transactionId) {
       return new Response(JSON.stringify({ error: 'Formato de webhook no reconocido. Falta ID de transacción.' }), { status: 400, headers: { 'Content-Type': 'application/json' }});
    }

    const store = getStore('nexus-payments');
    const membersStore = getStore('nexus-members');

    const existente = await store.get(transactionId, { type: 'json' });
    if (existente?.status === 'PAID' && existente?.issuedCode) {
      return new Response(JSON.stringify({ received: true, duplicate: true, transactionId, code: existente.issuedCode }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    
    // Registrar el pago en Netlify Blobs como completado y pagado
    const producto = sessionMetadata?.producto
      || existente?.producto
      || (provider === 'stripe' ? 'ecosistema_cms_compra' : 'pago_externo');
    const plan = sessionMetadata?.plan || existente?.plan || null;
    const detalle = sessionMetadata?.detalle || existente?.detalle || null;

    // Stripe envía el mismo evento a todos los endpoints: ignorar productos de ContacNeed
    if (producto === 'contacneed_pro' || producto === 'cms_plus') {
      return new Response(JSON.stringify({ received: true, ignored: true, producto }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const utm = extraerUtm(sessionMetadata);
    const payment = {
      ...(existente || {}),
      status: 'PAID',
      amount: amount,
      currency: 'MXN',
      timestamp: Date.now(),
      provider: provider,
      producto,
      plan,
      detalle,
      userId: sessionMetadata?.userId || existente?.userId || null,
      customerEmail: customerEmail || existente?.customerEmail || null,
      checkoutSessionId: stripeSession?.id || transactionId,
      ...utm,
      used: Boolean(existente?.used),
      issuedCode: existente?.issuedCode || null,
    };

    await store.setJSON(transactionId, payment);

    // Emite la licencia aunque el comprador cierre Stripe antes de volver:
    // el código CMS-XXXXXX queda persistido y es reclamable por correo o cuenta.
    if (provider === 'stripe' && !payment.issuedCode) {
      try {
        const resultado = await emitirLicencia(store, membersStore, transactionId, payment, { pendingServices: [] });
        if (resultado?.memberRecord) {
          resultado.memberRecord.customerEmail = payment.customerEmail || null;
          await syncEntitlementsFromMember(resultado.code, resultado.memberRecord, {
            userId: payment.userId || null,
            stripeSessionId: transactionId,
          });
        }
      } catch (licErr) {
        console.error('Webhook license issue:', licErr);
      }
    }

    return new Response(JSON.stringify({ success: true, message: 'Webhook procesado. Pago registrado exitosamente.' }), { status: 200, headers: { 'Content-Type': 'application/json' } });

  } catch (err) {
    console.error('Webhook Error:', err);
    return new Response(JSON.stringify({ error: 'Error procesando la petición del webhook.' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
  }
}
