import assert from 'node:assert/strict';
import fs from 'node:fs';

const files = [
  'netlify/functions/create-checkout-session.mjs',
  'contacneed/netlify/functions/create-checkout-session.mjs',
  'contacneed/src/server/stripe.functions.ts',
  'contacneed/src/server/cursos-educativos.functions.ts',
];

for (const file of files) {
  const src = fs.readFileSync(file, 'utf8');
  assert.equal(
    src.includes('payment_method_types'),
    false,
    `${file} no debe fijar payment_method_types; Stripe debe usar metodos dinamicos`,
  );
}

const cmsCheckout = fs.readFileSync('netlify/functions/create-checkout-session.mjs', 'utf8');
assert.match(cmsCheckout, /producto, plan: planTipo, detalle: detalle \|\| producto/);
assert.match(cmsCheckout, /producto: 'ecosistema_cms_compra'/);

const contacneedServer = fs.readFileSync(
  'contacneed/src/server/stripe.functions.ts',
  'utf8',
);
assert.match(contacneedServer, /producto: 'contacneed_pro'/);
assert.match(contacneedServer, /subscription_data: \{ metadata \}/);
assert.match(cmsCheckout, /allow_promotion_codes|opcionesPromoCheckout/);
assert.match(contacneedServer, /allow_promotion_codes|opcionesPromoCheckout/);
assert.equal(cmsCheckout.includes('discounts:'), false);
assert.equal(contacneedServer.includes('discounts:'), false);

console.log('test_stripe_checkout_config: ok');
