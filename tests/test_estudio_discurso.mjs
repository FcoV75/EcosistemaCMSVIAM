import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const envSnap = { ...process.env };
delete process.env.ECOSISTEMA_SESSION_SECRET;
delete process.env.RAILWAY_INTERNAL_SECRET;
delete process.env.GROQ_API_KEY;
delete process.env.GEMINI_API_KEY;
delete process.env.IA_PRIVADA_URL;
delete process.env.IA_PRIVADA_CHAT_URL;
delete process.env.IA_PRIVADA_CLAVE;

const {
  PALABRAS_POR_MINUTO,
  IA_PRIVADA_CHAT_DEFAULT,
  MODELOS_GROQ_DISCURSO,
  baseChatIaPrivada,
  endpointChatIaPrivada,
  palabrasParaDuracion,
  planDiscurso,
  armarPedidoDiscurso,
  extraerTextoModelo,
  mensajeErrorDiscurso,
  generarDiscurso,
} = await import('../netlify/functions/lib/estudio-discurso.mjs');
const { default: letraHandler } = await import('../netlify/functions/estudio-letra.mjs');
const { directorFallback } = await import('../netlify/functions/lib/estudio-director-semantico.mjs');

const originalFetch = globalThis.fetch;
const TEMA = 'Ventajas de los ejercicios de respiración en cuadros de estrés';
const DISCURSO_OK = [
  'Cuando el estrés aprieta el pecho, la respiración vuelve a ser el mando.',
  'Inhala despacio, sostén un instante y suelta el aire más largo que la entrada.',
  'Ese ritmo baja la alarma del cuerpo, aclara la mente y te devuelve el siguiente paso.',
  'Practica tres ciclos ahora y observa cómo cambia tu pulso.',
  'Empieza hoy: dos minutos de respiración consciente antes de la siguiente decisión.',
].join(' ');

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function pedidoBase(extra = {}) {
  return {
    tema: TEMA,
    tono: 'inspirador',
    genero: 'inspirador',
    mood: 'claro y directo',
    estilo: 'claro y directo',
    duracionSeg: 90,
    ...extra,
  };
}

assert.equal(PALABRAS_POR_MINUTO, 145);
assert.equal(palabrasParaDuracion(90), 218);
assert.equal(palabrasParaDuracion(60), 145);
assert.equal(palabrasParaDuracion(8), 19);
assert.equal(IA_PRIVADA_CHAT_DEFAULT, 'https://fcov75--ia-privada-estudio-estudio-servir.us-east.modal.run');
assert.equal(baseChatIaPrivada({}), IA_PRIVADA_CHAT_DEFAULT);
assert.equal(
  endpointChatIaPrivada(baseChatIaPrivada({})),
  `${IA_PRIVADA_CHAT_DEFAULT}/v1/chat`,
);
assert.equal(
  baseChatIaPrivada({ IA_PRIVADA_URL: 'https://estudio.example/h100/' }),
  'https://estudio.example/h100',
);
assert.equal(
  baseChatIaPrivada({
    IA_PRIVADA_CHAT_URL: 'https://chat.example/ia',
    IA_PRIVADA_URL: 'https://estudio.example/h100',
  }),
  'https://chat.example/ia',
);
assert.equal(MODELOS_GROQ_DISCURSO.includes('qwen/qwen3.6-27b'), false);
assert.ok(MODELOS_GROQ_DISCURSO.includes('openai/gpt-oss-20b'));
assert.ok(MODELOS_GROQ_DISCURSO.includes('qwen/qwen3.8-27b'));

const limitesPremium = { minSeg: 5, maxSeg: 3600 };
const plan90 = planDiscurso(90, limitesPremium);
assert.equal(plan90.seg, 90);
assert.equal(plan90.palabras, 218);
assert.match(plan90.guia, /145 palabras por minuto/);
assert.match(plan90.guia, /90 segundos/);

const plan8 = planDiscurso(8, { minSeg: 5, maxSeg: 8 });
assert.equal(plan8.seg, 8);
assert.equal(plan8.palabras, 19);

const planHora = planDiscurso(3600, limitesPremium);
assert.equal(planHora.seg, 3600);
assert.equal(planHora.palabras, 8700);

const pedido = armarPedidoDiscurso({
  tema: TEMA,
  tono: 'inspirador',
  estilo: 'claro y directo',
  plan: plan90,
  director: directorFallback(TEMA, 'discurso'),
});
assert.match(pedido, /Ventajas de los ejercicios de respiración/);
assert.match(pedido, /Tono: inspirador/);
assert.match(pedido, /Estilo de locución: claro y directo/);
assert.match(pedido, /Duración objetivo: 90 segundos/);
assert.match(pedido, /unas 218 palabras/);
assert.match(pedido, /145 palabras por minuto/);

assert.equal(extraerTextoModelo({ respuesta: DISCURSO_OK }), DISCURSO_OK);
assert.equal(extraerTextoModelo({ choices: [{ message: { content: DISCURSO_OK } }] }), DISCURSO_OK);
assert.equal(
  extraerTextoModelo({ candidates: [{ content: { parts: [{ text: DISCURSO_OK }] } }] }),
  DISCURSO_OK,
);
assert.match(mensajeErrorDiscurso(['ia-privada timeout', 'groq openai/gpt-oss-20b caido']), /IA privada/);
assert.doesNotMatch(mensajeErrorDiscurso(['ia-privada timeout']), /^No se pudo generar el discurso\.$/);

const llamadas = [];
function mockFetch(mapa) {
  return async (url, opts = {}) => {
    const href = String(url);
    llamadas.push({ url: href, body: opts.body ? JSON.parse(opts.body) : null, headers: opts.headers || {} });
    if (href.includes('ia-privada.test') || href.endsWith('/v1/chat')) {
      return mapa.ia ? mapa.ia(opts) : json({ ok: false }, 503);
    }
    if (href.includes('api.groq.com')) return mapa.groq ? mapa.groq(opts, href) : json({ error: 'no' }, 500);
    if (href.includes('generativelanguage.googleapis.com')) {
      return mapa.gemini ? mapa.gemini(opts, href) : json({ error: 'no' }, 500);
    }
    throw new Error(`URL inesperada: ${href}`);
  };
}

try {
  process.env.IA_PRIVADA_CLAVE = 'clave-prueba-discurso';
  process.env.IA_PRIVADA_URL = 'https://ia-privada.test';
  process.env.GROQ_API_KEY = 'groq-prueba';
  process.env.GEMINI_API_KEY = 'gemini-prueba';

  llamadas.length = 0;
  globalThis.fetch = mockFetch({
    ia: () => json({ respuesta: DISCURSO_OK }),
  });
  const okIa = await generarDiscurso({
    ...pedidoBase(),
    payloadPlan: { tier: 'premium' },
    fetchImpl: globalThis.fetch,
  });
  assert.equal(okIa.ok, true);
  assert.equal(okIa.fuente, 'ia-privada');
  assert.equal(okIa.discurso, DISCURSO_OK);
  assert.equal(okIa.duracionSeg, 90);
  assert.equal(okIa.palabrasObjetivo, 218);
  assert.equal(llamadas.length, 1);
  assert.equal(llamadas[0].url, 'https://ia-privada.test/v1/chat');
  assert.equal(llamadas[0].headers.Authorization, 'Bearer clave-prueba-discurso');
  assert.match(llamadas[0].body.messages[0].content, /inspirador/);
  assert.match(llamadas[0].body.messages[0].content, /claro y directo/);
  assert.match(llamadas[0].body.messages[0].content, /90 segundos/);
  assert.match(llamadas[0].body.messages[0].content, /218 palabras/);
  assert.equal(llamadas.some((c) => c.url.includes('api.groq.com')), false);

  llamadas.length = 0;
  globalThis.fetch = mockFetch({
    ia: () => json({ ok: false, motivo: 'caido' }, 503),
    groq: (opts) => {
      const body = JSON.parse(opts.body);
      assert.equal(body.model, 'openai/gpt-oss-20b');
      assert.match(body.messages[1].content, /inspirador/);
      assert.match(body.messages[1].content, /claro y directo/);
      return json({ choices: [{ message: { content: DISCURSO_OK } }] });
    },
  });
  const fallback = await generarDiscurso({
    ...pedidoBase(),
    payloadPlan: { tier: 'premium' },
    fetchImpl: globalThis.fetch,
  });
  assert.equal(fallback.ok, true);
  assert.equal(fallback.fuente, 'groq');
  assert.equal(fallback.modelo, 'openai/gpt-oss-20b');
  assert.equal(fallback.discurso, DISCURSO_OK);
  assert.equal(llamadas[0].url, 'https://ia-privada.test/v1/chat');
  assert.ok(llamadas.some((c) => c.url.includes('api.groq.com')));
  assert.ok(fallback.intentosPrevios.some((x) => /ia-privada/.test(x)));

  llamadas.length = 0;
  globalThis.fetch = mockFetch({
    ia: () => json({ respuesta: '' }),
    groq: () => json({ error: { message: 'model_decommissioned' } }, 404),
    gemini: (_opts, href) => {
      assert.match(href, /gemini-3\.5-flash-lite/);
      return json({ candidates: [{ content: { parts: [{ text: DISCURSO_OK }] } }] });
    },
  });
  const gemini = await generarDiscurso({
    ...pedidoBase(),
    payloadPlan: { tier: 'premium' },
    fetchImpl: globalThis.fetch,
  });
  assert.equal(gemini.ok, true);
  assert.equal(gemini.fuente, 'gemini');
  assert.equal(gemini.discurso, DISCURSO_OK);

  llamadas.length = 0;
  globalThis.fetch = mockFetch({
    ia: () => json({ error: 'no' }, 500),
    groq: () => json({ error: 'no' }, 500),
    gemini: () => json({ error: 'no' }, 503),
  });
  const fallo = await generarDiscurso({
    ...pedidoBase(),
    payloadPlan: { tier: 'premium' },
    fetchImpl: globalThis.fetch,
  });
  assert.equal(fallo.ok, false);
  assert.equal(fallo.status, 502);
  assert.match(fallo.error, /No se pudo redactar el discurso/);
  assert.doesNotMatch(fallo.error, /^No se pudo generar el discurso\.$/);
  assert.ok(fallo.intentos.length >= 2);

  const handlerReq = (body) => new Request('https://example.test/.netlify/functions/estudio-letra', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  llamadas.length = 0;
  globalThis.fetch = mockFetch({
    ia: () => json({ respuesta: DISCURSO_OK }),
  });
  const handlerOk = await letraHandler(handlerReq(pedidoBase({ duracionSeg: 8 })));
  const handlerOkBody = await handlerOk.json();
  assert.equal(handlerOk.status, 200);
  assert.equal(handlerOkBody.success, true);
  assert.equal(handlerOkBody.discurso, DISCURSO_OK);
  assert.equal(handlerOkBody.fuente, 'ia-privada');
  assert.equal(handlerOkBody.duracionSeg, 8);
  assert.match(llamadas[0].body.messages[0].content, /inspirador/);
  assert.match(llamadas[0].body.messages[0].content, /claro y directo/);

  llamadas.length = 0;
  globalThis.fetch = mockFetch({
    ia: () => json({ ok: false }, 503),
    groq: () => json({ choices: [{ message: { content: DISCURSO_OK } }] }),
  });
  const handlerFallback = await letraHandler(handlerReq(pedidoBase({ duracionSeg: 8 })));
  const handlerFallbackBody = await handlerFallback.json();
  assert.equal(handlerFallback.status, 200);
  assert.equal(handlerFallbackBody.fuente, 'groq');
  assert.equal(handlerFallbackBody.discurso, DISCURSO_OK);

  llamadas.length = 0;
  globalThis.fetch = mockFetch({
    ia: () => json({ ok: false }, 500),
    groq: () => json({ error: 'x' }, 500),
    gemini: () => json({ error: 'x' }, 500),
  });
  const handlerFail = await letraHandler(handlerReq(pedidoBase({ duracionSeg: 8 })));
  const handlerFailBody = await handlerFail.json();
  assert.equal(handlerFail.status, 502);
  assert.match(handlerFailBody.error, /No se pudo redactar el discurso/);
  assert.equal(handlerFailBody.error.includes('No se pudo generar el discurso.'), false);
  assert.equal('intentos' in handlerFailBody, false);

  const nativo = readFileSync(new URL('../video_diamante.js', import.meta.url), 'utf8');
  const generar = nativo.slice(nativo.indexOf('async function generarLetraIA()'), nativo.indexOf('function textosLetraEquivalentes'));
  assert.match(generar, /fetchEstudio\("\/estudio\/letra"/);
  assert.match(generar, /estilo: mood/);
  assert.match(generar, /status\.textContent = msg/);
  assert.match(generar, /#FF6B6B/);
  assert.equal(generar.includes('alert("Error generando discurso:'), false);
  assert.match(nativo, /btn-descargar-discurso-estudio/);
  assert.match(nativo, /new Blob\(\[letraEstudioGenerada\], \{ type: "text\/plain;charset=utf-8" \}\)/);
  assert.match(nativo, /descargarBlobEstudio\(blob, "discurso-viam"\)/);

  const clip = readFileSync(new URL('../netlify/functions/estudio-clip.mjs', import.meta.url), 'utf8');
  assert.match(clip, /if \(tieneIa\) pasos\.push\('ia-privada'\)/);
  assert.ok(clip.indexOf("pasos.push('ia-privada')") < clip.lastIndexOf('fal'));

  console.log('test_estudio_discurso: ok');
} finally {
  globalThis.fetch = originalFetch;
  for (const [k, v] of Object.entries(envSnap)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}
