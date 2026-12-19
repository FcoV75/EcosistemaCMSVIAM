import assert from 'node:assert/strict';
import {
  clamp,
  esPremiumPayload,
  esPropietarioPayload,
  limitesClipPara,
  limitesVozPara,
  limitesVideoPara,
  planDesdePayload,
  recortarTextoParaVoz,
  partirTexto,
  validarDuracionPlan,
  validarEscenasPlan,
  validarInicioRender,
  aplicarPlanConfiable,
  LIMITES_VOZ,
  LIMITES_CLIP,
  LIMITES_VIDEO,
} from '../netlify/functions/lib/estudio-limites.mjs';

const corto = recortarTextoParaVoz('hola mundo', 30);
assert.equal(corto.recortado, false);
assert.equal(corto.palabras, 2);

const largo = recortarTextoParaVoz(Array.from({ length: 400 }, (_, i) => `p${i}`).join(' '), 30);
assert.equal(largo.recortado, true);
assert.ok(largo.palabras <= 72);

const partes = partirTexto('Uno. Dos. Tres. Cuatro.', 8);
assert.ok(partes.length >= 2);

assert.equal(clamp(3.2, 8, 30), 8);
assert.equal(clamp(99, 8, 30), 30);
assert.equal(clamp(12, 8, 30), 12);
assert.equal(clamp(40, 8, Number.POSITIVE_INFINITY), 40);

assert.equal(esPropietarioPayload({ permanent: true, tier: 'premium' }), true);
assert.equal(esPropietarioPayload({ plan: 'propietario' }), true);
assert.equal(esPropietarioPayload({ tier: 'premium' }), false);
assert.equal(esPropietarioPayload({ tier: 'free' }), false);

assert.equal(esPremiumPayload({ permanent: true }), true);
assert.equal(esPremiumPayload({ tier: 'premium' }), true);
assert.equal(esPremiumPayload({ tier: 'free' }), false);

assert.equal(limitesVozPara({ permanent: true }).maxSeg, LIMITES_VOZ.propietario.maxSeg);
assert.ok(!Number.isFinite(limitesVozPara({ permanent: true }).maxSeg));
assert.equal(limitesVozPara({ tier: 'premium' }).maxSeg, LIMITES_VOZ.premium.maxSeg);
assert.equal(limitesVozPara({ tier: 'free' }).maxSeg, LIMITES_VOZ.free.maxSeg);

const ownerSpeech = recortarTextoParaVoz(Array.from({ length: 400 }, (_, i) => `p${i}`).join(' '), Number.POSITIVE_INFINITY);
assert.equal(ownerSpeech.recortado, false);
assert.equal(ownerSpeech.palabras, 400);

assert.equal(limitesClipPara({ plan: 'propietario' }).maxSeg, LIMITES_CLIP.propietario.maxSeg);
assert.equal(limitesClipPara({ tier: 'premium' }).maxSeg, LIMITES_CLIP.premium.maxSeg);
assert.equal(limitesClipPara({ tier: 'free' }).minSeg, 5);
assert.equal(limitesClipPara({ tier: 'free' }).maxSeg, 8);
assert.ok(!Number.isFinite(limitesClipPara({ permanent: true }).maxDia));

assert.equal(planDesdePayload({ tier: 'free' }), 'free');
assert.equal(planDesdePayload({ tier: 'premium' }), 'premium');
assert.equal(planDesdePayload({ permanent: true, tier: 'premium' }), 'propietario');

assert.equal(limitesVideoPara({ tier: 'free' }).minSeg, 5);
assert.equal(limitesVideoPara({ tier: 'free' }).maxSeg, 8);
assert.equal(limitesVideoPara({ tier: 'free' }).maxImg, 3);
assert.equal(limitesVideoPara({ tier: 'free' }).maxVid, 1);
assert.equal(limitesVideoPara({ tier: 'premium' }).maxSeg, 3600);
assert.equal(limitesVideoPara({ permanent: true }).etiqueta, LIMITES_VIDEO.propietario.etiqueta);

assert.equal(validarDuracionPlan(6.2, { tier: 'free' }).ok, true);
assert.equal(validarDuracionPlan(8.1, { tier: 'free' }).ok, true);
assert.equal(validarDuracionPlan(4.5, { tier: 'free' }).ok, false);
assert.equal(validarDuracionPlan(12, { tier: 'free' }).ok, false);
assert.equal(validarDuracionPlan(12, { tier: 'free' }).upgrade, true);
assert.equal(validarDuracionPlan(45, { tier: 'premium' }).ok, true);
assert.equal(validarDuracionPlan(4000, { tier: 'premium' }).ok, false);
assert.equal(validarDuracionPlan(90, { permanent: true }).ok, true);

const tresFotos = [{ tipo: 'imagen' }, { tipo: 'imagen' }, { tipo: 'imagen' }];
assert.equal(validarEscenasPlan(tresFotos, { tier: 'free' }).ok, true);
assert.equal(validarEscenasPlan([...tresFotos, { tipo: 'imagen' }], { tier: 'free' }).ok, false);
assert.equal(validarEscenasPlan([{ tipo: 'video' }, { tipo: 'video' }], { tier: 'free' }).ok, false);
assert.equal(validarEscenasPlan([...tresFotos, { tipo: 'imagen' }, { tipo: 'video' }], { tier: 'premium' }).ok, true);

const spoof = aplicarPlanConfiable({ es_premium: true, es_propietario: true, sin_marca_agua: true }, { tier: 'free' });
assert.equal(spoof.es_premium, false);
assert.equal(spoof.es_propietario, false);
assert.equal(spoof.sin_marca_agua, false);
assert.equal(spoof.plan, 'free');

const inicioFree = validarInicioRender({
  linea_tiempo: [{ tipo: 'imagen' }, { tipo: 'imagen' }, { tipo: 'imagen' }, { tipo: 'imagen' }],
  es_premium: true,
}, { tier: 'free' });
assert.equal(inicioFree.ok, false);

const inicioPremium = validarInicioRender({
  linea_tiempo: Array.from({ length: 8 }, () => ({ tipo: 'imagen' })),
  es_premium: false,
}, { tier: 'premium' });
assert.equal(inicioPremium.ok, true);
assert.equal(inicioPremium.body.es_premium, true);
assert.equal(inicioPremium.body.plan, 'premium');

const vozCorta = recortarTextoParaVoz(Array.from({ length: 40 }, (_, i) => `p${i}`).join(' '), 8);
assert.equal(vozCorta.recortado, true);
assert.ok(vozCorta.palabras <= 20);

// Chunking alineado con client/server (~420 chars).
const speech60 = Array.from({ length: 144 }, (_, i) => `palabra${i}`).join(' ');
assert.ok(partirTexto(speech60, 420).length >= 2);

console.log('estudio-limites ok');
