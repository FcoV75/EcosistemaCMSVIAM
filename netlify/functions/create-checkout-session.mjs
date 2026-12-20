import Stripe from 'stripe';
import { PRODUCTOS, resolverProducto } from './lib/stripe-catalog.mjs';
import { getUserFromBearer } from './lib/supabase-admin.mjs';
import { fusionarUtmEnMetadata } from './lib/utm-metadata.mjs';
import { opcionesPromoCheckout } from './lib/checkout-session-opts.mjs';
import { slugDesdeTitulo, slugDesdeMetadataObra } from './lib/libros-catalog.mjs';

const ORIGIN_CMS = 'https://centromultidisciplinarioags.com';

function slugsDesdePending(pendingServices = []) {
  const slugs = [];
  for (const item of pendingServices) {
    if (item?.type !== 'libro') continue;
    const slug = item.slug || slugDesdeTitulo(item.name) || slugDesdeMetadataObra(item.slug);
    if (slug && !slugs.includes(slug)) slugs.push(slug);
  }
  return slugs;
}

const GRACIAS_PAGO_IMG =
  process.env.CMS_CHECKOUT_IMAGE_URL ||
  'https://centromultidisciplinarioags.com/Assets/Images/Gracias_Pago_CMS.png';

function metadataBase(req, extra = {}, body = {}) {
  const meta = fusionarUtmEnMetadata({ ...extra }, body);
  return getUserFromBearer(req).then((user) => {
    if (user?.id) {
      meta.userId = user.id;
      if (user.email) meta.userEmail = user.email;
      meta.checkout_guest = '0';
    } else {
      meta.checkout_guest = '1';
    }
    return { meta, user };
  });
}

async function syncProductImage(stripe, priceId) {
  try {
    const price = await stripe.prices.retrieve(priceId, { expand: ['product'] });
    const product = price.product;
    if (!product || typeof product === 'string' || product.deleted) return;
    if (Array.isArray(product.images) && product.images[0] === GRACIAS_PAGO_IMG) return;
    await stripe.products.update(product.id, { images: [GRACIAS_PAGO_IMG] });
  } catch (err) {
    console.warn('checkout image sync:', err?.message || err);
  }
}

function lineaSuscripcion(stripe, cfg, planTipo) {
  const esAnual = planTipo === 'anual';
  const plan = esAnual ? cfg.anual : cfg.mensual;
  const priceId = process.env[plan.envPrice];
  // Preferimos price_data con imagen para que Checkout nunca muestre el hueco
  // en blanco (consultas/libros/Nexus). Si hay Price ID, sincronizamos la imagen
  // del Product y aún así usamos price_data con el mismo monto/nombre.
  if (priceId) {
    return {
      price_data: {
        currency: 'mxn',
        product_data: {
          name: plan.nombre,
          images: [GRACIAS_PAGO_IMG],
        },
        unit_amount: plan.centavos,
        recurring: { interval: esAnual ? 'year' : 'month' },
      },
      quantity: 1,
      _priceId: priceId,
    };
  }
  return {
    price_data: {
      currency: 'mxn',
      product_data: {
        name: plan.nombre,
        images: [GRACIAS_PAGO_IMG],
      },
      unit_amount: plan.centavos,
      recurring: { interval: esAnual ? 'year' : 'month' },
    },
    quantity: 1,
  };
}

export default async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  const stripeSecret = process.env.STRIPE_SECRET_KEY;
  if (!stripeSecret) {
    return new Response(JSON.stringify({ error: 'Stripe no configurado en Netlify.' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const stripe = new Stripe(stripeSecret);

  try {
    const body = await req.json();
    const {
      montoTotal,
      nombreProducto,
      successUrl,
      cancelUrl,
      planTipo,
      producto: productoRaw,
      detalle = '',
      pendingServices = [],
    } = body;

    const producto = resolverProducto(productoRaw, planTipo);
    const cfg = PRODUCTOS[producto];
    const url = new URL(req.url);
    const origin = url.origin;

    let session;

    if (cfg.tipo === 'subscription' && (planTipo === 'mensual' || planTipo === 'anual')) {
      const { meta: metadata, user } = await metadataBase(
        req,
        { producto, plan: planTipo, detalle: detalle || producto },
        body,
      );
      const lineItem = lineaSuscripcion(stripe, cfg, planTipo);
      if (lineItem._priceId) {
        await syncProductImage(stripe, lineItem._priceId);
        delete lineItem._priceId;
      }
      session = await stripe.checkout.sessions.create({
        line_items: [lineItem],
        mode: 'subscription',
        success_url: successUrl || `${origin}${cfg.successPath}`,
        cancel_url: cancelUrl || `${origin}${cfg.cancelPath}`,
        metadata,
        subscription_data: { metadata },
        ...(user?.email ? { customer_email: user.email } : {}),
        ...opcionesPromoCheckout(),
      });
    } else if (cfg.tipo === 'payment' || montoTotal > 0) {
      if (!montoTotal || montoTotal <= 0) {
        return new Response(JSON.stringify({ error: 'Monto inválido.' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const slugsObra = slugsDesdePending(pendingServices);
      const detalleFinal = detalle || 'cms_general';
      const { meta: metadata, user } = await metadataBase(req, {
        producto: 'ecosistema_cms_compra',
        detalle: detalleFinal,
        ...(slugsObra.length ? { obras: slugsObra.join(',') } : {}),
      }, body);
      const successObras = detalleFinal === 'obra_literaria'
        ? `${ORIGIN_CMS}/obras?session_id={CHECKOUT_SESSION_ID}`
        : null;
      session = await stripe.checkout.sessions.create({
        line_items: [{
          price_data: {
            currency: 'mxn',
            product_data: {
              name: nombreProducto || cfg.etiqueta || 'Ecosistema CMS VIAM',
              images: [GRACIAS_PAGO_IMG],
            },
            unit_amount: Math.round(montoTotal * 100),
          },
          quantity: 1,
        }],
        mode: 'payment',
        customer_creation: 'always',
        success_url: successObras || successUrl || `${origin}/?payment_success=true&session_id={CHECKOUT_SESSION_ID}#pago-general`,
        cancel_url: cancelUrl || `${origin}/?payment_cancelled=true`,
        metadata,
        ...(user?.email ? { customer_email: user.email } : {}),
        ...opcionesPromoCheckout(),
      });
    } else {
      return new Response(JSON.stringify({ error: 'Falta plan o monto para el checkout.' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ url: session.url, producto }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('create-checkout-session:', error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
