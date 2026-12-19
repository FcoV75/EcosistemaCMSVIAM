/** Generadores de imagen HD para Estudio VIAM.
 * Orden de imagen fija: IA Privada (FLUX.2-klein-4B) → Gemini → Imagen 4 → Replicate → Pollinations → Fal al final.
 * La placa rápida del clip no usa esta prioridad: sigue Gemini primero para no tocar la cascada de video.
 * Pollinations: sin gptimage (propenso a NSFW); flux + SFW + nologo.
 * El logo residual de pollinations.ai se recorta aquí (servidor) antes de devolver.
 */

import sharp from 'sharp';
import {
  escenaEsAnimalONaturaleza,
  escenaPidePersonas,
  escenaEsPescaEpica,
  escenaEsDramatica,
  negativosParaEscena,
  promptCortoParaFlux,
  promptCompletoParaMotor,
  seedDesdePrompt,
} from './estudio-prompt-visual.mjs';
import { iniciarTrabajoIa, consultarTrabajoIa } from './estudio-ia-puerta.mjs';

/** Recorta esquina inferior-derecha donde Pollinations estampa logo+texto. */
export async function scrubPollinationsWatermark(buffer, mime = 'image/jpeg') {
  try {
    const img = sharp(Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer));
    const meta = await img.metadata();
    const w = meta.width || 0;
    const h = meta.height || 0;
    if (w < 64 || h < 64) return Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
    const cropR = Math.max(8, Math.round(w * 0.16));
    const cropB = Math.max(8, Math.round(h * 0.09));
    const sw = Math.max(8, w - cropR);
    const sh = Math.max(8, h - cropB);
    const out = await img
      .extract({ left: 0, top: 0, width: sw, height: sh })
      .resize(w, h, { fit: 'fill' })
      .jpeg({ quality: 92 })
      .toBuffer();
    return out;
  } catch (err) {
    console.warn('scrubPollinationsWatermark:', err?.message || err);
    return Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  }
}

async function extraerImagenGemini(data) {
  const parts = data?.candidates?.[0]?.content?.parts || [];
  for (const part of parts) {
    const inline = part.inlineData || part.inline_data;
    if (!inline?.data) continue;
    const mime = String(inline.mimeType || inline.mime_type || 'image/png');
    if (!mime.startsWith('image/')) continue;
    const buf = Buffer.from(inline.data, 'base64');
    if (buf.length < 4000) continue;
    return { buffer: buf, mime };
  }
  return null;
}

async function fetchConTimeout(url, opciones, timeoutMs = 45000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...opciones, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

const SFW_HARD_PERSONAS = 'SFW, fully clothed opaque clothing, tasteful family-friendly, no nudity, no erotic content, no logos, no watermarks.';
const SFW_HARD_BASE = 'SFW, family-friendly, no nudity, no erotic content, no logos, no watermarks.';
const ANATOMY_HARD_PERSONAS = 'Hyperrealistic 8k detail; perfect symmetrical human face (aligned eyes, natural nose/mouth); correct hands with five fingers; coherent body proportions; no deformed/melted/warped anatomy; vehicles and objects with clean symmetric geometry; landscapes with coherent perspective.';
const ANATOMY_HARD_ANIMAL = 'Hyperrealistic 8k wildlife detail; correct animal anatomy and species features; natural limbs/fins/claws; coherent mountain/river/habitat perspective; FORBIDDEN: people, women, men, human faces, bathers replacing animals.';
const ANATOMY_HARD_OBJETO = 'Hyperrealistic 8k detail; clean symmetric object/vehicle geometry; landscapes with coherent perspective; no deformed anatomy; do not invent people unless asked.';

/** Requisitos duros según si la escena pide personas o fauna (evita sesgo a rostros humanos). */
export function requisitosDurosEscena(texto = '') {
  const src = String(texto || '');
  const personas = escenaPidePersonas(src);
  const animales = escenaEsAnimalONaturaleza(src) && !personas;
  if (animales) {
    return `${SFW_HARD_BASE} ${ANATOMY_HARD_ANIMAL}`;
  }
  if (/\bsirena\b/.test(src.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''))) {
    return `${SFW_HARD_BASE} Sailor fully clothed. Mermaid tasteful SFW with visible tail, no nudity. ${ANATOMY_HARD_PERSONAS}`;
  }
  if (personas) {
    return `${SFW_HARD_PERSONAS} ${ANATOMY_HARD_PERSONAS}`;
  }
  return `${SFW_HARD_BASE} ${ANATOMY_HARD_OBJETO}`;
}

function textoEscena(promptEn, opts = {}) {
  return String(opts.original || promptEn || '');
}

export async function generarImagenGemini(promptEn, opts = {}) {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  const original = String(opts.original || '').trim();
  const hard = requisitosDurosEscena(textoEscena(promptEn, opts));
  const timeoutMs = Number(opts.timeoutMs) > 5000 ? Number(opts.timeoutMs) : 50000;
  // Gemini obedece muy bien el español literal del usuario (caso megalodón).
  // Escenas épicas: casi solo el pedido del usuario + escala realista (como Dola).
  const pescaEpica = original && escenaEsPescaEpica(original);
  const textoPedido = pescaEpica
    ? `Genera UNA fotografía fotorrealista 16:9 que obedezca EXACTAMENTE este pedido (no inventes otra escena):\n"${original}"\n\nEscala: el megalodón/tiburón es más grande que el bote (~2-3×) pero NO del tamaño de una montaña ni llenando el cielo. Plano a nivel de ojos (no aéreo). Hombre + caña flexionada + bote + criatura + presa/poblado desértico TODOS visibles. ${hard} Sin texto ni marca de agua.`
    : original
      ? `Orden exacta del usuario (obedecer TODO): "${original}"\n\nClarificación EN: ${String(promptEn || '').slice(0, 900)}\n\nHard requirements: ${hard} Show EVERY named subject; photoreal 16:9; no text/watermark.`
      : `${promptEn}\n\nHard requirements: ${hard} Show EVERY named subject and prop; ultra sharp 16:9 photoreal; no text.`;
  // Nombres vivos (ListModels 2026): los *-preview-image-generation / 2.0 ya dan 404.
  const modelos = [
    process.env.GEMINI_IMAGE_MODEL,
    'gemini-3.1-flash-image',
    'gemini-3-pro-image',
    'gemini-2.5-flash-image',
    'gemini-3.1-flash-image-preview',
    'gemini-3-pro-image-preview',
  ].filter((m, i, arr) => m && arr.indexOf(m) === i);
  const cuerpo = {
    contents: [{
      parts: [{
        text: textoPedido,
      }],
    }],
    generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
  };
  // Clip/rápido: 1–2 modelos máx. para no tumbar el NDJSON por 429 en cadena.
  const lista = timeoutMs < 25000 ? modelos.slice(0, 2) : modelos;
  for (const modelo of lista) {
    try {
      const r = await fetchConTimeout(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(cuerpo),
        },
        timeoutMs,
      );
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        console.warn('Gemini imagen', modelo, r.status, JSON.stringify(data).slice(0, 180));
        continue;
      }
      const extraido = await extraerImagenGemini(data);
      if (extraido) {
        return {
          imagen_base64: extraido.buffer.toString('base64'),
          mime: extraido.mime,
          fuente: modelo,
        };
      }
    } catch (err) {
      console.warn('Gemini imagen', modelo, err?.name || err?.message || err);
    }
  }
  return null;
}

/** Fal Flux Pro / Dev: mucho mejor obediencia y nitidez que Pollinations. */
export async function generarImagenFal(promptEn, opts = {}) {
  const key = (process.env.FAL_KEY || process.env.FAL_API_KEY || '').trim();
  if (!key) return null;
  const original = String(opts.original || '').trim();
  const hard = requisitosDurosEscena(textoEscena(promptEn, opts));
  // Escenas épicas: prompt corto y fiel (Flux se pierde con dramatismo tipo kaiju).
  const promptFal = (original && escenaEsPescaEpica(original))
    ? `${promptCortoParaFlux(original, promptEn)}. ${hard}`
    : `${String(promptEn || '').slice(0, 2100)}. ${hard}`;
  const modelos = [
    process.env.FAL_IMAGE_MODEL,
    'fal-ai/flux-pro/v1.1',
    'fal-ai/flux/dev',
    'fal-ai/recraft/v3/text-to-image',
  ].filter((m, i, arr) => m && arr.indexOf(m) === i);

  const headers = {
    Authorization: `Key ${key}`,
    'Content-Type': 'application/json',
  };

  for (const model of modelos) {
    try {
      const falTimeout = Number(opts.timeoutMs) > 5000 ? Number(opts.timeoutMs) : 55000;
      const r = await fetchConTimeout(`https://fal.run/${model}`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          prompt: promptFal.slice(0, 2500),
          image_size: 'landscape_16_9',
          num_images: 1,
          enable_safety_checker: true,
          output_format: 'jpeg',
          num_inference_steps: 28,
          guidance_scale: escenaEsPescaEpica(original) ? 4.5 : 3.5,
        }),
      }, falTimeout);
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        console.warn('Fal imagen', model, r.status, JSON.stringify(data).slice(0, 180));
        continue;
      }
      const url = data?.images?.[0]?.url || data?.image?.url || data?.output?.url;
      if (!url) continue;
      const img = await fetchConTimeout(url, {}, 30000);
      if (!img.ok) continue;
      const buf = Buffer.from(await img.arrayBuffer());
      if (buf.length < 8000) continue;
      return {
        imagen_base64: buf.toString('base64'),
        mime: img.headers.get('content-type') || 'image/jpeg',
        fuente: `fal:${model}`,
      };
    } catch (err) {
      console.warn('Fal imagen', model, err?.name || err?.message || err);
    }
  }
  return null;
}

export async function generarImagenReplicate(promptEn, opts = {}) {
  const token = (process.env.REPLICATE_API_TOKEN || '').trim();
  if (!token) return null;
  const hard = requisitosDurosEscena(textoEscena(promptEn, opts));
  const modelos = [
    process.env.REPLICATE_IMAGE_MODEL,
    'black-forest-labs/flux-1.1-pro',
    'black-forest-labs/flux-schnell',
  ].filter((m, i, arr) => m && arr.indexOf(m) === i);

  for (const model of modelos) {
    try {
      const r = await fetchConTimeout(`https://api.replicate.com/v1/models/${model}/predictions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Prefer: 'wait=50',
        },
        body: JSON.stringify({
          input: {
            prompt: `${String(promptEn || '').slice(0, 1700)}. ${hard}`,
            aspect_ratio: '16:9',
            output_format: 'jpg',
            output_quality: 95,
          },
        }),
      }, 55000);
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        console.warn('Replicate imagen', model, r.status, JSON.stringify(data).slice(0, 180));
        continue;
      }
      const out = data.output;
      const url = Array.isArray(out) ? out[0] : (out?.url || out);
      if (!url || typeof url !== 'string') continue;
      const img = await fetchConTimeout(url, {}, 30000);
      if (!img.ok) continue;
      const buf = Buffer.from(await img.arrayBuffer());
      if (buf.length < 8000) continue;
      return {
        imagen_base64: buf.toString('base64'),
        mime: img.headers.get('content-type') || 'image/jpeg',
        fuente: `replicate:${model}`,
      };
    } catch (err) {
      console.warn('Replicate imagen', model, err?.name || err?.message || err);
    }
  }
  return null;
}

export async function generarImagenPollinations(promptEn, { width = 1920, height = 1080, seed, original = '' } = {}) {
  const escena = promptCortoParaFlux(original || promptEn, promptEn);
  if (!escena) return null;
  const baseSeed = Number.isFinite(Number(seed)) ? Number(seed) : seedDesdePrompt(original || promptEn);
  const negativo = encodeURIComponent(negativosParaEscena(original || promptEn));
  // Personas: enhance=true en Pollinations suele derretir caras/manos.
  // Épica: enhance=true empuja a kaiju/aéreo; forzar enhance=false + más semillas.
  const conPersonas = escenaPidePersonas(`${original} ${promptEn}`)
    || /\b(mujer|hombre|woman|man|person|girl|boy|driver|novio|novia)\b/i.test(
      `${original} ${promptEn} ${escena}`,
    );
  const pescaEpica = escenaEsPescaEpica(original || promptEn);
  const intentos = pescaEpica
    ? [
        { model: 'flux-realism', enhance: false },
        { model: 'flux', enhance: false },
        { model: 'flux-realism', enhance: false },
        { model: 'flux', enhance: false },
        { model: 'flux-realism', enhance: false },
      ]
    : conPersonas
      ? [
          { model: 'flux-realism', enhance: false },
          { model: 'flux', enhance: false },
          { model: 'flux-realism', enhance: true },
        ]
      : [
          { model: 'flux-realism', enhance: true },
          { model: 'flux', enhance: true },
          { model: 'flux-realism', enhance: false },
        ];
  for (let i = 0; i < intentos.length; i += 1) {
    const { model, enhance } = intentos[i];
    const n = baseSeed + i * 97;
    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(escena)}?width=${width}&height=${height}&nologo=true&private=true&nofeed=true&enhance=${enhance ? 'true' : 'false'}&model=${model}&seed=${n}&negative=${negativo}&referrer=video_diamante`;
    try {
      const img = await fetchConTimeout(url, {
        headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
      }, 40000);
      if (!img.ok) continue;
      let buf = Buffer.from(await img.arrayBuffer());
      if (buf.length < 12000) continue;
      // Nunca devolver el logo pollinations.ai: scrub en servidor.
      buf = await scrubPollinationsWatermark(buf, img.headers.get('content-type') || 'image/jpeg');
      return {
        imagen_base64: buf.toString('base64'),
        mime: 'image/jpeg',
        fuente: `pollinations-${model}`,
        // Cliente también limpia por si acaso; ya viene limpia del servidor.
        marca_agua_pollinations: true,
      };
    } catch (err) {
      console.warn('Pollinations', model, err?.name || err?.message || err);
    }
  }
  return null;
}

export async function generarImagenImagen4(promptEn, opts = {}) {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  const src = textoEscena(promptEn, opts);
  const hard = requisitosDurosEscena(src);
  const original = String(opts.original || '').trim();
  // Épica: español literal primero (misma estrategia que Gemini/Dola).
  const escena = (original && escenaEsPescaEpica(original))
    ? `Fotografía fotorrealista 16:9. Pedido exacto: ${original}. Escala realista: megalodón más grande que el bote pero no tamaño montaña. Plano a nivel de ojos. ${hard}`
    : `${String(promptEn || '').trim()}. ${hard}`;
  if (!String(promptEn || original || '').trim()) return null;
  const personas = escenaPidePersonas(src) || escenaEsPescaEpica(original || src);
  // Imagen predict: muchos projects solo tienen Gemini *-image; Imagen 4 puede 404.
  const modelos = [
    process.env.GEMINI_IMAGEN_MODEL,
    'imagen-4.0-generate-001',
    'imagen-4.0-fast-generate-001',
    'imagen-3.0-generate-002',
  ].filter((m, i, arr) => m && arr.indexOf(m) === i);
  const imagenTimeout = Number(opts.timeoutMs) > 5000 ? Number(opts.timeoutMs) : 28000;
  for (const modelo of modelos) {
    try {
      const r = await fetchConTimeout(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:predict?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            instances: [{ prompt: escena }],
            parameters: {
              sampleCount: 1,
              aspectRatio: '16:9',
              // Evita que Imagen invente adultos en escenas de fauna/paisaje.
              personGeneration: personas ? 'allow_adult' : 'dont_allow',
            },
          }),
        },
        imagenTimeout,
      );
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        console.warn('Imagen', modelo, r.status, JSON.stringify(data).slice(0, 180));
        continue;
      }
      const pred = data?.predictions?.[0] || {};
      const b64 = pred.bytesBase64Encoded || pred.bytesBase64encoded || pred.image || '';
      if (String(b64).length > 4000) {
        return { imagen_base64: b64, mime: 'image/png', fuente: modelo };
      }
    } catch (err) {
      console.warn('Imagen', modelo, err?.name || err?.message || err);
    }
  }
  return null;
}

function msRestantesImagen(opts = {}) {
  const dl = Number(opts.softDeadlineMs) || 0;
  if (!dl) return Number.POSITIVE_INFINITY;
  return Math.max(0, dl - Date.now());
}

function esperarMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function iaPrivadaImagenDisponible(env = process.env) {
  return !!(String(env.IA_PRIVADA_CLAVE || '').trim());
}

/** Orden de la cascada de imagen fija. El clip (prioridad rápida) no entra aquí. */
export function ordenProveedoresImagen({ tieneIaPrivada = false, rapido = false } = {}) {
  const respaldo = ['gemini', 'imagen4', 'replicate', 'pollinations', 'fal'];
  if (rapido || !tieneIaPrivada) return respaldo;
  return ['ia-privada', ...respaldo];
}

export function promptParaIaPrivada(promptEn, opts = {}) {
  return promptCompletoParaMotor(opts.original || '', promptEn);
}

/**
 * FLUX.2-klein-4B en Modal. Devuelve la imagen, un trabajo pendiente o null si no está disponible/falla.
 * No recorta el prompt del usuario: manda la orden completa (tope 2000 de la puerta).
 */
export async function generarImagenIaPrivada(promptEn, opts = {}) {
  if (!iaPrivadaImagenDisponible()) return null;
  if (opts.saltarIaPrivada === true) return null;
  const prompt = promptParaIaPrivada(promptEn, opts);
  if (!prompt) return null;
  const say = (msg) => {
    if (typeof opts.onStatus === 'function' && msg) {
      try { opts.onStatus(msg); } catch { /* ignore */ }
    }
  };
  say('Pintando con IA Privada…');
  const arranque = await iniciarTrabajoIa('imagen', {
    prompt,
    width: 1024,
    height: 576,
  });
  if (!arranque?.ok || !arranque.trabajo_id) {
    console.warn('IA Privada imagen no arrancó:', arranque?.error || 'sin trabajo');
    return null;
  }
  const pollMs = Number(opts.pollMs) > 0 ? Number(opts.pollMs) : 2500;
  const topeLocal = Number(opts.iaPrivadaWaitMs) > 0
    ? Number(opts.iaPrivadaWaitMs)
    : Math.min(52_000, Math.max(12_000, msRestantesImagen(opts) - 8000));
  const limite = Date.now() + topeLocal;
  while (Date.now() < limite) {
    await esperarMs(pollMs);
    const consulta = await consultarTrabajoIa({
      clase: arranque.clase,
      ruta: arranque.ruta,
      trabajoId: arranque.trabajo_id,
      iniciadoEn: arranque.iniciado_en,
      sello: arranque.sello,
    });
    if (consulta?.estado === 'listo' && (consulta.imagen_base64 || consulta.imagen_url)) {
      return {
        imagen_base64: consulta.imagen_base64 || '',
        imagen_url: consulta.imagen_url || '',
        mime: consulta.mime || 'image/png',
        fuente: 'ia-privada',
        modelo: consulta.modelo || 'FLUX.2-klein-4B',
        marca_agua_pollinations: false,
      };
    }
    if (consulta?.estado === 'fallo' || consulta?.ok === false) {
      console.warn('IA Privada imagen falló:', consulta?.error || 'fallo');
      return null;
    }
    say(consulta?.despertando ? 'IA Privada despertando…' : 'IA Privada sigue pintando…');
  }
  return {
    pendiente: true,
    clase: arranque.clase,
    ruta: arranque.ruta,
    trabajo_id: arranque.trabajo_id,
    iniciado_en: arranque.iniciado_en,
    sello: arranque.sello,
    tope_ms: arranque.tope_ms,
    fuente: 'ia-privada',
  };
}

export async function generarImagenEstudio(promptEn, opts = {}) {
  const src = String(opts.original || promptEn || '');
  const tieneGemini = !!(process.env.GEMINI_API_KEY || '').trim();
  // Clip IA: placa rápida con Fal al final (saldo agotado no debe ir primero).
  const rapido = opts.prioridad === 'rapido' || opts.rapido === true;
  const say = (msg) => {
    if (typeof opts.onStatus === 'function' && msg) {
      try {
        opts.onStatus(msg);
      } catch {
        /* ignore */
      }
    }
  };
  const withBudget = (extra = {}) => {
    const left = msRestantesImagen(opts);
    const base = Number(opts.timeoutMs) > 5000 ? Number(opts.timeoutMs) : 28000;
    const timeoutMs = Number.isFinite(left)
      ? Math.min(base, Math.max(8000, left - 6000))
      : base;
    return { ...opts, ...extra, timeoutMs };
  };

  const intentarGeminiPrimero = async () => {
    if (!tieneGemini) return null;
    if (msRestantesImagen(opts) < 14000) return null;
    say('Probando Gemini Imagen…');
    const gemini = await generarImagenGemini(promptEn, withBudget());
    if (gemini) return gemini;
    if (msRestantesImagen(opts) < 16000) return null;
    say('Probando Imagen 4…');
    const imagen4 = await generarImagenImagen4(promptEn, withBudget({ timeoutMs: 22000 }));
    if (imagen4) return imagen4;
    return null;
  };

  const intentarReplicatePollinationsFal = async () => {
    if (msRestantesImagen(opts) > 12000) {
      say('Probando Replicate…');
      const replicate = await generarImagenReplicate(promptEn, withBudget({ timeoutMs: 18000 }));
      if (replicate) return replicate;
    }
    say('Respaldo Pollinations…');
    const pollinations = await generarImagenPollinations(promptEn, opts);
    if (pollinations) return pollinations;
    say('Fal al final…');
    return generarImagenFal(promptEn, withBudget());
  };

  if (rapido) {
    // Placa rápida: Gemini → Replicate → Pollinations → Fal al final.
    // Fal imagen comparte saldo con el I2V; no puede ir primero.
    // No se altera la cascada de video del clip.
    say('Placa con Gemini…');
    const gemini = await intentarGeminiPrimero();
    if (gemini) return gemini;
    return intentarReplicatePollinationsFal();
  }

  // Imagen fija: IA Privada primero. Solo se salta si no hay clave, el usuario pidió respaldo, o falló de verdad.
  if (!opts.saltarIaPrivada && iaPrivadaImagenDisponible()) {
    const privada = await generarImagenIaPrivada(promptEn, opts);
    if (privada?.imagen_base64 || privada?.imagen_url || privada?.pendiente) return privada;
  }

  // Poco margen: no encadenar 4 proveedores (eso provocaba Inactivity Timeout).
  if (msRestantesImagen(opts) < 32000) {
    say('Presupuesto corto: priorizando proveedores rápidos…');
    return intentarReplicatePollinationsFal();
  }

  // Escenas multi-sujeto / épicas: Gemini primero (obediencia tipo Dola).
  if (escenaEsPescaEpica(src) || (escenaEsDramatica(src) && escenaPidePersonas(src))) {
    const g = await intentarGeminiPrimero();
    if (g) return g;
    return intentarReplicatePollinationsFal();
  }

  // Orden general Imagen IA: Gemini → Imagen 4 → Replicate → Pollinations → Fal.
  const g = await intentarGeminiPrimero();
  if (g) return g;

  return intentarReplicatePollinationsFal();
}
