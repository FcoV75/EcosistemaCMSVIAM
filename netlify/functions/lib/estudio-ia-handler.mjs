import { enforceRateLimit, guardRailwayRequest, jsonResponse } from './railway-guard.mjs';
import { RUTAS_IA, iniciarTrabajoIa } from './estudio-ia-puerta.mjs';

export function crearInicioIa(rutas) {
  return async (req) => {
    const guard = await guardRailwayRequest(req, {
      product: 'video_diamante_premium',
    });
    if (guard.preflight) return guard.preflight;
    if (!guard.ok) return jsonResponse({ error: guard.error }, guard.status);
    if (req.method !== 'POST') return new Response('Method Not Allowed', { status: 405 });
    let body;
    try {
      body = await req.json();
    } catch {
      return jsonResponse({ error: 'JSON inválido.' }, 400);
    }
    const ruta = String(body.ruta || rutas[0]);
    if (!rutas.includes(ruta) || !RUTAS_IA[ruta]) {
      return jsonResponse({ error: 'Esa herramienta no está en este servicio.' }, 400);
    }
    const rate = await enforceRateLimit(guard.payload, RUTAS_IA[ruta].accion);
    if (!rate.ok) return jsonResponse({ error: rate.error }, rate.status);
    const arranque = await iniciarTrabajoIa(ruta, body);
    if (!arranque.ok) return jsonResponse({ error: arranque.error }, arranque.status || 502);
    return jsonResponse(arranque);
  };
}
