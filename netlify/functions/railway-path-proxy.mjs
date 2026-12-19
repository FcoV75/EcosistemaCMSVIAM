import {
  guardRailwayRequest,
  proxyToRailway,
  relayRailwayResponse,
  jsonResponse,
  encabezadosPlan,
} from './lib/railway-guard.mjs';
import { validarInicioRender } from './lib/estudio-limites.mjs';

const ALLOWED_PREFIXES = ['/health', '/renderizar', '/transcribir', '/estudio', '/status', '/descargar'];

const ACTION_BY_PATH = [
  { match: (path) => path === '/transcribir', action: 'transcribe' },
  { match: (path) => path.startsWith('/estudio/voz'), action: 'estudio_voz' },
  { match: (path) => path.startsWith('/estudio/clip'), action: 'estudio_clip' },
  { match: (path) => path.startsWith('/estudio'), action: 'estudio' },
  {
    match: (path) => path === '/renderizar' || path === '/renderizar/iniciar',
    action: 'render',
  },
];

function actionForPath(path) {
  const item = ACTION_BY_PATH.find((entry) => entry.match(path));
  return item?.action || null;
}

function reescribirInicioRender(body, payload) {
  if (!body || body.byteLength === 0) {
    return { ok: false, status: 400, error: 'Falta la configuración del render.' };
  }
  let parsed;
  try {
    parsed = JSON.parse(new TextDecoder().decode(body));
  } catch {
    return { ok: false, status: 400, error: 'JSON de render inválido.' };
  }
  const chequeo = validarInicioRender(parsed, payload);
  if (!chequeo.ok) {
    return { ok: false, status: 403, error: chequeo.error, upgrade: !!chequeo.upgrade };
  }
  const encoded = new TextEncoder().encode(JSON.stringify(chequeo.body));
  return { ok: true, body: encoded };
}

export default async (req) => {
  const url = new URL(req.url);
  const path = url.searchParams.get('path') || '';
  if (!ALLOWED_PREFIXES.some((p) => path.startsWith(p))) {
    return jsonResponse({ error: 'Ruta no permitida en proxy.' }, 403);
  }

  const isPublicHealth = path === '/health' || path.startsWith('/health/');
  const action = actionForPath(path);

  try {
    const guard = await guardRailwayRequest(req, {
      product: 'video_diamante_premium',
      action: isPublicHealth ? null : action,
      requireAuth: !isPublicHealth,
    });
    if (guard.preflight) return guard.preflight;
    if (!guard.ok) return jsonResponse({ error: guard.error }, guard.status);

    const contentType = req.headers.get('content-type') || '';
    const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
    let body = hasBody ? await req.arrayBuffer() : undefined;
    if (body && body.byteLength > 5.5 * 1024 * 1024) {
      return jsonResponse(
        {
          error:
            'Archivo demasiado grande para el proxy de Netlify (~4.5 MB máx. por petición). Comprime el archivo e intenta de nuevo.',
        },
        413,
      );
    }
    if (path === '/renderizar/iniciar' && req.method === 'POST') {
      const reescrito = reescribirInicioRender(body, guard.payload);
      if (!reescrito.ok) {
        return jsonResponse({ error: reescrito.error, upgrade: !!reescrito.upgrade }, reescrito.status);
      }
      body = reescrito.body;
    }
    const upstream = await proxyToRailway(path, {
      method: req.method,
      body,
      contentType: path === '/renderizar/iniciar' ? 'application/json' : contentType,
      extraHeaders: guard.payload ? encabezadosPlan(guard.payload) : {},
    });
    return relayRailwayResponse(upstream);
  } catch (err) {
    console.error('railway-path-proxy:', err);
    return jsonResponse({ error: 'Proxy Railway falló', detalle: err.message || String(err) }, 502);
  }
};
