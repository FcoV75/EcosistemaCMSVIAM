/**
 * Estado del clip de la IA privada. La clave se queda en el servidor:
 * el navegador solo manda trabajo_id + sello y recibe el video o la orden de respaldo.
 */
import { corsPreflight, jsonResponse, requireToken } from './lib/railway-guard.mjs';
import {
  MAX_VIDEO_BASE64_CHARS,
  avisoDuracionIa,
  consultarClipIaPrivada,
  descargaIaValida,
  duracionVisibleIa,
  leerVideoIa,
} from './lib/estudio-ia-privada.mjs';
import {
  consultarOperacionGemini,
  descargaGeminiValida,
} from './lib/estudio-gemini-video.mjs';

function respuestaVideo(video) {
  const real = duracionVisibleIa(video.duracionSeg);
  const out = {
    success: true,
    estado: 'listo',
    tipo: 'video',
    mime: video.mime || 'video/mp4',
    fuente: 'ia-privada',
    actuacion: true,
    sin_actuacion: false,
    duracionSeg: real,
    aviso: avisoDuracionIa(real),
  };
  if (video.video_url) out.video_url = video.video_url;
  else if (video.video_base64 && video.video_base64.length <= MAX_VIDEO_BASE64_CHARS) {
    out.video_base64 = video.video_base64;
  } else {
    return jsonResponse({ usar_respaldo: true, motivo: 'video_demasiado_grande' });
  }
  return jsonResponse(out);
}

async function descargar(url) {
  const trabajoId = url.searchParams.get('descarga') || '';
  const exp = url.searchParams.get('exp') || '';
  const firma = url.searchParams.get('firma') || '';
  if (!descargaIaValida(trabajoId, exp, firma) && !descargaGeminiValida(trabajoId, exp, firma)) {
    return jsonResponse({ error: 'El enlace del clip ya no es válido.' }, 404);
  }
  try {
    const video = await leerVideoIa(trabajoId);
    if (!video?.buffer) return jsonResponse({ error: 'El clip ya no está disponible.' }, 404);
    return new Response(video.buffer, {
      status: 200,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Content-Type': video.mime,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err) {
    console.warn('[ia-privada] descarga', err?.name || 'error');
    return jsonResponse({ error: 'No se pudo leer el clip.' }, 404);
  }
}

export default async (req) => {
  const preflight = corsPreflight(req);
  if (preflight) return preflight;

  const url = new URL(req.url);
  if (req.method === 'GET' && url.searchParams.has('descarga')) return descargar(url);
  if (req.method !== 'POST') return new Response('Method Not Allowed', { status: 405 });

  const auth = requireToken(req, { product: 'video_diamante_premium' });
  if (!auth.ok) return jsonResponse({ error: auth.error }, auth.status);

  let body;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: 'JSON inválido.' }, 400);
  }

  const esGemini = body.proveedor === 'gemini' || body.operacion_id;
  const consulta = esGemini
    ? await consultarOperacionGemini({
      operacionId: body.operacion_id,
      iniciadoEn: body.iniciado_en,
      duracionSeg: body.duracion_seg,
      sello: body.sello,
    })
    : await consultarClipIaPrivada({
      trabajoId: body.trabajo_id,
      iniciadoEn: body.iniciado_en,
      sello: body.sello,
    });

  if (consulta.accion === 'rechazo') {
    return jsonResponse({ error: 'Consulta no válida.' }, 400);
  }
  if (consulta.accion === 'esperar') {
    return jsonResponse({
      estado: 'en_proceso',
      proveedor: esGemini ? 'gemini' : 'ia-privada',
      trabajo_id: body.trabajo_id,
      operacion_id: body.operacion_id,
    });
  }
  if (consulta.accion === 'video') {
    if (esGemini) {
      const real = Number(consulta.duracionSeg) || duracionVisibleIa(consulta.duracionSeg);
      return jsonResponse({
        success: true,
        estado: 'listo',
        tipo: 'video',
        mime: consulta.mime || 'video/mp4',
        fuente: consulta.fuente || 'gemini-veo:gemini-omni-1.1-flash',
        actuacion: true,
        sin_actuacion: false,
        duracionSeg: real,
        aviso: `Gemini filmó ${real} s, la duración pedida al modelo. No se estira el clip.`,
        video_base64: consulta.video_base64 && consulta.video_base64.length <= MAX_VIDEO_BASE64_CHARS
          ? consulta.video_base64
          : undefined,
        video_url: consulta.video_url,
      });
    }
    return respuestaVideo(consulta);
  }
  return jsonResponse({
    usar_respaldo: true,
    motivo: consulta.motivo || 'fallo',
  });
};
