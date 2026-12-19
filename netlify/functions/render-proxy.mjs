import {
  guardRailwayRequest,
  proxyToRailway,
  relayRailwayResponse,
  jsonResponse,
  encabezadosPlan,
} from './lib/railway-guard.mjs';

export default async (req) => {
  const guard = await guardRailwayRequest(req, {
    product: 'video_diamante_premium',
    action: 'render',
  });
  if (guard.preflight) return guard.preflight;
  if (!guard.ok) return jsonResponse({ error: guard.error }, guard.status);

  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  try {
    const contentType = req.headers.get('content-type') || '';
    const body = await req.arrayBuffer();
    const upstream = await proxyToRailway('/renderizar', {
      method: 'POST',
      body,
      contentType,
      extraHeaders: encabezadosPlan(guard.payload),
    });
    return relayRailwayResponse(upstream);
  } catch (err) {
    return jsonResponse(
      { error: 'Proxy de renderizado falló', detalle: err.message },
      502,
    );
  }
};
