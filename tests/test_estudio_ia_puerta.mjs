import assert from 'node:assert/strict';

const envSnap = { ...process.env };
delete process.env.IA_PRIVADA_CLAVE;
delete process.env.IA_PRIVADA_VOZ_URL;
delete process.env.IA_PRIVADA_MUSICA_URL;
delete process.env.IA_PRIVADA_DIRECTOR_URL;
delete process.env.ECOSISTEMA_SESSION_SECRET;
delete process.env.RAILWAY_INTERNAL_SECRET;

const {
  ARRANQUE_FRIO_MS,
  URLS_MODAL_DEFECTO,
  urlClaseIa,
  origenClaseIa,
  cuerpoPuerta,
  iniciarTrabajoIa,
  consultarTrabajoIa,
  mensajeIaClaro,
  RUTAS_IA,
  CONSULTA_RECUPERACION_MS,
} = await import('../netlify/functions/lib/estudio-ia-puerta.mjs');
const { enforceRateLimit } = await import('../netlify/functions/lib/railway-guard.mjs');
const { default: vozHandler } = await import('../netlify/functions/estudio-ia-voz.mjs');

const originalFetch = globalThis.fetch;
const timeoutOriginal = AbortSignal.timeout.bind(AbortSignal);
const esperasIa = [];
AbortSignal.timeout = (ms) => {
  esperasIa.push(ms);
  return timeoutOriginal(ms);
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}

try {
  assert.equal(URLS_MODAL_DEFECTO.voz, 'https://fcov75--ia-privada-estudio-voz-servir.us-east.modal.run');
  assert.equal(URLS_MODAL_DEFECTO.musica, 'https://fcov75--ia-privada-estudio-musica-servir.us-east.modal.run');
  assert.equal(URLS_MODAL_DEFECTO.director, 'https://fcov75--ia-privada-estudio-director-servir.us-east.modal.run');
  assert.equal(urlClaseIa('voz', {}), URLS_MODAL_DEFECTO.voz);
  assert.equal(urlClaseIa('voz', { IA_PRIVADA_VOZ_URL: 'https://voz.example/puerta' }), 'https://voz.example/puerta');
  assert.equal(urlClaseIa('voz', { IA_PRIVADA_VOZ_URL: 'http://inseguro.example' }), '');
  assert.equal(ARRANQUE_FRIO_MS, 25_000);
  assert.ok(ARRANQUE_FRIO_MS < 26_000);
  const soloEstudio = { IA_PRIVADA_URL: 'https://estudio.example/h100' };
  assert.equal(urlClaseIa('voz', soloEstudio), URLS_MODAL_DEFECTO.voz);
  assert.equal(urlClaseIa('musica', soloEstudio), URLS_MODAL_DEFECTO.musica);
  assert.equal(urlClaseIa('director', soloEstudio), URLS_MODAL_DEFECTO.director);
  assert.equal(origenClaseIa('voz', soloEstudio), 'defecto');
  assert.equal(origenClaseIa('musica', soloEstudio), 'defecto');
  assert.equal(origenClaseIa('director', soloEstudio), 'defecto');
  assert.equal(urlClaseIa('voz', {
    IA_PRIVADA_VOZ_URL: 'http://inseguro.example',
    IA_PRIVADA_URL: 'https://estudio.example/h100',
  }), '');
  assert.equal(origenClaseIa('musica', { IA_PRIVADA_MUSICA_URL: 'https://musica.example/propia' }), 'IA_PRIVADA_MUSICA_URL');

  const vozDefecto = cuerpoPuerta('voz', { texto: 'Hola, soy AllDiamante.' });
  assert.equal(vozDefecto.voz, 'mujer-calida');
  assert.equal(vozDefecto.emocion, 'neutral');
  assert.equal(vozDefecto.velocidad, undefined);
  assert.equal(vozDefecto.idioma, 'es');
  const vozElegida = cuerpoPuerta('voz', {
    texto: 'Hoy hablamos con calma.',
    voz: 'hombre-grave',
    emocion: 'inspirador',
    velocidad: 0.9,
    formato: 'mp3',
  });
  assert.equal(vozElegida.voz, 'hombre-grave');
  assert.equal(vozElegida.emocion, 'inspirador');
  assert.equal(vozElegida.velocidad, 0.9);
  assert.equal(vozElegida.formato, 'mp3');
  assert.equal(cuerpoPuerta('voz', { texto: 'Hola', voz: 'es-mx' }).voz, 'mujer-calida');
  assert.equal(cuerpoPuerta('voz', { texto: 'Hola', voz: 'hombre' }).voz, 'hombre-grave');
  assert.equal(cuerpoPuerta('voz', { texto: 'Hola', voz: 'femenina' }).voz, 'mujer-calida');
  assert.equal(cuerpoPuerta('voz', { texto: 'Hola', voz: 'voz-inventada' }).voz, 'mujer-calida');
  assert.equal(cuerpoPuerta('voz', { texto: 'Hola', voz: 'niño' }).voz, 'nino');
  assert.equal(cuerpoPuerta('voz', { texto: 'Hola', voz: 'niña' }).voz, 'nina');
  assert.equal(cuerpoPuerta('voz', { texto: 'Hola', voz: 'abuelo' }).voz, 'anciano');
  assert.equal(cuerpoPuerta('voz', { texto: 'Hola', voz: 'mayor-mujer' }).voz, 'anciana');
  assert.equal(cuerpoPuerta('voz', { texto: 'Hola', emocion: 'cálido' }).emocion, 'calido');
  assert.equal(cuerpoPuerta('voz', { texto: 'Hola', emocion: 'alegre' }).emocion, 'entusiasta');
  assert.equal(cuerpoPuerta('voz', { texto: 'Hola', emocion: 'desconocida' }).emocion, 'neutral');
  assert.equal(cuerpoPuerta('voz', { texto: 'Hola', velocidad: 0.2 }).velocidad, 0.75);
  assert.equal(cuerpoPuerta('voz', { texto: 'Hola', velocidad: 9 }).velocidad, 1.35);
  const avatarVoz = cuerpoPuerta('avatar', {
    texto: 'Hola',
    imagen_base64: 'C'.repeat(80),
    voz: 'mujer-serena',
    emocion: 'sereno',
    velocidad: 1.1,
  });
  assert.equal(avatarVoz.voz, 'mujer-serena');
  assert.equal(avatarVoz.emocion, 'sereno');
  assert.equal(avatarVoz.velocidad, 1.1);
  assert.equal(avatarVoz.expresividad, 0.85);
  assert.equal(avatarVoz.movimiento_cabeza, 0.7);
  const avatarDefecto = cuerpoPuerta('avatar', { texto: 'Hola', imagen_base64: 'C'.repeat(80) });
  assert.equal(avatarDefecto.voz, 'mujer-calida');
  assert.equal(avatarDefecto.emocion, 'neutral');
  assert.equal(avatarDefecto.velocidad, 1);
  assert.equal(avatarDefecto.expresividad, 0.85);
  assert.equal(avatarDefecto.movimiento_cabeza, 0.7);
  const avatarNino = cuerpoPuerta('avatar', {
    texto: 'Hola',
    imagen_base64: 'C'.repeat(80),
    voz: 'nino',
    emocion: 'entusiasta',
    expresividad: 1.8,
    movimiento_cabeza: -3,
  });
  assert.equal(avatarNino.voz, 'nino');
  assert.equal(avatarNino.expresividad, 1);
  assert.equal(avatarNino.movimiento_cabeza, 0);
  const avatarAudio = cuerpoPuerta('avatar', {
    imagen_base64: 'C'.repeat(80),
    audio_base64: 'D'.repeat(80),
    voz: 'anciano',
    emocion: 'serio',
    velocidad: 0.8,
    expresividad: 0.4,
    movimiento_cabeza: 0.2,
  });
  assert.equal(avatarAudio.audio_base64, 'D'.repeat(80));
  assert.equal(avatarAudio.voz, undefined);
  assert.equal(avatarAudio.emocion, undefined);
  assert.equal(avatarAudio.velocidad, undefined);
  assert.equal(avatarAudio.expresividad, 0.4);
  assert.equal(avatarAudio.movimiento_cabeza, 0.2);

  const letra = cuerpoPuerta('letra', { tema: 'un anillo', estilo: 'balada', duracion_s: 30 });
  assert.equal(letra.tema, 'un anillo');
  assert.equal(letra.idioma, 'es');
  const director = cuerpoPuerta('director', {
    tema: 'un anillo que vuelve',
    tipo: 'anuncio',
    duracion_s: 30,
    formato: '9:16',
    marca: 'Casa',
    producto: 'anillo',
    personajes: [{ nombre: 'Ana', voz: 'es-mx' }],
  });
  assert.equal(director.tipo, 'anuncio');
  assert.equal(director.personajes[0].nombre, 'Ana');
  assert.equal(cuerpoPuerta('director', { tema: 'x', tipo: 'anuncio', duracion_s: 10, formato: '9:16' }).error.includes('30'), true);

  assert.match(mensajeIaClaro(0, {}, 'director'), /no puede usar la IA|inténtalo más tarde/i);

  const cuota = await enforceRateLimit({ sub: 'user-1', tier: 'free' }, 'estudio_ia_director');
  assert.equal(cuota.ok, false);
  assert.match(cuota.error, /Premium/);

  process.env.IA_PRIVADA_CLAVE = 'CLAVE!SECRETA!NO!LOG';
  assert.match(mensajeIaClaro(404, {}, 'voz'), /no está disponible/);
  assert.match(mensajeIaClaro(200, {
    motivo: 'Traceback (most recent call last):\n  File "/usr/lib/python3.11/site-packages/torch/storage.py"\nUntypedStorage 100%|██████████| 8/8',
  }, 'voz', 'avatar'), /foto frontal clara/);
  assert.match(mensajeIaClaro(200, { motivo: 'unknown format: 65534' }, 'musica', 'partituras'), /WAV estándar o un MP3/);
  assert.equal(mensajeIaClaro(200, { motivo: 'modelo apagado' }, 'voz', 'voz'), 'modelo apagado');
  let visto = null;
  globalThis.fetch = async (url, opts = {}) => {
    visto = { url: String(url), auth: opts.headers.Authorization, body: JSON.parse(opts.body) };
    return json({ ok: true, trabajo_id: 'abc123', estado: 'en_proceso' });
  };
  const arranque = await iniciarTrabajoIa('voz', {
    texto: 'Hola, soy AllDiamante.',
    formato: 'mp3',
    voz: 'hombre-joven',
    emocion: 'entusiasta',
    velocidad: 1.2,
  });
  assert.equal(arranque.pendiente, true);
  assert.equal(arranque.clase, 'voz');
  assert.equal(visto.url, `${URLS_MODAL_DEFECTO.voz}/v1/voz`);
  assert.equal(esperasIa.at(-1), ARRANQUE_FRIO_MS);
  assert.equal(visto.auth, 'Bearer CLAVE!SECRETA!NO!LOG');
  assert.equal(visto.body.texto, 'Hola, soy AllDiamante.');
  assert.equal(visto.body.formato, 'mp3');
  assert.equal(visto.body.voz, 'hombre-joven');
  assert.equal(visto.body.emocion, 'entusiasta');
  assert.equal(visto.body.velocidad, 1.2);
  assert.equal(visto.body.voz === 'es-mx', false);
  assert.equal(JSON.stringify(arranque).includes('CLAVE!SECRETA'), false);

  globalThis.fetch = async (url) => {
    assert.match(String(url), /\/v1\/voz\/abc123$/);
    return json({
      estado: 'listo',
      audio_base64: 'A'.repeat(1200),
      mime: 'audio/mpeg',
      trabajo_id: 'abc123',
    });
  };
  const listo = await consultarTrabajoIa({
    clase: 'voz',
    ruta: 'voz',
    trabajoId: arranque.trabajo_id,
    iniciadoEn: arranque.iniciado_en,
    sello: arranque.sello,
  });
  assert.equal(listo.estado, 'listo');
  assert.equal(listo.audio_base64.length, 1200);
  assert.equal(esperasIa.at(-1), 20_000);

  globalThis.fetch = async () => json({ estado: 'fallo', motivo: 'modelo apagado', ok: false });
  const fallo = await consultarTrabajoIa({
    clase: 'voz',
    ruta: 'voz',
    trabajoId: arranque.trabajo_id,
    iniciadoEn: arranque.iniciado_en,
    sello: arranque.sello,
  });
  assert.equal(fallo.estado, 'fallo');
  assert.match(fallo.error, /modelo apagado/);
  assert.equal(fallo.error.includes('CLAVE!SECRETA'), false);

  globalThis.fetch = async () => json({
    estado: 'fallo',
    motivo: 'UserWarning: TypedStorage is deprecated. Use UntypedStorage. 0%| | 0/4 [00:00<?, ?it/s]',
    ok: false,
  });
  const falloTecnico = await consultarTrabajoIa({
    clase: 'voz',
    ruta: 'voz',
    trabajoId: arranque.trabajo_id,
    iniciadoEn: arranque.iniciado_en,
    sello: arranque.sello,
  });
  assert.equal(falloTecnico.estado, 'fallo');
  assert.equal(/UntypedStorage|0%\|/.test(falloTecnico.error), false);
  assert.match(falloTecnico.error, /WAV o un MP3|no pudo completar|Vuelve a intentar/i);

  globalThis.fetch = async () => json({ ok: true, trabajo_id: 'avatar1', estado: 'en_proceso' });
  const avatar = await iniciarTrabajoIa('avatar', {
    texto: 'Hola',
    imagen_base64: 'C'.repeat(80),
  });
  globalThis.fetch = async () => json({
    estado: 'listo',
    video_base64: 'B'.repeat(4_000_001),
    mime: 'video/mp4',
  });
  const enorme = await consultarTrabajoIa({
    clase: 'voz',
    ruta: 'avatar',
    trabajoId: avatar.trabajo_id,
    iniciadoEn: avatar.iniciado_en,
    sello: avatar.sello,
  });
  assert.match(enorme.error, /demasiado grande|no se pudo guardar/);

  globalThis.fetch = async () => json({ ok: true, trabajo_id: 'voz1234', estado: 'en_proceso' });
  const response = await vozHandler(new Request('http://localhost/.netlify/functions/estudio-ia-voz', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ruta: 'voz', texto: 'Hola' }),
  }));
  const payload = await response.json();
  assert.equal(payload.pendiente, true);
  assert.equal(JSON.stringify(payload).includes('CLAVE!SECRETA'), false);

  assert.equal(RUTAS_IA.director.topeMs, 45 * 60 * 1000);
  assert.ok(CONSULTA_RECUPERACION_MS >= 60 * 60 * 1000);
  globalThis.fetch = async () => json({ ok: true, trabajo_id: 'dirlate1', estado: 'en_proceso' });
  const dirArranque = await iniciarTrabajoIa('director', {
    tema: 'Nora descubre el engaño',
    tipo: 'minidrama',
    duracion_s: 30,
    formato: '9:16',
  });
  assert.equal(dirArranque.tope_ms, 45 * 60 * 1000);
  globalThis.fetch = async () => json({
    estado: 'en_proceso',
    etapa: 'clips',
    detalle: 'clip 2 de 4',
    hechas: 5,
    total: 12,
    etapas: [{ id: 'clips', estado: 'en_proceso', detalle: 'Wan2.2' }],
  });
  const avance = await consultarTrabajoIa({
    clase: 'director',
    ruta: 'director',
    trabajoId: dirArranque.trabajo_id,
    iniciadoEn: dirArranque.iniciado_en,
    sello: dirArranque.sello,
  });
  assert.equal(avance.estado, 'en_proceso');
  assert.equal(avance.detalle, 'clip 2 de 4');
  assert.equal(avance.etapas[0].detalle, 'Wan2.2');

  globalThis.fetch = async () => json({
    estado: 'listo',
    video_base64: 'C'.repeat(80),
    mime: 'video/mp4',
    etapas: [{ id: 'montaje', estado: 'listo' }],
  });
  const tarde = await consultarTrabajoIa({
    clase: 'director',
    ruta: 'director',
    trabajoId: dirArranque.trabajo_id,
    iniciadoEn: dirArranque.iniciado_en,
    sello: dirArranque.sello,
    ahoraMs: dirArranque.iniciado_en + RUTAS_IA.director.topeMs + 5 * 60 * 1000,
  });
  assert.equal(tarde.estado, 'listo');
  assert.equal(tarde.video_base64.length, 80);

  globalThis.fetch = async () => json({ estado: 'en_proceso', etapa: 'clips' });
  const vencido = await consultarTrabajoIa({
    clase: 'director',
    ruta: 'director',
    trabajoId: dirArranque.trabajo_id,
    iniciadoEn: dirArranque.iniciado_en,
    sello: dirArranque.sello,
    ahoraMs: dirArranque.iniciado_en + RUTAS_IA.director.topeMs + 1000,
  });
  assert.equal(vencido.estado, 'fallo');
  assert.match(vencido.error, /tardó demasiado/);

  console.log('test_estudio_ia_puerta: ok');
} finally {
  AbortSignal.timeout = timeoutOriginal;
  globalThis.fetch = originalFetch;
  for (const key of Object.keys(process.env)) {
    if (!(key in envSnap)) delete process.env[key];
  }
  Object.assign(process.env, envSnap);
}
