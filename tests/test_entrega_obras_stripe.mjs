import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createDownloadToken } from '../netlify/functions/lib/ecosistema-auth.mjs';
import {
  LIBROS,
  STRIPE_OBRAS,
  ARCHIVOS_LIBROS_PRIVADOS,
  slugDesdePriceId,
  slugDesdeProductId,
  slugDesdeMetadataObra,
  slugsDesdeSesionStripe,
  sesionEsCompraObra,
} from '../netlify/functions/lib/libros-catalog.mjs';
import { sesionPagada, sesionPendiente } from '../netlify/functions/lib/sesion-pago.mjs';
import {
  formatoSessionIdValido,
  evaluarSesionObra,
  emitirOReutilizarLicenciaObra,
  obrasConTokens,
} from '../netlify/functions/lib/obra-sesion.mjs';
import { construirEntitlements, emitirLicencia } from '../netlify/functions/lib/cms-license.mjs';
import { tieneAccesoLibros } from '../netlify/functions/lib/comprobante-helpers.mjs';
import downloadLibro from '../netlify/functions/download-libro.mjs';

const SECRET = 'test-obra-secret';
process.env.ECOSISTEMA_SESSION_SECRET = SECRET;

function sesionPago(overrides = {}) {
  return {
    id: 'cs_test_obra123',
    mode: 'payment',
    payment_status: 'paid',
    status: 'complete',
    amount_total: 25000,
    currency: 'mxn',
    metadata: {},
    customer_details: { email: 'lector@example.com' },
    line_items: { data: [] },
    ...overrides,
  };
}

// --- Mapa Stripe → catálogo ---
assert.equal(STRIPE_OBRAS.length, 6);
for (const obra of STRIPE_OBRAS) {
  assert.equal(slugDesdePriceId(obra.priceId), obra.slug, `price ${obra.priceId}`);
  assert.equal(slugDesdeProductId(obra.productId), obra.slug, `product ${obra.productId}`);
  for (const meta of obra.metadataObra) {
    assert.equal(slugDesdeMetadataObra(meta), obra.slug, `metadata.obra ${meta}`);
  }
  assert.equal(LIBROS[obra.slug].archivo, ARCHIVOS_LIBROS_PRIVADOS.find((f) => f === LIBROS[obra.slug].archivo));
}

assert.deepEqual(
  slugsDesdeSesionStripe(sesionPago({
    line_items: {
      data: [{ price: { id: 'price_1UoYf8Qm8x71IzJIj4b2vxg8', product: 'prod_VqF9Phjrbkpso4' } }],
    },
  })),
  ['memorias-peligrosas'],
);
assert.deepEqual(
  slugsDesdeSesionStripe(sesionPago({
    line_items: {
      data: [{ price: { id: 'price_desconocido', product: 'prod_VqF96Sv8Mo287l' } }],
    },
  })),
  ['programacion-fatal'],
);
assert.deepEqual(
  slugsDesdeSesionStripe(sesionPago({
    metadata: { producto: 'obra', obra: 'libro_tecnico_ejercicios' },
  })),
  ['ebook-isometricos'],
);
assert.deepEqual(
  slugsDesdeSesionStripe(sesionPago({
    metadata: { obras: 'litigio-mortal,poesias-del-corazon' },
  })),
  ['litigio-mortal', 'poesias-del-corazon'],
);
assert.deepEqual(
  slugsDesdeSesionStripe(
    sesionPago({ line_items: { data: [{ description: 'Novela: Litigio Mortal' }] } }),
  ),
  ['litigio-mortal'],
);
assert.equal(sesionEsCompraObra(sesionPago({ metadata: { producto: 'obra' } })), true);
assert.equal(
  slugsDesdeSesionStripe(sesionPago({
    metadata: { obra: 'memorias_peligrosas' },
    line_items: { data: [{ price: { id: 'price_1UoYfHQm8x71IzJIzG6aLGzp', product: 'prod_VqF9i2NW8bV106' } }] },
  }))[0],
  'poesias-del-corazon',
  'price_id gana sobre metadata.obra',
);

// --- Pago único vs pendiente ---
assert.equal(sesionPagada(sesionPago()), true);
assert.equal(sesionPagada(sesionPago({ payment_status: 'unpaid', status: 'complete' })), false);
assert.equal(sesionPagada({ mode: 'subscription', status: 'complete', payment_status: 'paid' }), true);
assert.equal(sesionPagada({ mode: 'subscription', status: 'complete', payment_status: 'unpaid' }), false);
assert.equal(sesionPendiente(sesionPago({ payment_status: 'unpaid', status: 'open' })), true);

assert.equal(formatoSessionIdValido('cs_live_abc123'), true);
assert.equal(formatoSessionIdValido('pi_123'), false);
assert.equal(formatoSessionIdValido('cs_'), false);

const pagada = evaluarSesionObra(sesionPago({
  metadata: { producto: 'obra', obra: 'memorias_peligrosas' },
  line_items: { data: [{ price: { id: 'price_1UoYf8Qm8x71IzJIj4b2vxg8', product: 'prod_VqF9Phjrbkpso4' } }] },
}));
assert.equal(pagada.ok, true);
assert.deepEqual(pagada.slugs, ['memorias-peligrosas']);

const pendiente = evaluarSesionObra(sesionPago({ payment_status: 'unpaid', status: 'open' }));
assert.equal(pendiente.ok, false);
assert.equal(pendiente.status, 'pending');

const ajena = evaluarSesionObra(sesionPago({
  mode: 'subscription',
  metadata: { producto: 'sincronia_nexus' },
}));
assert.equal(ajena.ok, false);
assert.equal(ajena.status, 'error');

const noObra = evaluarSesionObra(sesionPago({
  metadata: { producto: 'ecosistema_cms_compra', detalle: 'consulta_cms' },
  line_items: { data: [{ description: 'Consulta CMS', price: { id: 'price_otro', product: 'prod_otro' } }] },
}));
assert.equal(noObra.ok, false);

// --- Licencia acotada ---
const memory = new Map();
const store = {
  async setJSON(key, value) { memory.set(`pay:${key}`, value); },
  async get(key) { return memory.get(`pay:${key}`) || null; },
};
const members = {
  async setJSON(key, value) { memory.set(`mem:${key}`, value); },
  async get(key) { return memory.get(`mem:${key}`) || null; },
};

const licencia = await emitirOReutilizarLicenciaObra({
  store,
  membersStore: members,
  session: sesionPago({
    id: 'cs_test_pago_ok',
    metadata: { producto: 'obra', obra: 'busqueda_impactante' },
  }),
  slugs: ['busqueda-impactante'],
});
assert.match(licencia.code, /^CMS-[A-Z0-9]{6}$/);
assert.deepEqual(licencia.memberRecord.librosComprados, ['busqueda-impactante']);
assert.equal(licencia.memberRecord.librosComprados.includes('memorias-peligrosas'), false);
assert.equal(tieneAccesoLibros(licencia.code, licencia.memberRecord, 'busqueda-impactante'), true);
assert.equal(tieneAccesoLibros(licencia.code, licencia.memberRecord, 'memorias-peligrosas'), false);

const entitlementsObraSinSlug = construirEntitlements(
  { producto: 'obra', detalle: 'obra_literaria' },
  [],
);
assert.equal(entitlementsObraSinSlug.entitlements.includes('ecosistema_cms_compra'), true);
assert.deepEqual(entitlementsObraSinSlug.librosComprados, []);

const issuedSinSlug = await emitirLicencia(store, members, 'cs_test_obra_sin_slug', {
  status: 'PAID',
  producto: 'obra',
  detalle: 'obra_literaria',
}, { pendingServices: [] });
assert.deepEqual(issuedSinSlug.memberRecord.librosComprados, []);
assert.equal(tieneAccesoLibros(issuedSinSlug.code, issuedSinSlug.memberRecord, 'memorias-peligrosas'), false);

const urls = obrasConTokens(['memorias-peligrosas'], licencia.code, SECRET);
assert.equal(urls[0].downloadUrl.includes('inline=1'), false);
assert.equal(urls[0].viewUrl.includes('inline=1'), true);

// --- download-libro: muestra vs compra, cotización, PDFs privados ---
async function pedirDescarga(query) {
  const req = new Request(`https://centromultidisciplinarioags.com/.netlify/functions/download-libro?${query}`);
  return downloadLibro(req);
}

const tokenMuestra = createDownloadToken(
  { sub: 'muestra:test', libro: 'memorias-peligrosas', archivo: 'Memorias_Peligrosas.pdf', modo: 'muestra' },
  SECRET,
  300,
);
const tokenCompra = createDownloadToken(
  { sub: 'CMS-TEST01', libro: 'memorias-peligrosas', archivo: 'Memorias_Peligrosas.pdf', modo: 'compra' },
  SECRET,
  300,
);

const muestraAdjunto = await pedirDescarga(`token=${encodeURIComponent(tokenMuestra)}&archivo=Memorias_Peligrosas.pdf`);
assert.equal(muestraAdjunto.status, 403);

const muestraInline = await pedirDescarga(`token=${encodeURIComponent(tokenMuestra)}&archivo=Memorias_Peligrosas.pdf&inline=1`);
assert.equal(muestraInline.status, 200);
assert.match(muestraInline.headers.get('Content-Disposition') || '', /^inline;/);
assert.equal(muestraInline.headers.get('Content-Type'), 'application/pdf');

const compraAdjunto = await pedirDescarga(`token=${encodeURIComponent(tokenCompra)}&archivo=Memorias_Peligrosas.pdf`);
assert.equal(compraAdjunto.status, 200);
assert.match(compraAdjunto.headers.get('Content-Disposition') || '', /^attachment;/);

const sinToken = await pedirDescarga('archivo=Memorias_Peligrosas.pdf');
assert.equal(sinToken.status, 401);

const cotizacion = await pedirDescarga('archivo=Cotizacion_IAVIAMMusicPublicidad.pdf');
assert.equal(cotizacion.status, 200);
assert.equal(cotizacion.headers.get('Content-Type'), 'application/pdf');

for (const archivo of ARCHIVOS_LIBROS_PRIVADOS) {
  assert.equal(fs.existsSync(`Assets/Docs/${archivo}`), false, `${archivo} no debe estar en Assets/Docs`);
  assert.equal(fs.existsSync(`netlify/private-libros/${archivo}`), true, `${archivo} debe estar en private-libros`);
}
assert.equal(fs.existsSync('Assets/Docs/Cotizacion_IAVIAMMusicPublicidad.pdf'), true);

const redirects = fs.readFileSync('_redirects', 'utf8');
const toml = fs.readFileSync('netlify.toml', 'utf8');
const ignore = fs.readFileSync('.netlifyignore', 'utf8');
for (const archivo of ARCHIVOS_LIBROS_PRIVADOS) {
  assert.match(redirects, new RegExp(`/Assets/Docs/${archivo} /\\.netlify/functions/download-libro\\?archivo=${archivo} 302!`));
  assert.match(toml, new RegExp(`/Assets/Docs/${archivo}`));
}
assert.match(redirects, /\/Assets\/Docs\/:archivo \/\.netlify\/functions\/download-libro\?archivo=:archivo 302!/);
assert.ok(redirects.indexOf('/Assets/Docs/Memorias_Peligrosas.pdf') < redirects.indexOf('/* /index.html'));
assert.match(toml, /included_files = \["netlify\/private-libros\/\*\*"/);
assert.match(ignore, /netlify\/private-libros\//);

const obrasHtml = fs.readFileSync('obras.html', 'utf8');
assert.match(obrasHtml, /obra-descarga-sesion/);
assert.match(obrasHtml, /¡Pago confirmado! Tu obra está lista para descargar/);
assert.match(obrasHtml, /Descargar en mi dispositivo/);
assert.match(obrasHtml, /Ver en navegador/);
assert.match(obrasHtml, /history\.replaceState/);
assert.match(obrasHtml, /Descargar libros ya pagados/);

const indexHtml = fs.readFileSync('index.html', 'utf8');
assert.match(indexHtml, /detalle === 'obra_literaria'/);
assert.match(indexHtml, /\/obras\?session_id=\{CHECKOUT_SESSION_ID\}/);

const checkout = fs.readFileSync('netlify/functions/create-checkout-session.mjs', 'utf8');
assert.match(checkout, /detalleFinal === 'obra_literaria'/);
assert.match(checkout, /ORIGIN_CMS = 'https:\/\/centromultidisciplinarioags.com'/);
assert.match(checkout, /\/obras\?session_id=\{CHECKOUT_SESSION_ID\}/);

const verify = fs.readFileSync('netlify/functions/verify-payment.mjs', 'utf8');
assert.match(verify, /sesionPagada/);
assert.match(verify, /line_items\.data\.price/);
assert.equal(verify.includes("session.status === 'complete') return true"), false);

const webhook = fs.readFileSync('netlify/functions/payment-webhook.mjs', 'utf8');
assert.match(webhook, /productoRaw === 'obra'/);
assert.match(webhook, /line_items\.data\.price/);
assert.match(webhook, /sesionPagada/);

const downloadSrc = fs.readFileSync('netlify/functions/download-libro.mjs', 'utf8');
assert.match(downloadSrc, /payload\.modo === 'muestra'/);
assert.match(downloadSrc, /private-libros/);

console.log('test_entrega_obras_stripe: ok');
