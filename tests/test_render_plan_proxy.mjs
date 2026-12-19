import assert from 'node:assert/strict';
import { validarInicioRender, planDesdePayload } from '../netlify/functions/lib/estudio-limites.mjs';

assert.equal(planDesdePayload({ tier: 'free' }), 'free');
assert.equal(planDesdePayload({ tier: 'premium' }), 'premium');
assert.equal(planDesdePayload({ permanent: true, tier: 'premium' }), 'propietario');

const freeOk = validarInicioRender({
  linea_tiempo: [{ tipo: 'imagen' }, { tipo: 'imagen' }],
  es_premium: true,
  sin_marca_agua: true,
}, { tier: 'free' });
assert.equal(freeOk.ok, true);
assert.equal(freeOk.body.es_premium, false);
assert.equal(freeOk.body.sin_marca_agua, false);

const freeLargo = validarInicioRender({
  linea_tiempo: [{ tipo: 'imagen' }, { tipo: 'imagen' }, { tipo: 'imagen' }, { tipo: 'video' }, { tipo: 'video' }],
}, { tier: 'free' });
assert.equal(freeLargo.ok, false);

const premiumOk = validarInicioRender({
  linea_tiempo: Array.from({ length: 12 }, (_, i) => ({ tipo: i % 4 === 0 ? 'video' : 'imagen' })),
  es_premium: false,
}, { tier: 'premium' });
assert.equal(premiumOk.ok, true);
assert.equal(premiumOk.body.es_premium, true);
assert.equal(premiumOk.body.plan, 'premium');

console.log('render-plan-proxy ok');
