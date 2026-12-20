import assert from 'node:assert/strict';
import fs from 'node:fs';
import { extraerUtm, fusionarUtmEnMetadata, sanitizarUtmValor } from '../netlify/functions/lib/utm-metadata.mjs';
import { opcionesPromoCheckout, sesionTieneDescuentoManual } from '../netlify/functions/lib/checkout-session-opts.mjs';
import { extraerUtmDeFuente } from '../contacneed/src/lib/utm.ts';
import { opcionesPromoCheckout as opcionesPromoTs } from '../contacneed/src/lib/checkout-promo.ts';
import { emitirLicencia, construirEntitlements } from '../netlify/functions/lib/cms-license.mjs';

const htmlFiles = [
  'index.html',
  'nexus.html',
  'obras.html',
  'musica.html',
  'video_diamante.html',
];

for (const file of htmlFiles) {
  const src = fs.readFileSync(file, 'utf8');
  assert.equal(src.includes('Pubicity'), false, `${file} todavía dice Pubicity`);
  assert.equal(src.includes('MNX'), false, `${file} todavía dice MNX`);
}

const index = fs.readFileSync('index.html', 'utf8');
assert.match(index, /MXN 3,600\.00\/año/);
assert.match(index, /IA VIAM Music &amp; Publicity/);
assert.match(index, /utm-capture\.js/);
assert.match(index, /EcosistemaUtm/);
assert.match(index, /mismo correo de Stripe/);

const musica = fs.readFileSync('musica.html', 'utf8');
assert.match(musica, /IA VIAM Music &amp; Publicity/);
assert.match(musica, /upgrade-cms-plus/);
assert.match(musica, /VIAM30/);
assert.match(musica, /\$499–\$2,499/);
assert.match(musica, /5–8 s/);

const nexus = fs.readFileSync('nexus.html', 'utf8');
assert.match(nexus, /Por solo <strong>\$99 MXN más al mes<\/strong>/);
assert.match(nexus, /Círculo CMS-Plus Plata \(\$499\/mes\) incluye Sincronía NEXUS \+ Video Diamante \+ ContacNeed PRO \+ IA VIAM/);
assert.match(nexus, /\$499 MXN\/mes/);
assert.match(nexus, /\$899 MXN\/mes/);
assert.match(nexus, /\$1,499 MXN\/mes/);
assert.match(nexus, /\$2,499 MXN\/mes/);
assert.match(nexus, /VIAM30/);
assert.match(nexus, /https:\/\/contacneed.com\/circulo-cms-plus/);

const video = fs.readFileSync('video_diamante.html', 'utf8');
assert.match(video, /upgrade-cms-plus/);
assert.match(video, /Free → Premium → CMS-Plus/);
assert.match(video, /VIAM30/);
assert.match(video, /\$300 MXN\/mes/);
assert.match(video, /contacneed.com\/circulo-cms-plus/);

const obras = fs.readFileSync('obras.html', 'utf8');
for (const obra of [
  'Memorias Peligrosas',
  'Programación Fatal',
  'Litigio Mortal',
  'Búsqueda Impactante',
  'Libro Técnico Profesional',
  'Poesías del Corazón',
]) {
  assert.match(obras, new RegExp(obra));
}
assert.equal((obras.match(/btn-buy/g) || []).length >= 6, true);
assert.match(obras, /Comprar ahora · \$250/);
assert.match(obras, /Comprar ahora · \$200/);
assert.match(obras, /Comprar ahora · \$100/);
assert.match(obras, /Comprar selección ahora/);

const checkoutFiles = [
  'netlify/functions/create-checkout-session.mjs',
  'contacneed/netlify/functions/create-checkout-session.mjs',
  'contacneed/src/server/stripe.functions.ts',
  'contacneed/src/server/cursos-educativos.functions.ts',
];
for (const file of checkoutFiles) {
  const src = fs.readFileSync(file, 'utf8');
  assert.match(src, /allow_promotion_codes|opcionesPromoCheckout/, `${file} debe habilitar códigos promocionales`);
  assert.equal(/\bdiscounts\s*:/.test(src), false, `${file} no debe enviar discounts junto con promotion codes`);
}

assert.deepEqual(opcionesPromoCheckout(), { allow_promotion_codes: true });
assert.deepEqual(opcionesPromoTs(), { allow_promotion_codes: true });
assert.equal(sesionTieneDescuentoManual({ discounts: [{ coupon: 'X' }] }), true);
assert.equal(sesionTieneDescuentoManual({ allow_promotion_codes: true }), false);

assert.equal(sanitizarUtmValor(' tiktok<script> '), 'tiktokscript');
assert.deepEqual(
  extraerUtm({ utm_source: 'youtube', utm_medium: 'social', utm_campaign: 'bio', utm_content: 'pin' }),
  { utm_source: 'youtube', utm_medium: 'social', utm_campaign: 'bio', utm_content: 'pin' },
);
assert.deepEqual(
  fusionarUtmEnMetadata({ producto: 'sincronia_nexus' }, { utm_source: 'tiktok', utm_medium: 'social' }),
  { producto: 'sincronia_nexus', utm_source: 'tiktok', utm_medium: 'social' },
);
assert.deepEqual(
  extraerUtmDeFuente({ utm_source: 'instagram', utm_campaign: 'lanzamiento' }),
  { utm_source: 'instagram', utm_campaign: 'lanzamiento' },
);

const cmsCheckout = fs.readFileSync('netlify/functions/create-checkout-session.mjs', 'utf8');
assert.match(cmsCheckout, /fusionarUtmEnMetadata/);
assert.match(cmsCheckout, /subscription_data: \{ metadata \}/);
assert.match(cmsCheckout, /checkout_guest/);

const webhook = fs.readFileSync('netlify/functions/payment-webhook.mjs', 'utf8');
assert.match(webhook, /customerEmail/);
assert.match(webhook, /emitirLicencia/);
assert.match(webhook, /extraerUtm/);

const verify = fs.readFileSync('netlify/functions/verify-payment.mjs', 'utf8');
assert.match(verify, /vincularEntitlementsPorEmail/);
assert.match(verify, /guest: !userIdSync/);
assert.match(verify, /enriquecerLicenciaConServicios/);

const misProductos = fs.readFileSync('netlify/functions/ecosistema-mis-productos.mjs', 'utf8');
assert.match(misProductos, /vincularEntitlementsPorEmail/);

const cnWebhook = fs.readFileSync('contacneed/netlify/functions/stripe-webhook.mjs', 'utf8');
assert.match(cnWebhook, /resolverUserIdCheckout/);
assert.match(cnWebhook, /upsertGuestEntitlement/);
assert.match(cnWebhook, /checkout invitado|contacneed_webhook_guest/);

const redirects = fs.readFileSync('_redirects', 'utf8');
assert.match(redirects, /\/tiktok \/\?utm_source=tiktok/);
assert.match(redirects, /\/yt\/nexus /);
assert.ok(redirects.indexOf('/tiktok') < redirects.indexOf('/* /index.html'));

const entitlements = construirEntitlements(
  { producto: 'video_diamante_premium', plan: 'mensual' },
  [],
);
assert.equal(entitlements.entitlements.includes('video_diamante_premium'), true);

const memory = new Map();
const store = {
  async setJSON(key, value) { memory.set(`pay:${key}`, value); },
};
const members = {
  async setJSON(key, value) { memory.set(`mem:${key}`, value); },
  async get(key) { return memory.get(`mem:${key}`) || null; },
};
const issued = await emitirLicencia(store, members, 'cs_test_guest', {
  status: 'PAID',
  producto: 'sincronia_nexus',
  plan: 'mensual',
  customerEmail: 'tiktok.buyer@example.com',
  userId: null,
}, { pendingServices: [] });
assert.match(issued.code, /^CMS-[A-Z0-9]{6}$/);
assert.equal(issued.guest, true);
assert.equal(issued.customerEmail, 'tiktok.buyer@example.com');
assert.equal(memory.get('pay:cs_test_guest').issuedCode, issued.code);

const utmJs = fs.readFileSync('Assets/utm-capture.js', 'utf8');
assert.match(utmJs, /sessionStorage/);
assert.match(utmJs, /localStorage/);
assert.match(utmJs, /utm_content/);

console.log('test_conversion_monetizacion: ok');
