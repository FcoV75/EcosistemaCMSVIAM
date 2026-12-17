import assert from 'node:assert/strict';

const envSnap = { ...process.env };
delete process.env.ECOSISTEMA_SESSION_SECRET;
delete process.env.RAILWAY_INTERNAL_SECRET;
delete process.env.GROQ_API_KEY;
delete process.env.GEMINI_API_KEY;
delete process.env.GEMINI_VEO_MODEL;
delete process.env.GEMINI_VIDEO_MODEL;
delete process.env.VIDU_API_KEY;
delete process.env.VIDU_KEY;
delete process.env.FAL_KEY;
delete process.env.FAL_API_KEY;
delete process.env.IA_PRIVADA_URL;
delete process.env.IA_PRIVADA_CLAVE;

const { default: clipHandler } = await import('../netlify/functions/estudio-clip.mjs');
const { default: estadoHandler } = await import('../netlify/functions/estudio-clip-ia.mjs');
const {
  TOPE_GEMINI_MS,
  GRACIA_GEMINI_MS,
  iniciarOperacionGemini,
  consultarOperacionGemini,
  continuacionGeminiValida,
} = await import('../netlify/functions/lib/estudio-gemini-video.mjs');

const originalFetch = globalThis.fetch;
const CLAVE = 'GEMINI!CLAVE!NO!LOG';
const PROMPT = 'una pizza humeando junto al horno';
const PLACA = 'B'.repeat(120);
const VIDEO = Buffer.alloc(900, 6).toString('base64');

function sinClave(texto) {
  assert.equal(String(texto).includes(CLAVE), false);
}

function respuestaJson(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function invocarClip(body) {
  const response = await clipHandler(new Request('http://localhost/.netlify/functions/estudio-clip', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }));
  const text = await response.text();
  sinClave(text);
  const events = text.split(/\n+/).map((l) => l.trim()).filter(Boolean).map((l) => JSON.parse(l));
  const result = [...events].reverse().find((e) => e.type === 'result') || null;
  return { status: response.status, result, text };
}

async function invocarEstado(body) {
  const response = await estadoHandler(new Request('http://localhost/.netlify/functions/estudio-clip-ia', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }));
  const text = await response.text();
  sinClave(text);
  return { status: response.status, data: JSON.parse(text) };
}

try {
  process.env.GEMINI_API_KEY = CLAVE;
  delete process.env.IA_PRIVADA_URL;
  delete process.env.IA_PRIVADA_CLAVE;

  const calls = [];
  let cuerpo = null;
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    calls.push({ url: u.split('?')[0], method: opts.method || 'GET' });
    if (u.includes('/interactions') && opts.method === 'POST' && !u.includes('/interactions/')) {
      cuerpo = JSON.parse(opts.body || '{}');
      return respuestaJson({ id: 'op-gemini-1', status: 'in_progress', model: 'gemini-omni-1.1-flash' });
    }
    throw new Error(`no debe esperar ni llamar a otro proveedor: ${u}`);
  };

  const encolado = await invocarClip({
    prompt: PROMPT,
    duracionSeg: 8,
    imagen_base64: PLACA,
    mime: 'image/jpeg',
  });
  assert.equal(encolado.result?.pendiente, true);
  assert.equal(encolado.result?.proveedor, 'gemini');
  assert.equal(encolado.result?.operacion_id, 'op-gemini-1');
  assert.equal(encolado.result?.duracionSeg, 8);
  assert.equal(encolado.result?.tope_ms, TOPE_GEMINI_MS);
  assert.equal(cuerpo?.background, true);
  assert.equal(cuerpo?.store, true);
  assert.equal(cuerpo?.model, 'gemini-omni-1.1-flash');
  assert.match(cuerpo?.input || '', /8 seconds/);
  assert.equal(calls.length, 1);
  assert.equal(calls.some((c) => c.url.includes('predictLongRunning')), false);
  assert.equal(continuacionGeminiValida(encolado.result, 'legacy-open'), true);

  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    calls.push({ url: u, method: opts.method || 'GET' });
    if (u.includes('/interactions/op-gemini-1') && opts.method !== 'POST') {
      return respuestaJson({
        id: 'op-gemini-1',
        status: 'completed',
        steps: [{
          content: [{ type: 'video', mime_type: 'video/mp4', data: VIDEO }],
        }],
      });
    }
    throw new Error(`consulta inesperada ${u}`);
  };
  const listo = await invocarEstado({
    proveedor: 'gemini',
    operacion_id: encolado.result.operacion_id,
    iniciado_en: encolado.result.iniciado_en,
    duracion_seg: encolado.result.duracionSeg,
    sello: encolado.result.sello,
  });
  assert.equal(listo.data.estado, 'listo');
  assert.equal(listo.data.fuente, 'gemini-veo:gemini-omni-1.1-flash');
  assert.equal(listo.data.duracionSeg, 8);
  assert.equal(listo.data.video_base64, VIDEO);
  assert.match(listo.data.aviso, /8 s/);
  assert.match(listo.data.aviso, /No se estira/);

  globalThis.fetch = async () => {
    throw new Error('en curso no debe bajar el video');
  };
  const sigue = await invocarEstado({
    proveedor: 'gemini',
    operacion_id: encolado.result.operacion_id,
    iniciado_en: Date.now(),
    duracion_seg: 8,
    sello: encolado.result.sello,
  });
  assert.equal(sigue.status, 400);

  const viejo = Date.now() - (TOPE_GEMINI_MS + GRACIA_GEMINI_MS + 5000);
  const ticketViejo = await iniciarOperacionGemini({
    prompt: PROMPT,
    segundos: 8,
    sub: 'legacy-open',
    ahoraMs: viejo,
    fetchImpl: async () => respuestaJson({ id: 'op-lenta', status: 'in_progress' }),
  });
  let consultas = 0;
  const vencido = await consultarOperacionGemini({
    operacionId: ticketViejo.operacion_id,
    iniciadoEn: ticketViejo.iniciado_en,
    duracionSeg: ticketViejo.duracionSeg,
    sello: ticketViejo.sello,
    ahoraMs: Date.now(),
    fetchImpl: async () => {
      consultas += 1;
      return respuestaJson({ status: 'in_progress' });
    },
  });
  assert.equal(vencido.motivo, 'timeout');
  assert.equal(consultas, 0);

  const fallo = await consultarOperacionGemini({
    operacionId: encolado.result.operacion_id,
    iniciadoEn: encolado.result.iniciado_en,
    duracionSeg: encolado.result.duracionSeg,
    sello: encolado.result.sello,
    fetchImpl: async () => respuestaJson({ status: 'failed', error: { message: 'no' } }),
  });
  assert.equal(fallo.motivo, 'fallo');

  process.env.VIDU_API_KEY = 'vidu';
  process.env.FAL_KEY = 'fal';
  calls.length = 0;
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    calls.push(u);
    if (u.includes('/interactions')) throw new Error('Gemini ya se agotó y no debe reencolarse');
    if (u.includes('api.vidu.com')) {
      if (opts.method === 'POST') {
        return respuestaJson({ task_id: 'v-ok' });
      }
      return respuestaJson({ state: 'success', creations: [{ url: 'https://cdn.example/v.mp4' }] });
    }
    throw new Error(`fetch ${u}`);
  };
  const cascada = await invocarClip({
    prompt: PROMPT,
    duracionSeg: 8,
    imagen_base64: PLACA,
    mime: 'image/jpeg',
    saltar_ia_privada: true,
    saltar_gemini: true,
    operacion_id: encolado.result.operacion_id,
    continuacion: encolado.result.continuacion,
    continuacion_exp: encolado.result.continuacion_exp,
    errores_previos: ['gemini-veo timeout'],
  });
  assert.equal(cascada.result?.fuente, 'vidu-i2v');
  assert.equal(calls.some((u) => u.includes('/interactions')), false);
  assert.equal(calls.some((u) => u.includes('fal.run')), false);

  const grande = 'D'.repeat(1800);
  const guardado = [];
  const packed = await consultarOperacionGemini({
    operacionId: encolado.result.operacion_id,
    iniciadoEn: encolado.result.iniciado_en,
    duracionSeg: 8,
    sello: encolado.result.sello,
    maxChars: 1000,
    fetchImpl: async () => respuestaJson({
      status: 'completed',
      steps: [{ content: [{ type: 'video', mime_type: 'video/mp4', data: grande }] }],
    }),
    storeImpl: {
      async set(key, data) {
        guardado.push({ key, bytes: data.length });
        return { modified: true };
      },
    },
  });
  assert.equal(packed.accion, 'video');
  assert.equal(packed.video_base64, undefined);
  assert.match(packed.video_url, /estudio-clip-ia\?descarga=/);
  assert.equal(guardado.length, 1);
  sinClave(packed.video_url);

  delete process.env.GEMINI_API_KEY;
  let tocoGemini = false;
  const sinConfig = await iniciarOperacionGemini({
    prompt: PROMPT,
    fetchImpl: async () => {
      tocoGemini = true;
      throw new Error('no');
    },
  });
  assert.equal(sinConfig.accion, 'respaldo');
  assert.equal(tocoGemini, false);

  console.log('test_estudio_clip_gemini_async: ok');
} finally {
  globalThis.fetch = originalFetch;
  for (const key of Object.keys(process.env)) {
    if (!(key in envSnap)) delete process.env[key];
  }
  Object.assign(process.env, envSnap);
}
