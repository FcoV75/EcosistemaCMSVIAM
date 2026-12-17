/**
 * IA privada del Estudio (Modal), primer proveedor de Video Diamante.
 * El clip tarda ~60–100 s y Netlify corta el streaming ~60 s, así que
 * aquí solo se encola (POST) o se consulta (GET). La clave no sale de
 * este módulo: no se registra, no va en la respuesta y no va al navegador.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { getStore } from '@netlify/blobs';

export const PASO_IA_PRIVADA = 'ia-privada';
/** Wan entrega 121 cuadros a 24 fps: unos 5 s. No se estira ni se encadena. */
export const DURACION_NATIVA_IA_S = 5;

export function duracionVisibleIa(segundos) {
  const n = Number(segundos);
  if (!Number.isFinite(n) || n <= 0) return DURACION_NATIVA_IA_S;
  return Math.round(n * 10) / 10;
}

export function avisoDuracionIa(realSeg, pedidoSeg) {
  const real = duracionVisibleIa(realSeg);
  const cuadros = Math.abs(real - DURACION_NATIVA_IA_S) < 0.6 ? ' (121 cuadros a 24 fps)' : '';
  let texto = `La IA privada filmó ${real} s${cuadros}.`;
  const pedido = Number(pedidoSeg);
  if (Number.isFinite(pedido) && pedido - real >= 1) {
    texto += ` Pediste ${pedido} s; no se alarga ni se encadena el clip para no inventar duración.`;
  }
  return texto;
}
/** Tope tras el cual el cliente sigue con Gemini y el resto de la cascada. */
export const TOPE_IA_PRIVADA_MS = 270_000;
/** Una consulta que cruzó el tope todavía puede recoger un clip ya listo. */
export const GRACIA_TOPE_IA_MS = 20_000;
/** Base64 por debajo de esto cabe en la respuesta de Netlify (~6 MB). */
export const MAX_VIDEO_BASE64_CHARS = 4_000_000;
const ARRANQUE_MS = 12_000;
const CONSULTA_MS = 8_000;
const STORE = 'estudio-ia-privada';

function claveDe(env) {
  return String(env?.IA_PRIVADA_CLAVE || '').trim();
}

export function redactarSecretoIa(texto, env = process.env) {
  const clave = claveDe(env);
  let out = String(texto || '');
  if (clave.length > 3) out = out.split(clave).join('[redactado]');
  return out.slice(0, 180);
}

/** Solo https, sin usuario ni query: la clave viaja en el header, nunca en la URL. */
export function normalizarUrlIa(raw) {
  const value = String(raw || '').trim();
  if (!value) return '';
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return '';
  }
  if (parsed.protocol !== 'https:') return '';
  if (parsed.username || parsed.password || parsed.search || parsed.hash) return '';
  const path = parsed.pathname.replace(/\/+$/, '');
  return `${parsed.origin}${path}`;
}

function cfgIa(env = process.env) {
  const url = normalizarUrlIa(env?.IA_PRIVADA_URL);
  const clave = claveDe(env);
  return { configurada: !!(url && clave), url, clave };
}

/** Sin la clave: ese valor no sale de este archivo. */
export function iaPrivadaConfigurada(env = process.env) {
  const cfg = cfgIa(env);
  return { configurada: cfg.configurada, url: cfg.url };
}

export function trabajoIdValido(id) {
  return /^[A-Za-z0-9_-]{1,80}$/.test(String(id || ''));
}

export function imagenParaIaPrivada(raw, mime = 'image/jpeg') {
  const s = String(raw || '').trim();
  if (s.length < 40) return '';
  if (s.length > MAX_VIDEO_BASE64_CHARS) return '';
  if (s.startsWith('data:')) return s;
  const tipo = String(mime || 'image/jpeg').split(';')[0] || 'image/jpeg';
  if (!/^[\w.+-]+\/[\w.+-]+$/.test(tipo)) return '';
  return `data:${tipo};base64,${s}`;
}

function mac(mensaje, env) {
  const clave = claveDe(env);
  if (!clave) return '';
  return createHmac('sha256', clave).update(String(mensaje)).digest('base64url');
}

function firmasIguales(a, b) {
  const left = Buffer.from(String(a || ''));
  const right = Buffer.from(String(b || ''));
  if (!left.length || left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function firmarSelloIa(trabajoId, iniciadoEn, env = process.env) {
  return mac(`sello|${trabajoId}|${Number(iniciadoEn)}`, env);
}

export function selloIaValido(trabajoId, iniciadoEn, sello, env = process.env) {
  if (!trabajoIdValido(trabajoId)) return false;
  const iniciado = Number(iniciadoEn);
  if (!Number.isSafeInteger(iniciado)) return false;
  return firmasIguales(firmarSelloIa(trabajoId, iniciado, env), sello);
}

export function firmarContinuacionIa(trabajoId, exp, sub, env = process.env) {
  return mac(`cont|${trabajoId}|${Number(exp)}|${sub || ''}`, env);
}

export function continuacionIaValida(body, sub, env = process.env, ahora = Date.now()) {
  const id = String(body?.trabajo_id || '');
  const exp = Number(body?.continuacion_exp);
  if (!trabajoIdValido(id) || !Number.isSafeInteger(exp) || exp < ahora) return false;
  return firmasIguales(firmarContinuacionIa(id, exp, sub || '', env), body?.continuacion);
}

export function firmarDescargaIa(trabajoId, exp, env = process.env) {
  return mac(`dl|${trabajoId}|${Number(exp)}`, env);
}

export function descargaIaValida(trabajoId, exp, firma, env = process.env, ahora = Date.now()) {
  const vence = Number(exp);
  if (!trabajoIdValido(trabajoId) || !Number.isSafeInteger(vence) || vence < ahora) return false;
  return firmasIguales(firmarDescargaIa(trabajoId, vence, env), firma);
}

function storeIa() {
  return getStore(STORE);
}

/** Una continuación válida solo exime la cuota una vez. Sin Blobs, el HMAC y la caducidad bastan. */
export async function reclamarContinuacionIa(body, sub, env = process.env, storeImpl) {
  if (!continuacionIaValida(body, sub, env)) return false;
  try {
    const store = storeImpl || storeIa();
    const written = await store.set(`cont:${body.trabajo_id}`, '1', {
      onlyIfNew: true,
      metadata: { exp: Number(body.continuacion_exp) },
    });
    return written?.modified !== false;
  } catch (err) {
    console.warn('[ia-privada] continuacion sin almacen', err?.name || 'error');
    return true;
  }
}

function videoDePayload(data, maxChars = MAX_VIDEO_BASE64_CHARS) {
  let b64 = String(data?.video_base64 || '').trim();
  let mime = String(data?.mime || 'video/mp4').split(';')[0] || 'video/mp4';
  if (b64.startsWith('data:')) {
    const match = b64.match(/^data:([^;,]+);base64,([\s\S]+)$/);
    if (!match) return null;
    mime = match[1] || mime;
    b64 = match[2];
  }
  if (b64.length < 1000 || !mime.startsWith('video/')) return null;
  const duracion = Number(data?.duracion_s ?? data?.duracionSeg);
  return {
    video_base64: b64,
    mime,
    duracionSeg: Number.isFinite(duracion) && duracion > 0 ? duracion : undefined,
    demasiadoGrande: b64.length > maxChars,
  };
}

async function guardarVideoGrande(trabajoId, video, env, storeImpl) {
  const store = storeImpl || storeIa();
  const exp = Date.now() + 15 * 60 * 1000;
  const bytes = Buffer.from(video.video_base64, 'base64');
  await store.set(`video:${trabajoId}`, bytes, {
    metadata: { mime: video.mime, exp },
  });
  const firma = firmarDescargaIa(trabajoId, exp, env);
  return `/.netlify/functions/estudio-clip-ia?descarga=${encodeURIComponent(trabajoId)}&exp=${exp}&firma=${encodeURIComponent(firma)}`;
}

export async function leerVideoIa(trabajoId, storeImpl, ahora = Date.now()) {
  const store = storeImpl || storeIa();
  const got = await store.getWithMetadata(`video:${trabajoId}`, { type: 'arrayBuffer' });
  if (!got?.data) return null;
  const exp = Number(got.metadata?.exp || 0);
  if (exp && ahora > exp) return null;
  const mime = String(got.metadata?.mime || 'video/mp4');
  return { buffer: got.data, mime: mime.startsWith('video/') ? mime : 'video/mp4' };
}

function entregaVideo(video, extra = {}) {
  const out = {
    accion: 'video',
    fuente: 'ia-privada',
    mime: video.mime,
    ...extra,
  };
  if (video.duracionSeg) out.duracionSeg = video.duracionSeg;
  if (video.video_url) out.video_url = video.video_url;
  else out.video_base64 = video.video_base64;
  return out;
}

export async function empaquetarVideoIa(data, { trabajoId, env, storeImpl, maxChars = MAX_VIDEO_BASE64_CHARS } = {}) {
  const video = videoDePayload(data, maxChars);
  if (!video) return { accion: 'respaldo', motivo: 'sin_video' };
  if (!video.demasiadoGrande) return entregaVideo(video);
  try {
    const videoUrl = await guardarVideoGrande(trabajoId, video, env, storeImpl);
    return entregaVideo({ ...video, video_base64: undefined, video_url: videoUrl });
  } catch (err) {
    console.warn('[ia-privada] video grande sin almacen', err?.name || 'error');
    return { accion: 'respaldo', motivo: 'video_demasiado_grande' };
  }
}

export function interpretarArranqueIa(status, data) {
  if (data?.usar_respaldo === true || data?.estado === 'fallo') {
    return { accion: 'respaldo', motivo: data?.estado === 'fallo' ? 'fallo' : 'usar_respaldo' };
  }
  if (status !== 200) return { accion: 'respaldo', motivo: 'http' };
  const id = String(data?.trabajo_id || '').trim();
  if (!trabajoIdValido(id)) return { accion: 'respaldo', motivo: 'sin_trabajo' };
  if (data?.estado === 'listo') return { accion: 'video', trabajo_id: id };
  return { accion: 'pendiente', trabajo_id: id };
}

export function interpretarEstadoIa(status, data, { edadMs, topeMs = TOPE_IA_PRIVADA_MS } = {}) {
  const edad = Number(edadMs) || 0;
  if (data?.usar_respaldo === true || data?.estado === 'fallo') {
    return { accion: 'respaldo', motivo: 'fallo' };
  }
  if (status === 200 && data?.estado === 'listo') return { accion: 'video' };
  if (edad >= topeMs) return { accion: 'respaldo', motivo: 'timeout' };
  return { accion: 'esperar' };
}

function credenciales(cfg) {
  return {
    Authorization: `Bearer ${cfg.clave}`,
    Accept: 'application/json',
  };
}

export async function iniciarClipIaPrivada({
  prompt,
  imagenBase64 = '',
  mime = 'image/jpeg',
  sub = '',
  fetchImpl = globalThis.fetch,
  env = process.env,
  ahoraMs = Date.now(),
  storeImpl,
} = {}) {
  const cfg = cfgIa(env);
  if (!cfg.configurada) return { accion: 'respaldo', motivo: 'sin_config' };
  const texto = String(prompt || '').trim().slice(0, 1800);
  if (!texto) return { accion: 'respaldo', motivo: 'sin_prompt' };

  const payload = { prompt: texto };
  const imagen = imagenParaIaPrivada(imagenBase64, mime);
  if (imagen) payload.imagen_base64 = imagen;

  let status = 0;
  let data = {};
  try {
    const respuesta = await fetchImpl(`${cfg.url}/v1/clip`, {
      method: 'POST',
      headers: {
        ...credenciales(cfg),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(ARRANQUE_MS),
    });
    status = respuesta.status;
    data = await respuesta.json().catch(() => ({}));
  } catch (err) {
    console.warn('[ia-privada] arranque', err?.name || 'error');
    return { accion: 'respaldo', motivo: err?.name === 'TimeoutError' ? 'timeout' : 'red' };
  }

  const decision = interpretarArranqueIa(status, data);
  console.log(`[ia-privada] arranque status=${status} accion=${decision.accion} trabajo=${decision.trabajo_id || '-'}`);
  if (decision.accion === 'respaldo') return decision;

  const iniciadoEn = ahoraMs;
  const continuacionExp = iniciadoEn + TOPE_IA_PRIVADA_MS + 60_000;
  const comun = {
    trabajo_id: decision.trabajo_id,
    iniciado_en: iniciadoEn,
    tope_ms: TOPE_IA_PRIVADA_MS,
    sello: firmarSelloIa(decision.trabajo_id, iniciadoEn, env),
    continuacion: firmarContinuacionIa(decision.trabajo_id, continuacionExp, sub, env),
    continuacion_exp: continuacionExp,
  };
  if (decision.accion === 'video') {
    const video = await empaquetarVideoIa(data, { trabajoId: decision.trabajo_id, env, storeImpl });
    if (video.accion !== 'video') return video;
    return { ...video, ...comun };
  }
  return { accion: 'pendiente', ...comun };
}

export async function consultarClipIaPrivada({
  trabajoId,
  iniciadoEn,
  sello,
  fetchImpl = globalThis.fetch,
  env = process.env,
  ahoraMs = Date.now(),
  storeImpl,
} = {}) {
  if (!selloIaValido(trabajoId, iniciadoEn, sello, env)) {
    return { accion: 'rechazo', motivo: 'sello' };
  }
  const cfg = cfgIa(env);
  if (!cfg.configurada) return { accion: 'respaldo', motivo: 'sin_config' };

  const edad = ahoraMs - Number(iniciadoEn);
  if (edad >= TOPE_IA_PRIVADA_MS + GRACIA_TOPE_IA_MS) {
    return { accion: 'respaldo', motivo: 'timeout' };
  }

  let status = 0;
  let data = {};
  try {
    const respuesta = await fetchImpl(`${cfg.url}/v1/clip/${encodeURIComponent(trabajoId)}`, {
      method: 'GET',
      headers: credenciales(cfg),
      signal: AbortSignal.timeout(CONSULTA_MS),
    });
    status = respuesta.status;
    data = await respuesta.json().catch(() => ({}));
  } catch (err) {
    console.warn('[ia-privada] consulta', err?.name || 'error');
    if (edad >= TOPE_IA_PRIVADA_MS) return { accion: 'respaldo', motivo: 'timeout' };
    return { accion: 'esperar', motivo: 'red' };
  }

  const decision = interpretarEstadoIa(status, data, { edadMs: edad });
  console.log(`[ia-privada] consulta status=${status} accion=${decision.accion} trabajo=${trabajoId}`);
  if (decision.accion === 'video') {
    return empaquetarVideoIa(data, { trabajoId, env, storeImpl });
  }
  if (decision.accion === 'esperar') {
    return { accion: 'esperar', estado: 'en_proceso', trabajo_id: trabajoId };
  }
  return decision;
}
