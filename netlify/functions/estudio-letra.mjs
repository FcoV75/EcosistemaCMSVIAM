import { guardRailwayRequest, jsonResponse } from './lib/railway-guard.mjs';
import { generarDiscurso } from './lib/estudio-discurso.mjs';

export { planDiscurso } from './lib/estudio-discurso.mjs';

export default async (req) => {
  const guard = await guardRailwayRequest(req, {
    product: 'video_diamante_premium',
    action: 'estudio',
  });
  if (guard.preflight) return guard.preflight;
  if (!guard.ok) return jsonResponse({ error: guard.error }, guard.status);

  if (req.method !== 'POST') return new Response('Method Not Allowed', { status: 405 });

  try {
    const body = await req.json();
    const tema = String(body.tema || body.prompt || '').trim();
    const tono = String(body.genero || body.tono || 'cercano').trim();
    const estilo = String(body.mood || body.estilo || body.estiloLocucion || 'claro y directo').trim();
    const resultado = await generarDiscurso({
      tema,
      tono,
      estilo,
      duracionSeg: body.duracionSeg ?? body.duracion,
      payloadPlan: guard.payload,
    });

    if (!resultado.ok) {
      const payload = { error: resultado.error };
      if (resultado.upgrade) payload.upgrade = true;
      return jsonResponse(payload, resultado.status || 502);
    }

    return jsonResponse({
      success: true,
      letra: resultado.letra,
      discurso: resultado.discurso,
      modelo: resultado.modelo,
      fuente: resultado.fuente,
      duracionSeg: resultado.duracionSeg,
      palabrasObjetivo: resultado.palabrasObjetivo,
      tipo: 'discurso',
      director: resultado.director,
    });
  } catch (e) {
    return jsonResponse({
      error: 'No se pudo redactar el discurso por un error interno. Vuelve a intentar en un momento.',
    }, 500);
  }
};
