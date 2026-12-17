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

const CLAVE = 'CLAVE!PRIVADA!NO!LOG';
const URL_IA = 'https://ia-privada.test';
const PLACA = 'A'.repeat(120);
const PROMPT = 'una charola con pan sobre un mantel blanco';
const VIDEO = Buffer.alloc(800, 7).toString('base64');

const {
  planIntentosClip,
  presupuestoPasoClip,
  avisoHonestoClip,
} = await import('../netlify/functions/estudio-clip.mjs');
const { default: clipHandler } = await import('../netlify/functions/estudio-clip.mjs');
const { default: estadoHandler } = await import('../netlify/functions/estudio-clip-ia.mjs');
const {
  TOPE_IA_PRIVADA_MS,
  GRACIA_TOPE_IA_MS,
  avisoDuracionIa,
  iaPrivadaConfigurada,
  iniciarClipIaPrivada,
  consultarClipIaPrivada,
  continuacionIaValida,
  interpretarArranqueIa,
  interpretarEstadoIa,
  empaquetarVideoIa,
  descargaIaValida,
  leerVideoIa,
  redactarSecretoIa,
} = await import('../netlify/functions/lib/estudio-ia-privada.mjs');

const originalFetch = globalThis.fetch;
const logs = [];
const originalLog = console.log;
const originalWarn = console.warn;
console.log = (...args) => {
  logs.push(args.map((x) => String(x)).join(' '));
};
console.warn = (...args) => {
  logs.push(args.map((x) => String(x)).join(' '));
};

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
  return { status: response.status, events, result, text };
}

async function invocarEstado(body) {
  const response = await estadoHandler(new Request('http://localhost/.netlify/functions/estudio-clip-ia', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }));
  const text = await response.text();
  sinClave(text);
  return { status: response.status, data: JSON.parse(text), text };
}

function geminiListo() {
  return respuestaJson({
    id: 'v1_clip',
    status: 'completed',
    model: 'gemini-omni-1.1-flash',
    steps: [{
      type: 'model_output',
      content: [{
        type: 'video',
        mime_type: 'video/mp4',
        data: VIDEO,
      }],
    }],
  });
}

try {
  const orden = planIntentosClip({
    tieneIa: true, tieneVeo: true, tieneVidu: true, tieneFal: true,
  });
  assert.deepEqual(orden, ['ia-privada', 'veo-t2v', 'vidu-i2v', 'vidu-t2v', 'fal-i2v', 'fal-t2v']);
  assert.equal(orden.at(-1), 'fal-t2v');
  assert.equal(presupuestoPasoClip('ia-privada', 54000), 0);
  assert.deepEqual(
    planIntentosClip({ tieneVeo: true, tieneVidu: true, tieneFal: true }),
    ['veo-t2v', 'vidu-i2v', 'vidu-t2v', 'fal-i2v', 'fal-t2v'],
  );

  assert.equal(iaPrivadaConfigurada({}).configurada, false);
  assert.equal(iaPrivadaConfigurada({ IA_PRIVADA_URL: URL_IA }).configurada, false);
  assert.equal(iaPrivadaConfigurada({ IA_PRIVADA_CLAVE: CLAVE }).configurada, false);
  assert.equal(iaPrivadaConfigurada({
    IA_PRIVADA_URL: 'http://ia-privada.test',
    IA_PRIVADA_CLAVE: CLAVE,
  }).configurada, false);
  assert.equal(iaPrivadaConfigurada({
    IA_PRIVADA_URL: `  ${URL_IA}/  `,
    IA_PRIVADA_CLAVE: `  ${CLAVE}  `,
  }).configurada, true);
  assert.equal(redactarSecretoIa(`fallo ${CLAVE} otra`, { IA_PRIVADA_CLAVE: CLAVE }).includes(CLAVE), false);

  let fetches = 0;
  const sinVars = await iniciarClipIaPrivada({
    prompt: PROMPT,
    env: {},
    fetchImpl: () => {
      fetches += 1;
      throw new Error('no debe llamar');
    },
  });
  assert.equal(sinVars.accion, 'respaldo');
  assert.equal(sinVars.motivo, 'sin_config');
  assert.equal(fetches, 0);
  assert.equal(interpretarArranqueIa(200, { usar_respaldo: true }).motivo, 'usar_respaldo');
  assert.equal(interpretarArranqueIa(200, { estado: 'fallo', usar_respaldo: true }).motivo, 'fallo');
  assert.equal(interpretarEstadoIa(200, { estado: 'en_proceso' }, { edadMs: TOPE_IA_PRIVADA_MS }).motivo, 'timeout');
  assert.equal(interpretarEstadoIa(200, { estado: 'en_proceso' }, { edadMs: TOPE_IA_PRIVADA_MS - 1 }).accion, 'esperar');
  assert.equal(interpretarEstadoIa(200, { estado: 'fallo', usar_respaldo: true }, { edadMs: 1000 }).motivo, 'fallo');

  const envIa = { IA_PRIVADA_URL: URL_IA, IA_PRIVADA_CLAVE: CLAVE };

  // Video que no cabe en la respuesta: se guarda y no se devuelve el base64.
  const guardados = [];
  const grande = await empaquetarVideoIa({
    estado: 'listo',
    video_base64: 'B'.repeat(1800),
    mime: 'video/mp4',
    duracion_s: 5,
  }, {
    trabajoId: 'job-grande',
    env: envIa,
    maxChars: 1500,
    storeImpl: {
      async set(key, data, opts) {
        guardados.push({ key, bytes: data.length, mime: opts.metadata.mime });
        return { modified: true };
      },
      async getWithMetadata(key) {
        assert.equal(key, 'video:job-grande');
        return {
          data: Buffer.from('B'.repeat(1800), 'base64'),
          metadata: { mime: 'video/mp4', exp: Date.now() + 60000 },
        };
      },
    },
  });
  assert.equal(grande.accion, 'video');
  assert.equal(grande.video_base64, undefined);
  assert.match(grande.video_url, /\/\.netlify\/functions\/estudio-clip-ia\?descarga=job-grande/);
  assert.equal(guardados[0].key, 'video:job-grande');
  assert.ok(guardados[0].bytes > 100);
  sinClave(JSON.stringify(grande));
  const firma = new URL(`https://local${grande.video_url}`).searchParams.get('firma');
  const exp = new URL(`https://local${grande.video_url}`).searchParams.get('exp');
  assert.equal(descargaIaValida('job-grande', exp, firma, envIa), true);
  assert.equal(descargaIaValida('job-grande', exp, 'otra', envIa), false);
  const leido = await leerVideoIa('job-grande', {
    async getWithMetadata() {
      return {
        data: Uint8Array.from([1, 2, 3]).buffer,
        metadata: { mime: 'video/mp4', exp: Date.now() + 1000 },
      };
    },
  });
  assert.equal(leido.mime, 'video/mp4');
  assert.equal(leido.buffer.byteLength, 3);

  const enormeSinAlmacen = await empaquetarVideoIa({
    video_base64: 'C'.repeat(1800),
    mime: 'video/mp4',
  }, {
    trabajoId: 'job-enorme',
    env: envIa,
    maxChars: 1500,
    storeImpl: { set() { throw new Error('blobs caidos'); } },
  });
  assert.equal(enormeSinAlmacen.accion, 'respaldo');
  assert.equal(enormeSinAlmacen.motivo, 'video_demasiado_grande');
  assert.equal(enormeSinAlmacen.video_base64, undefined);

  process.env.IA_PRIVADA_URL = URL_IA;
  process.env.IA_PRIVADA_CLAVE = CLAVE;
  process.env.GEMINI_API_KEY = 'veo-key';
  process.env.VIDU_API_KEY = 'vidu-key';
  process.env.FAL_KEY = 'fal-key';

  // Éxito: encola y no llama a Gemini/Vidu/Fal. El estado entrega el mp4.
  const calls = [];
  let cuerpoIa = null;
  let authOk = false;
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    calls.push(u);
    const auth = opts.headers?.Authorization || opts.headers?.authorization || '';
    if (u.startsWith(URL_IA)) authOk = auth === `Bearer ${CLAVE}`;
    sinClave(u);
    if (u === `${URL_IA}/v1/clip` && opts.method === 'POST') {
      cuerpoIa = JSON.parse(opts.body || '{}');
      assert.equal(Object.hasOwn(cuerpoIa, 'movimiento_camara'), false);
      return respuestaJson({ trabajo_id: 'job-ok', estado: 'en_proceso' });
    }
    if (u === `${URL_IA}/v1/clip/job-ok`) {
      return respuestaJson({
        estado: 'listo',
        video_base64: VIDEO,
        mime: 'video/mp4',
        duracion_s: 5,
      });
    }
    throw new Error(`proveedor inesperado ${u}`);
  };

  const encolado = await invocarClip({
    prompt: PROMPT,
    duracionSeg: 8,
    imagen_base64: PLACA,
    mime: 'image/png',
  });
  assert.equal(encolado.status, 200);
  assert.equal(encolado.result?.success, true);
  assert.equal(encolado.result?.pendiente, true);
  assert.equal(encolado.result?.proveedor, 'ia-privada');
  assert.equal(encolado.result?.trabajo_id, 'job-ok');
  assert.equal(encolado.result?.tope_ms, TOPE_IA_PRIVADA_MS);
  assert.equal(authOk, true);
  assert.deepEqual(Object.keys(cuerpoIa).sort(), ['imagen_base64', 'prompt']);
  assert.equal(cuerpoIa.prompt, PROMPT);
  assert.equal(cuerpoIa.imagen_base64, `data:image/png;base64,${PLACA}`);
  assert.deepEqual(calls, [`${URL_IA}/v1/clip`]);
  assert.equal(continuacionIaValida(encolado.result, 'legacy-open'), true);
  assert.equal(continuacionIaValida(encolado.result, 'otro-usuario'), false);

  const listo = await invocarEstado({
    trabajo_id: encolado.result.trabajo_id,
    iniciado_en: encolado.result.iniciado_en,
    sello: encolado.result.sello,
  });
  assert.equal(listo.status, 200);
  assert.equal(listo.data.estado, 'listo');
  assert.equal(listo.data.fuente, 'ia-privada');
  assert.equal(listo.data.tipo, 'video');
  assert.equal(listo.data.mime, 'video/mp4');
  assert.equal(listo.data.duracionSeg, 5);
  assert.match(listo.data.aviso, /5 s/);
  assert.match(listo.data.aviso, /121 cuadros a 24 fps/);
  assert.equal(/Pediste/.test(listo.data.aviso), false);
  assert.match(avisoDuracionIa(5, 8), /Pediste 8 s/);
  assert.match(avisoDuracionIa(5, 12), /no se alarga ni se encadena/);
  assert.equal(listo.data.video_base64, VIDEO);
  assert.equal(listo.data.actuacion, true);
  assert.deepEqual(calls, [`${URL_IA}/v1/clip`, `${URL_IA}/v1/clip/job-ok`]);

  const selloMalo = await invocarEstado({
    trabajo_id: 'job-ok',
    iniciado_en: encolado.result.iniciado_en,
    sello: 'no',
  });
  assert.equal(selloMalo.status, 400);
  assert.equal(calls.length, 2);

  // usar_respaldo en el arranque: misma invocación sigue con Gemini y no llama a Fal.
  calls.length = 0;
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    calls.push(u);
    if (u === `${URL_IA}/v1/clip`) {
      const body = JSON.parse(opts.body || '{}');
      assert.equal(Object.hasOwn(body, 'movimiento_camara'), false);
      return respuestaJson({ usar_respaldo: true, motivo: 'no filma' });
    }
    if (u.includes('/v1beta/interactions') && opts.method === 'POST') return geminiListo();
    throw new Error(`Fal/Vidu no deben correr si Gemini entrega: ${u}`);
  };
  const respaldo = await invocarClip({ prompt: PROMPT, duracionSeg: 8, imagen_base64: PLACA });
  assert.equal(respaldo.result?.success, true);
  assert.equal(respaldo.result?.tipo, 'video');
  assert.equal(respaldo.result?.fuente, 'gemini-veo:gemini-omni-1.1-flash');
  assert.equal(respaldo.result?.pendiente, undefined);
  assert.equal(calls[0], `${URL_IA}/v1/clip`);
  assert.ok(calls[1].includes('generativelanguage.googleapis.com'));
  assert.equal(calls.some((u) => u.includes('fal.run') || u.includes('api.vidu.com')), false);

  // Fallo al consultar: el estado pide respaldo y la cascada ya no vuelve a la IA privada.
  calls.length = 0;
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    calls.push(u);
    if (u === `${URL_IA}/v1/clip` && opts.method === 'POST') {
      return respuestaJson({ trabajo_id: 'job-fallo', estado: 'en_proceso' });
    }
    if (u === `${URL_IA}/v1/clip/job-fallo`) {
      return respuestaJson({ estado: 'fallo', usar_respaldo: true });
    }
    if (u.includes('/v1beta/interactions')) return geminiListo();
    throw new Error(`no debe llamar ${u}`);
  };
  const falloInicio = await invocarClip({
    prompt: PROMPT,
    duracionSeg: 8,
    imagen_base64: PLACA,
    mime: 'image/jpeg',
  });
  assert.equal(falloInicio.result?.trabajo_id, 'job-fallo');
  const falloEstado = await invocarEstado({
    trabajo_id: falloInicio.result.trabajo_id,
    iniciado_en: falloInicio.result.iniciado_en,
    sello: falloInicio.result.sello,
  });
  assert.equal(falloEstado.data.usar_respaldo, true);
  assert.equal(falloEstado.data.motivo, 'fallo');
  const trasFallo = await invocarClip({
    prompt: PROMPT,
    duracionSeg: 8,
    saltar_ia_privada: true,
    trabajo_id: falloInicio.result.trabajo_id,
    continuacion: falloInicio.result.continuacion,
    continuacion_exp: falloInicio.result.continuacion_exp,
  });
  assert.equal(trasFallo.result?.fuente, 'gemini-veo:gemini-omni-1.1-flash');
  assert.equal(calls.filter((u) => u.startsWith(URL_IA)).length, 2);
  assert.ok(calls.some((u) => u.includes('generativelanguage.googleapis.com')));

  // Timeout: pasado el tope no se consulta y se pide respaldo.
  calls.length = 0;
  const viejo = Date.now() - (TOPE_IA_PRIVADA_MS + GRACIA_TOPE_IA_MS + 5000);
  const arranqueViejo = await iniciarClipIaPrivada({
    prompt: PROMPT,
    sub: 'legacy-open',
    env: envIa,
    ahoraMs: viejo,
    fetchImpl: async () => respuestaJson({ trabajo_id: 'job-lento', estado: 'en_proceso' }),
  });
  globalThis.fetch = async () => {
    throw new Error('timeout no debe consultar');
  };
  const vencido = await consultarClipIaPrivada({
    trabajoId: arranqueViejo.trabajo_id,
    iniciadoEn: arranqueViejo.iniciado_en,
    sello: arranqueViejo.sello,
    env: envIa,
    ahoraMs: Date.now(),
  });
  assert.equal(vencido.accion, 'respaldo');
  assert.equal(vencido.motivo, 'timeout');

  const enProcesoTarde = await consultarClipIaPrivada({
    trabajoId: arranqueViejo.trabajo_id,
    iniciadoEn: Date.now() - TOPE_IA_PRIVADA_MS,
    sello: arranqueViejo.sello,
    env: envIa,
    ahoraMs: Date.now(),
    fetchImpl: async () => respuestaJson({ estado: 'en_proceso' }),
  });
  // El sello se firmó con el iniciado_en original, no con uno reciente.
  assert.equal(enProcesoTarde.accion, 'rechazo');

  const iniciadoTope = Date.now() - TOPE_IA_PRIVADA_MS;
  const selloTope = (await iniciarClipIaPrivada({
    prompt: PROMPT,
    sub: 'legacy-open',
    env: envIa,
    ahoraMs: iniciadoTope,
    fetchImpl: async () => respuestaJson({ trabajo_id: 'job-tope', estado: 'en_proceso' }),
  })).sello;
  const tope = await consultarClipIaPrivada({
    trabajoId: 'job-tope',
    iniciadoEn: iniciadoTope,
    sello: selloTope,
    env: envIa,
    ahoraMs: Date.now(),
    fetchImpl: async (url) => {
      assert.equal(String(url), `${URL_IA}/v1/clip/job-tope`);
      return respuestaJson({ estado: 'en_proceso' });
    },
  });
  assert.equal(tope.accion, 'respaldo');
  assert.equal(tope.motivo, 'timeout');

  // Solo texto: se crea la imagen y se manda. Wan no recibe un POST sin foto.
  calls.length = 0;
  cuerpoIa = null;
  const foto = Buffer.alloc(5000, 4).toString('base64');
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    calls.push(u);
    if (u.includes(':generateContent')) {
      return respuestaJson({
        candidates: [{
          content: {
            parts: [{ inlineData: { mimeType: 'image/jpeg', data: foto } }],
          },
        }],
      });
    }
    if (u === `${URL_IA}/v1/clip` && opts.method === 'POST') {
      cuerpoIa = JSON.parse(opts.body || '{}');
      return respuestaJson({ trabajo_id: 'job-texto', estado: 'en_proceso' });
    }
    throw new Error(`no debe llamar ${u}`);
  };
  const soloTexto = await invocarClip({ prompt: PROMPT, duracionSeg: 8 });
  assert.equal(soloTexto.result?.pendiente, true);
  assert.equal(soloTexto.result?.trabajo_id, 'job-texto');
  assert.equal(Object.hasOwn(cuerpoIa, 'movimiento_camara'), false);
  assert.equal(Object.hasOwn(cuerpoIa, 'imagen_base64'), true);
  assert.match(cuerpoIa.imagen_base64, /^data:image\/jpeg;base64,/);
  assert.ok(calls[0].includes(':generateContent'));
  assert.equal(calls.at(-1), `${URL_IA}/v1/clip`);
  assert.equal(calls.some((u) => u.includes('/interactions')), false);

  // Si no hay imagen, no se llama a Wan (respondería usar_respaldo al instante).
  calls.length = 0;
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    calls.push(u);
    if (u.startsWith(URL_IA)) throw new Error('Wan no debe recibir un POST sin imagen');
    if (u.includes('/v1beta/interactions') && opts.method === 'POST') return geminiListo();
    return respuestaJson({ error: { message: 'sin imagen' } }, 500);
  };
  const sinFoto = await invocarClip({ prompt: PROMPT, duracionSeg: 8 });
  assert.equal(sinFoto.result?.fuente, 'gemini-veo:gemini-omni-1.1-flash');
  assert.equal(calls.some((u) => u.startsWith(URL_IA)), false);
  assert.ok(sinFoto.events.some((e) => e.registro?.paso === 'placa_ia' && e.registro?.ok === false));

  // El aviso nombra a cada proveedor, incluida la IA privada y Gemini.
  calls.length = 0;
  globalThis.fetch = async (url) => {
    const u = String(url);
    calls.push(u);
    return respuestaJson({
      usar_respaldo: true,
      error: { message: 'unavailable' },
      detail: 'Exhausted balance. User is locked.',
      err_code: 'CreditInsufficient',
      credits: 0,
      state: 'failed',
    }, u.startsWith(URL_IA) ? 200 : 403);
  };
  const honesto = await invocarClip({
    prompt: PROMPT,
    duracionSeg: 8,
    imagen_base64: PLACA,
    mime: 'image/jpeg',
  });
  assert.equal(honesto.result?.tipo, 'cinematico');
  const aviso = honesto.result?.aviso || '';
  assert.match(aviso, /IA privada/);
  assert.match(aviso, /Gemini \(gemini-omni-1\.1-flash\)/);
  assert.match(aviso, /Vidu: sin crédito/);
  assert.match(aviso, /Fal: sin crédito/);
  assert.ok(aviso.indexOf('IA privada') < aviso.indexOf('Gemini'));
  assert.ok(aviso.indexOf('Gemini') < aviso.indexOf('Vidu'));
  assert.ok(aviso.indexOf('Vidu') < aviso.indexOf('Fal'));
  assert.equal(/espera a Gemini/.test(aviso), false);
  const unitario = avisoHonestoClip([
    'ia-privada usar_respaldo',
    'gemini-veo:gemini-omni-1.1-flash timeout_operacion',
    'vidu-i2v CreditInsufficient',
    'fal-i2v Exhausted balance',
  ], 8);
  assert.match(unitario, /menos de 30 s/);

  // Variables ausentes: ni un fetch a la IA privada; Gemini sigue primero.
  delete process.env.IA_PRIVADA_URL;
  delete process.env.IA_PRIVADA_CLAVE;
  calls.length = 0;
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    calls.push(u);
    if (u.startsWith(URL_IA) || u.includes('modal.run')) throw new Error(`IA privada no configurada: ${u}`);
    if (u.includes('/v1beta/interactions') && opts.method === 'POST') return geminiListo();
    throw new Error(`fetch inesperado ${u}`);
  };
  const ausente = await invocarClip({ prompt: PROMPT, duracionSeg: 8, imagen_base64: PLACA });
  assert.equal(ausente.result?.success, true);
  assert.equal(ausente.result?.fuente, 'gemini-veo:gemini-omni-1.1-flash');
  assert.equal(ausente.result?.pendiente, undefined);
  assert.equal(calls.some((u) => u.startsWith(URL_IA) || u.includes('modal.run')), false);
  assert.ok(calls[0].includes('generativelanguage.googleapis.com'));

  for (const linea of logs) sinClave(linea);
  console.log = originalLog;
  console.warn = originalWarn;
  console.log('test_estudio_clip_ia_privada: ok');
} finally {
  console.log = originalLog;
  console.warn = originalWarn;
  globalThis.fetch = originalFetch;
  for (const key of Object.keys(process.env)) {
    if (!(key in envSnap)) delete process.env[key];
  }
  Object.assign(process.env, envSnap);
}
