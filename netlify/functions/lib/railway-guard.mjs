import { verifyAccessToken, getSessionSecret } from './ecosistema-auth.mjs';
import { consumeRateLimit } from './rate-limit.mjs';
import { esPropietarioPayload, planDesdePayload } from './estudio-limites.mjs';

const RAILWAY_API =
  process.env.RAILWAY_API_URL ||
  'https://ecosistemacmsviam-production.up.railway.app';

export const RATE_LIMITS = {
  render: { free: 3, premium: 10, windowMs: 86400000 },
  transcribe: { free: 15, premium: 50, windowMs: 86400000 },
  estudio: { free: 3, premium: 20, windowMs: 86400000 },
  estudio_voz: { free: 3, premium: 20, windowMs: 86400000 },
  estudio_clip: { free: 1, premium: 5, windowMs: 86400000 },
  estudio_ia_voz: { free: 2, premium: 10, windowMs: 86400000 },
  estudio_ia_transcribir: { free: 2, premium: 10, windowMs: 86400000 },
  estudio_ia_avatar: { free: 1, premium: 4, windowMs: 86400000 },
  estudio_ia_letra: { free: 3, premium: 15, windowMs: 86400000 },
  estudio_ia_musica: { free: 1, premium: 4, windowMs: 86400000 },
  estudio_ia_mezcla: { free: 2, premium: 8, windowMs: 86400000 },
  estudio_ia_partituras: { free: 1, premium: 3, windowMs: 86400000 },
  estudio_ia_imagen: { free: 2, premium: 8, windowMs: 86400000 },
  // Una pieza de 30–60 s ronda 1 USD de GPU. Gratis no entra; Premium, una al día.
  estudio_ia_director: { free: 0, premium: 1, windowMs: 86400000 },
};

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Ecosistema-Token',
};

export function corsPreflight(req) {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  return null;
}

export function jsonResponse(data, status = 200) {
  return Response.json(data, { status, headers: CORS_HEADERS });
}

export function extractToken(req) {
  const auth = req.headers.get('authorization') || '';
  if (auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim();
  }
  return (req.headers.get('x-ecosistema-token') || '').trim();
}

export function requireToken(req, { product } = {}) {
  const secret = getSessionSecret();
  if (!secret) {
    return {
      ok: true,
      payload: {
        sub: 'legacy-open',
        tier: 'free',
        product: product || 'video_diamante_premium',
      },
      legacy: true,
    };
  }

  const token = extractToken(req);
  if (!token) {
    return { ok: false, status: 401, error: 'Se requiere token de acceso. Recarga la página.' };
  }
  const payload = verifyAccessToken(token, secret);
  if (!payload) {
    return { ok: false, status: 401, error: 'Token inválido o expirado. Recarga la página.' };
  }
  if (product && payload.product && payload.product !== product) {
    return { ok: false, status: 403, error: 'Token no válido para este producto.' };
  }
  return { ok: true, payload, token };
}

export async function enforceRateLimit(payload, action) {
  try {
    // Propietario: sin cuota diaria en render / Estudio / voz / clip / transcribe.
    if (esPropietarioPayload(payload)) {
      return { ok: true, remaining: Number.POSITIVE_INFINITY, owner: true };
    }
    const limits = RATE_LIMITS[action];
    if (!limits || payload?.sub === 'legacy-open') return { ok: true };
    const tier = payload.tier === 'premium' ? 'premium' : 'free';
    const max = limits[tier];
    if (action === 'estudio_ia_director' && max === 0) {
      return {
        ok: false,
        status: 429,
        error: 'El director (pieza de 30–60 s, cerca de 1 USD de GPU) está en Premium: 1 al día.',
      };
    }
    const key = `${action}:${tier}:${payload.sub}`;
    const result = await consumeRateLimit(key, max, limits.windowMs);
    if (!result.allowed) {
      const nombres = {
        estudio_voz: 'voz IA',
        estudio_clip: 'clip IA',
        estudio: 'Estudio IA',
        render: 'renders',
        transcribe: 'transcripciones',
        estudio_ia_voz: 'locución de la IA privada',
        estudio_ia_transcribir: 'transcripciones de la IA privada',
        estudio_ia_avatar: 'avatares con lipsync',
        estudio_ia_letra: 'letras de canción',
        estudio_ia_musica: 'canciones',
        estudio_ia_mezcla: 'mezclas de voz y música',
        estudio_ia_partituras: 'partituras',
        estudio_ia_imagen: 'imágenes FLUX',
        estudio_ia_director: 'piezas del director',
      };
      const etiqueta = nombres[action] || action;
      if (action === 'estudio_ia_director' && max === 0) {
        return {
          ok: false,
          status: 429,
          error: 'El director (pieza de 30–60 s, cerca de 1 USD de GPU) está en Premium: 1 al día.',
        };
      }
      return {
        ok: false,
        status: 429,
        error: `Límite diario de ${etiqueta} alcanzado (${max}/día). Vuelve mañana o activa Premium.`,
      };
    }
    return { ok: true, remaining: result.remaining };
  } catch (err) {
    console.warn('enforceRateLimit skip:', err?.message || err);
    return { ok: true, degraded: true };
  }
}

export async function guardRailwayRequest(req, { product, action, requireAuth = true }) {
  const preflight = corsPreflight(req);
  if (preflight) return { preflight };

  if (!requireAuth) {
    return { ok: true, payload: null };
  }

  const auth = requireToken(req, { product });
  if (!auth.ok) return auth;

  if (action) {
    const rate = await enforceRateLimit(auth.payload, action);
    if (!rate.ok) return rate;
    return { ok: true, payload: auth.payload, remaining: rate.remaining };
  }

  return { ok: true, payload: auth.payload };
}

export function encabezadosPlan(payload) {
  return { 'X-Ecosistema-Plan': planDesdePayload(payload) };
}

export async function proxyToRailway(path, { method = 'GET', body, contentType, extraHeaders = {} }) {
  const secret = (process.env.RAILWAY_INTERNAL_SECRET || '').trim();
  const headers = { Accept: 'application/json, application/octet-stream, */*', ...extraHeaders };
  if (contentType) headers['Content-Type'] = contentType;
  if (secret) headers['X-Ecosistema-Internal'] = secret;

  return fetch(`${RAILWAY_API}${path}`, {
    method,
    headers,
    body: body && body.byteLength > 0 ? body : undefined,
  });
}

export async function relayRailwayResponse(upstream) {
  const contentType = upstream.headers.get('content-type') || 'application/json';
  const body = await upstream.arrayBuffer();
  return new Response(body, {
    status: upstream.status,
    headers: { ...CORS_HEADERS, 'Content-Type': contentType },
  });
}
