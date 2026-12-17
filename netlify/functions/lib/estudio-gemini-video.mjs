/**
 * Gemini Omni (Interactions API) en segundo plano.
 * Netlify corta ~60 s; el POST solo encola y el navegador consulta el id.
 * La clave de Gemini no se registra ni sale al navegador.
 */
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { getStore } from '@netlify/blobs';
import {
  MAX_VIDEO_BASE64_CHARS,
  empaquetarVideoIa,
} from './estudio-ia-privada.mjs';

export const MODELO_VIDEO_GEMINI = 'gemini-omni-1.1-flash';
export const TOPE_GEMINI_MS = 270_000;
export const GRACIA_GEMINI_MS = 20_000;

const APAGADOS = new Set([
  'veo-2.0-generate-001',
  'veo-3.0-generate-001',
  'veo-3.0-fast-generate-001',
  'veo-3.0-generate-preview',
  'veo-3.0-fast-generate-preview',
  'veo-3.1-generate-preview',
  'veo-3.1-fast-generate-preview',
  'veo-3.1-lite-generate-preview',
  'gemini-omni-flash-preview',
]);

const EN_CURSO = new Set([
  '',
  'in_progress',
  'processing',
  'running',
  'queued',
  'pending',
  'requires_action',
]);

function claveGemini(env = process.env) {
  return String(env.GEMINI_API_KEY || '').trim();
}

function modelos(env = process.env) {
  return [
    env.GEMINI_VIDEO_MODEL,
    env.GEMINI_VEO_MODEL,
    MODELO_VIDEO_GEMINI,
  ].filter((m, i, arr) => m && !APAGADOS.has(m) && arr.indexOf(m) === i);
}

export function operacionGeminiValida(id) {
  return /^[A-Za-z0-9._~:-]{1,240}$/.test(String(id || ''));
}

function idSeguro(operacionId) {
  return createHash('sha256').update(String(operacionId)).digest('hex').slice(0, 32);
}

function mac(mensaje, env = process.env) {
  const clave = claveGemini(env);
  if (!clave) return '';
  return createHmac('sha256', clave).update(String(mensaje)).digest('base64url');
}

function firmasIguales(a, b) {
  const left = Buffer.from(String(a || ''));
  const right = Buffer.from(String(b || ''));
  if (!left.length || left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function firmarSelloGemini(operacionId, iniciadoEn, duracionSeg, env = process.env) {
  return mac(`sello|gemini|${operacionId}|${Number(iniciadoEn)}|${Number(duracionSeg)}`, env);
}

export function selloGeminiValido(operacionId, iniciadoEn, duracionSeg, sello, env = process.env) {
  if (!operacionGeminiValida(operacionId)) return false;
  const iniciado = Number(iniciadoEn);
  const dur = Number(duracionSeg);
  if (!Number.isSafeInteger(iniciado) || !Number.isFinite(dur)) return false;
  return firmasIguales(firmarSelloGemini(operacionId, iniciado, dur, env), sello);
}

export function firmarContinuacionGemini(operacionId, exp, sub, env = process.env) {
  return mac(`cont|gemini|${operacionId}|${Number(exp)}|${sub || ''}`, env);
}

export function continuacionGeminiValida(body, sub, env = process.env, ahora = Date.now()) {
  const id = String(body?.operacion_id || body?.trabajo_id || '');
  const exp = Number(body?.continuacion_exp);
  if (!operacionGeminiValida(id) || !Number.isSafeInteger(exp) || exp < ahora) return false;
  return firmasIguales(firmarContinuacionGemini(id, exp, sub || '', env), body?.continuacion);
}

export function firmarDescargaGemini(id, exp, env = process.env) {
  return mac(`gdl|${id}|${Number(exp)}`, env);
}

export function descargaGeminiValida(id, exp, firma, env = process.env, ahora = Date.now()) {
  const vence = Number(exp);
  if (!/^[a-f0-9]{32}$/.test(String(id || '')) || !Number.isSafeInteger(vence) || vence < ahora) return false;
  return firmasIguales(firmarDescargaGemini(id, vence, env), firma);
}

function limpiar(texto, env = process.env) {
  const clave = claveGemini(env);
  let out = String(texto || '');
  if (clave.length > 3) out = out.split(clave).join('[redactado]');
  return out.replace(/\s+/g, ' ').slice(0, 180);
}

function estadoDe(data) {
  return String(data?.status || data?.state || '').toLowerCase();
}

function partesVideo(data) {
  const found = [];
  const push = (part) => {
    if (!part || typeof part !== 'object') return;
    const type = String(part.type || '');
    const mime = String(part.mime_type || part.mimeType || '');
    if (type !== 'video' && !mime.startsWith('video/')) return;
    found.push(part);
  };
  if (data?.output_video && typeof data.output_video === 'object') {
    push({ type: 'video', ...data.output_video });
  }
  const steps = Array.isArray(data?.steps) ? data.steps : [];
  for (const step of steps) {
    const content = step?.content;
    const list = Array.isArray(content) ? content : (content ? [content] : []);
    for (const part of list) push(part);
  }
  return found;
}

function inlineDe(part) {
  const raw = part?.data || part?.bytesBase64Encoded || part?.bytesBase64encoded || '';
  if (typeof raw !== 'string' || raw.length < 1000) return null;
  return {
    video_base64: raw,
    mime: part.mime_type || part.mimeType || 'video/mp4',
  };
}

async function descargarUri(uri, apiKey, fetchImpl, timeoutMs = 20000) {
  if (!/^https?:\/\//i.test(String(uri || ''))) return null;
  const sep = uri.includes('?') ? '&' : '?';
  for (const url of [uri, `${uri}${sep}key=${apiKey}`]) {
    try {
      const r = await fetchImpl(url, {
        headers: { 'x-goog-api-key': apiKey },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!r.ok) continue;
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length < 1000) continue;
      return {
        video_base64: buf.toString('base64'),
        mime: r.headers.get('content-type') || 'video/mp4',
      };
    } catch {
      /* siguiente forma de descarga */
    }
  }
  return { error: 'no se pudo descargar el video' };
}

async function videoDeOperacion(data, apiKey, fetchImpl) {
  const partes = partesVideo(data);
  for (const part of partes) {
    const inline = inlineDe(part);
    if (inline) return inline;
  }
  const conUri = partes.find((part) => part.uri || part.url);
  const uri = conUri?.uri || conUri?.url;
  if (!uri) return null;
  const bajado = await descargarUri(uri, apiKey, fetchImpl);
  if (bajado?.video_base64) {
    return { video_base64: bajado.video_base64, mime: bajado.mime || 'video/mp4' };
  }
  return { error: bajado?.error || 'respuesta sin video' };
}

async function empaquetar(video, { operacionId, env, storeImpl, duracionSeg, maxChars = MAX_VIDEO_BASE64_CHARS }) {
  const packed = await empaquetarVideoIa({
    video_base64: video.video_base64,
    mime: video.mime,
    duracion_s: duracionSeg,
  }, {
    trabajoId: idSeguro(operacionId),
    env: { ...env, IA_PRIVADA_CLAVE: claveGemini(env), IA_PRIVADA_URL: 'https://gemini.local' },
    storeImpl,
    maxChars,
  });
  if (packed.accion !== 'video') return packed;
  if (packed.video_url) {
    const safe = idSeguro(operacionId);
    const exp = Date.now() + 15 * 60 * 1000;
    const firma = firmarDescargaGemini(safe, exp, env);
    return {
      accion: 'video',
      video_url: `/.netlify/functions/estudio-clip-ia?descarga=${encodeURIComponent(safe)}&exp=${exp}&firma=${encodeURIComponent(firma)}`,
      mime: packed.mime || video.mime,
      duracionSeg,
    };
  }
  return {
    accion: 'video',
    video_base64: packed.video_base64,
    mime: packed.mime || video.mime,
    duracionSeg,
  };
}

function ticket(operacionId, duracionSeg, sub, env, ahoraMs) {
  const continuacionExp = ahoraMs + TOPE_GEMINI_MS + 60_000;
  return {
    operacion_id: operacionId,
    iniciado_en: ahoraMs,
    tope_ms: TOPE_GEMINI_MS,
    duracionSeg,
    sello: firmarSelloGemini(operacionId, ahoraMs, duracionSeg, env),
    continuacion: firmarContinuacionGemini(operacionId, continuacionExp, sub, env),
    continuacion_exp: continuacionExp,
  };
}

export async function iniciarOperacionGemini({
  prompt,
  segundos = 8,
  sub = '',
  fetchImpl = globalThis.fetch,
  env = process.env,
  ahoraMs = Date.now(),
  storeImpl,
  maxWaitMs = 12000,
} = {}) {
  const apiKey = claveGemini(env);
  if (!apiKey) return { accion: 'respaldo', error: 'gemini-veo sin_config' };
  const dur = Math.max(3, Math.min(10, Math.round(Number(segundos) || 8)));
  const texto = String(prompt || '').trim().slice(0, 1800);
  if (!texto) return { accion: 'respaldo', error: 'gemini-veo sin_prompt' };

  let ultimo = 'gemini-veo sin_video';
  for (const model of modelos(env)) {
    let status = 0;
    let data = {};
    try {
      const r = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/interactions?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          input: `${texto}. Duration: ${dur} seconds. Real subject motion, continuous cinematic 16:9 video, not a still image, no slideshow, no text, no watermark.`,
          response_format: {
            type: 'video',
            aspect_ratio: '16:9',
            resolution: '720p',
            delivery: 'uri',
          },
          generation_config: {
            video_config: { task: 'text_to_video' },
          },
          background: true,
          store: true,
          stream: false,
        }),
        signal: AbortSignal.timeout(Math.min(12000, Math.max(4000, maxWaitMs))),
      });
      status = r.status;
      data = await r.json().catch(() => ({}));
    } catch (err) {
      console.warn('[gemini-video] arranque', err?.name || 'error');
      ultimo = `gemini-veo ${err?.name === 'TimeoutError' ? 'timeout' : 'red'}`;
      continue;
    }
    if (status !== 200) {
      console.warn('[gemini-video] arranque', model, status);
      ultimo = `gemini-veo ${limpiar(`HTTP ${status}`, env)}`;
      continue;
    }
    const id = String(data.id || '').trim();
    const estado = estadoDe(data);
    console.log(`[gemini-video] arranque status=${status} estado=${estado || '-'} id=${operacionGeminiValida(id) ? 'ok' : 'no'}`);
    if (estado === 'failed' || estado === 'error' || estado === 'cancelled' || data.error) {
      ultimo = `gemini-veo ${limpiar(estado || 'fallo', env)}`;
      continue;
    }
    const listo = estado === 'completed' || partesVideo(data).length > 0;
    if (listo) {
      const video = await videoDeOperacion(data, apiKey, fetchImpl);
      if (video?.video_base64) {
        const packed = await empaquetar(video, { operacionId: id || `ya-${ahoraMs}`, env, storeImpl, duracionSeg: dur });
        if (packed.accion === 'video') {
          return { ...packed, fuente: `gemini-veo:${model}`, actuacion: true, duracionSeg: dur };
        }
        ultimo = `gemini-veo ${packed.motivo || 'sin_video'}`;
        continue;
      }
      ultimo = `gemini-veo ${video?.error || 'sin_video'}`;
      continue;
    }
    if (!operacionGeminiValida(id)) {
      ultimo = 'gemini-veo sin_trabajo';
      continue;
    }
    if (!EN_CURSO.has(estado) && estado !== 'completed') {
      ultimo = `gemini-veo ${limpiar(estado || 'estado', env)}`;
      continue;
    }
    return {
      accion: 'pendiente',
      fuente: `gemini-veo:${model}`,
      modelo: model,
      ...ticket(id, dur, sub, env, ahoraMs),
    };
  }
  return { accion: 'respaldo', error: ultimo };
}

export async function consultarOperacionGemini({
  operacionId,
  iniciadoEn,
  duracionSeg,
  sello,
  fetchImpl = globalThis.fetch,
  env = process.env,
  ahoraMs = Date.now(),
  storeImpl,
  maxChars,
} = {}) {
  if (!selloGeminiValido(operacionId, iniciadoEn, duracionSeg, sello, env)) {
    return { accion: 'rechazo', motivo: 'sello' };
  }
  const apiKey = claveGemini(env);
  if (!apiKey) return { accion: 'respaldo', motivo: 'sin_config', error: 'gemini-veo sin_config' };
  const edad = ahoraMs - Number(iniciadoEn);
  if (edad >= TOPE_GEMINI_MS + GRACIA_GEMINI_MS) {
    return { accion: 'respaldo', motivo: 'timeout', error: 'gemini-veo timeout' };
  }

  let status = 0;
  let data = {};
  try {
    const r = await fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/interactions/${encodeURIComponent(operacionId)}?key=${apiKey}`,
      { signal: AbortSignal.timeout(12000) },
    );
    status = r.status;
    data = await r.json().catch(() => ({}));
  } catch (err) {
    console.warn('[gemini-video] consulta', err?.name || 'error');
    if (edad >= TOPE_GEMINI_MS) return { accion: 'respaldo', motivo: 'timeout', error: 'gemini-veo timeout' };
    return { accion: 'esperar', motivo: 'red' };
  }
  const estado = estadoDe(data);
  console.log(`[gemini-video] consulta status=${status} estado=${estado || '-'}`);
  if (status !== 200 || estado === 'failed' || estado === 'error' || estado === 'cancelled' || data.error) {
    return { accion: 'respaldo', motivo: 'fallo', error: 'gemini-veo fallo' };
  }
  if (estado === 'completed' || partesVideo(data).length > 0) {
    const video = await videoDeOperacion(data, apiKey, fetchImpl);
    if (!video?.video_base64) {
      return { accion: 'respaldo', motivo: 'sin_video', error: 'gemini-veo sin_video' };
    }
    const packed = await empaquetar(video, {
      operacionId,
      env,
      storeImpl,
      duracionSeg: Number(duracionSeg),
      maxChars,
    });
    if (packed.accion !== 'video') {
      return { accion: 'respaldo', motivo: packed.motivo || 'sin_video', error: 'gemini-veo sin_video' };
    }
    return {
      ...packed,
      fuente: `gemini-veo:${MODELO_VIDEO_GEMINI}`,
      actuacion: true,
      duracionSeg: Number(duracionSeg),
    };
  }
  if (edad >= TOPE_GEMINI_MS) {
    return { accion: 'respaldo', motivo: 'timeout', error: 'gemini-veo timeout' };
  }
  return { accion: 'esperar', estado: 'en_proceso', operacion_id: operacionId };
}

export async function reclamarContinuacionGemini(body, sub, env = process.env, storeImpl) {
  if (!continuacionGeminiValida(body, sub, env)) return false;
  const id = String(body.operacion_id || body.trabajo_id);
  try {
    const store = storeImpl || getStore('estudio-ia-privada');
    const written = await store.set(`cont:${id}`, '1', {
      onlyIfNew: true,
      metadata: { exp: Number(body.continuacion_exp) },
    });
    return written?.modified !== false;
  } catch (err) {
    console.warn('[gemini-video] continuacion sin almacen', err?.name || 'error');
    return true;
  }
}
