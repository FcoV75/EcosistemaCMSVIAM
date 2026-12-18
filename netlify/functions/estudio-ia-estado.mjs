import { guardRailwayRequest, jsonResponse } from './lib/railway-guard.mjs';
import {
  consultarTrabajoIa,
  diagnosticoIa,
  firmaMedioValida,
  leerMedioIa,
} from './lib/estudio-ia-puerta.mjs';

async function descargar(url) {
  const id = url.searchParams.get('descarga') || '';
  const exp = url.searchParams.get('exp') || '';
  const firma = url.searchParams.get('firma') || '';
  const parte = url.searchParams.get('parte') || '';
  if (!firmaMedioValida(id, exp, firma, undefined, Date.now(), parte)) {
    return jsonResponse({ error: 'El enlace ya no es válido.' }, 404);
  }
  try {
    const medio = await leerMedioIa(id, Date.now(), parte);
    if (!medio?.buffer) return jsonResponse({ error: 'El archivo ya no está.' }, 404);
    return new Response(medio.buffer, {
      status: 200,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Content-Type': medio.mime,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (err) {
    console.warn('[ia-puerta] descarga', err?.name || 'error');
    return jsonResponse({ error: 'No se pudo leer el archivo.' }, 404);
  }
}

export default async (req) => {
  const preflight = await guardRailwayRequest(req, { requireAuth: false });
  if (preflight.preflight) return preflight.preflight;
  const url = new URL(req.url);
  if (req.method === 'GET' && url.searchParams.has('descarga')) return descargar(url);
  if (req.method === 'GET' && url.searchParams.get('diagnostico') === '1') {
    const auth = await guardRailwayRequest(req, { product: 'video_diamante_premium' });
    if (!auth.ok) return jsonResponse({ error: auth.error }, auth.status);
    return jsonResponse(diagnosticoIa());
  }
  if (req.method !== 'POST') return new Response('Method Not Allowed', { status: 405 });
  const auth = await guardRailwayRequest(req, { product: 'video_diamante_premium' });
  if (!auth.ok) return jsonResponse({ error: auth.error }, auth.status);
  let body;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: 'JSON inválido.' }, 400);
  }
  const consulta = await consultarTrabajoIa({
    clase: body.clase,
    ruta: body.ruta,
    trabajoId: body.trabajo_id,
    iniciadoEn: body.iniciado_en,
    sello: body.sello,
  });
  if (!consulta.ok) return jsonResponse({ error: consulta.error }, consulta.status || 400);
  return jsonResponse(consulta);
};
