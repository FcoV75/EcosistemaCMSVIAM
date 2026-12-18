/**
 * Puerta de la IA privada para voz, música y director.
 * La clave no se registra ni se manda al navegador.
 * El clip sigue en estudio-ia-privada.mjs y no se toca aquí.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { getStore } from '@netlify/blobs';
import { normalizarUrlIa } from './estudio-ia-privada.mjs';

const WORKSPACE = 'fcov75';
const APP = 'ia-privada-estudio';
const REGION = 'us-east';

export const URLS_MODAL_DEFECTO = {
  voz: `https://${WORKSPACE}--${APP}-voz-servir.${REGION}.modal.run`,
  musica: `https://${WORKSPACE}--${APP}-musica-servir.${REGION}.modal.run`,
  director: `https://${WORKSPACE}--${APP}-director-servir.${REGION}.modal.run`,
};

export const RUTAS_IA = {
  voz: { clase: 'voz', ruta: 'voz', accion: 'estudio_ia_voz', topeMs: 5 * 60 * 1000 },
  transcribir: { clase: 'voz', ruta: 'transcribir', accion: 'estudio_ia_transcribir', topeMs: 5 * 60 * 1000 },
  avatar: { clase: 'voz', ruta: 'avatar', accion: 'estudio_ia_avatar', topeMs: 8 * 60 * 1000 },
  letra: { clase: 'musica', ruta: 'letra', accion: 'estudio_ia_letra', topeMs: 5 * 60 * 1000 },
  musica: { clase: 'musica', ruta: 'musica', accion: 'estudio_ia_musica', topeMs: 8 * 60 * 1000 },
  mezcla: { clase: 'musica', ruta: 'mezcla', accion: 'estudio_ia_mezcla', topeMs: 5 * 60 * 1000 },
  director: { clase: 'director', ruta: 'director', accion: 'estudio_ia_director', topeMs: 25 * 60 * 1000 },
};

const MAX_B64 = 4_000_000;
const MAX_ENTRADA = 5_500_000;

const ENV_POR_CLASE = {
  voz: 'IA_PRIVADA_VOZ_URL',
  musica: 'IA_PRIVADA_MUSICA_URL',
  director: 'IA_PRIVADA_DIRECTOR_URL',
};

const NOMBRE_CLASE = {
  voz: 'voz',
  musica: 'música',
  director: 'director',
};

/**
 * 1. URL propia de la clase, si está puesta (aunque sea inválida: no se ignora un error de configuración).
 * 2. IA_PRIVADA_URL, si la propia no está.
 * 3. El servicio Modal publicado de esa clase.
 */
export function urlClaseIa(clase, env = process.env) {
  const nombre = ENV_POR_CLASE[clase];
  if (!nombre || !URLS_MODAL_DEFECTO[clase]) return '';
  const especifica = String(env[nombre] ?? '').trim();
  if (especifica) return normalizarUrlIa(especifica);
  const general = String(env.IA_PRIVADA_URL ?? '').trim();
  if (general) return normalizarUrlIa(general);
  return URLS_MODAL_DEFECTO[clase];
}

export function origenClaseIa(clase, env = process.env) {
  const nombre = ENV_POR_CLASE[clase];
  if (!nombre || !URLS_MODAL_DEFECTO[clase]) return 'invalida';
  const especifica = String(env[nombre] ?? '').trim();
  if (especifica) return normalizarUrlIa(especifica) ? nombre : 'invalida';
  const general = String(env.IA_PRIVADA_URL ?? '').trim();
  if (general) return normalizarUrlIa(general) ? 'IA_PRIVADA_URL' : 'invalida';
  return 'defecto';
}

export function diagnosticoIa(env = process.env) {
  const clavePresente = !!String(env.IA_PRIVADA_CLAVE || '').trim();
  const clases = {};
  for (const clase of Object.keys(ENV_POR_CLASE)) {
    const origen = origenClaseIa(clase, env);
    const lista = origen !== 'invalida';
    const variable = ENV_POR_CLASE[clase];
    const nombre = NOMBRE_CLASE[clase] || clase;
    let mensaje = '';
    if (!clavePresente) {
      mensaje = 'Falta IA_PRIVADA_CLAVE en Netlify. Sin esa clave el servidor no llama a la IA privada. La clave no se escribe en el navegador.';
    } else if (!lista) {
      const variableMala = String(env[variable] || '').trim() ? variable : 'IA_PRIVADA_URL';
      mensaje = `La dirección de ${nombre} no es válida. Revisa ${variableMala} en Netlify: https, sin usuario y sin la clave en la URL.`;
    } else if (origen === 'defecto') {
      mensaje = `Aún no está ${variable} en Netlify. Se usa el servicio publicado de ${nombre}. Si no responde, puede estar despertando.`;
    } else if (origen === 'IA_PRIVADA_URL') {
      mensaje = `Aún no está ${variable} en Netlify. Esta herramienta usa IA_PRIVADA_URL como respaldo.`;
    }
    clases[clase] = { lista, origen, mensaje };
  }
  return {
    clave: clavePresente,
    clases,
    mensaje: clavePresente ? '' : clases.voz.mensaje,
  };
}

function clave(env = process.env) {
  return String(env.IA_PRIVADA_CLAVE || '').trim();
}

function mac(mensaje, env = process.env) {
  const secreto = clave(env);
  if (!secreto) return '';
  return createHmac('sha256', secreto).update(String(mensaje)).digest('base64url');
}

function igual(a, b) {
  const left = Buffer.from(String(a || ''));
  const right = Buffer.from(String(b || ''));
  if (!left.length || left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function trabajoIaValido(id) {
  return /^[A-Za-z0-9]{4,80}$/.test(String(id || ''));
}

export function firmarSelloPuerta(clase, ruta, id, iniciado, env = process.env) {
  return mac(`sello|${clase}|${ruta}|${id}|${Number(iniciado)}`, env);
}

export function selloPuertaValido(clase, ruta, id, iniciado, sello, env = process.env) {
  if (!RUTAS_IA[ruta] || RUTAS_IA[ruta].clase !== clase || !trabajoIaValido(id)) return false;
  const t = Number(iniciado);
  if (!Number.isSafeInteger(t)) return false;
  return igual(firmarSelloPuerta(clase, ruta, id, t, env), sello);
}

function limpiar(texto, env = process.env) {
  const secreto = clave(env);
  let out = String(texto || '');
  if (secreto.length > 3) out = out.split(secreto).join('[redactado]');
  return out.replace(/\s+/g, ' ').slice(0, 220);
}

export function mensajeIaClaro(status, data, clase) {
  const motivo = limpiar(data?.motivo || data?.error || '');
  const nombre = NOMBRE_CLASE[clase] || clase || 'estudio';
  if (!clave()) return 'La IA privada no tiene clave en este sitio. No se pudo llamar al estudio.';
  if (status === 401) return 'La IA privada rechazó la clave del servidor.';
  if (status === 404) return `La IA privada (${nombre}) no está desplegada o no responde.`;
  if (status === 502 || status === 503 || status === 504 || status === 0) {
    return `La IA privada (${nombre}) se está despertando o todavía no responde. Espera un momento y vuelve a intentar.`;
  }
  if (motivo) return `La IA privada respondió: ${motivo}`;
  return `La IA privada (${nombre}) no pudo completar el trabajo.`;
}

function recortarB64(valor) {
  const s = String(valor || '').trim();
  if (!s) return '';
  if (s.length > MAX_ENTRADA) return '';
  return s;
}

export function cuerpoPuerta(ruta, body = {}) {
  const spec = RUTAS_IA[ruta];
  if (!spec) return null;
  if (ruta === 'voz') {
    const texto = String(body.texto || '').trim().slice(0, 4000);
    if (!texto) return { error: 'Escribe el texto de la locución.' };
    const out = { texto, voz: 'es-mx', idioma: 'es', formato: body.formato === 'mp3' ? 'mp3' : 'wav' };
    const ref = recortarB64(body.audio_referencia_base64);
    if (body.audio_referencia_base64 && !ref) return { error: 'El audio de referencia es demasiado grande.' };
    if (ref) out.audio_referencia_base64 = ref;
    return out;
  }
  if (ruta === 'transcribir') {
    const audio = recortarB64(body.audio_base64);
    if (!audio) return { error: 'Sube un audio para transcribir.' };
    return { audio_base64: audio, idioma: body.idioma === 'auto' ? 'auto' : 'es' };
  }
  if (ruta === 'avatar') {
    const imagen = recortarB64(body.imagen_base64);
    const video = recortarB64(body.video_base64);
    const audio = recortarB64(body.audio_base64);
    const texto = String(body.texto || '').trim().slice(0, 2000);
    if (!imagen && !video) return { error: 'Sube una foto o un video para el avatar.' };
    if (!texto && !audio) return { error: 'Escribe el texto o sube el audio que debe decir.' };
    const out = { voz: 'es-mx', idioma: 'es' };
    if (video) out.video_base64 = video;
    else out.imagen_base64 = imagen;
    if (texto) out.texto = texto;
    if (audio) out.audio_base64 = audio;
    return out;
  }
  if (ruta === 'letra') {
    const tema = String(body.tema || '').trim().slice(0, 500);
    if (!tema) return { error: 'Escribe el tema de la letra.' };
    return {
      tema,
      estilo: String(body.estilo || 'balada').slice(0, 80),
      idioma: 'es',
      duracion_s: Math.max(10, Math.min(120, Math.round(Number(body.duracion_s) || 30))),
      tono: String(body.tono || 'cercano').slice(0, 40),
    };
  }
  if (ruta === 'musica') {
    const tema = String(body.tema || body.letra || '').trim().slice(0, 4000);
    if (!tema) return { error: 'Escribe el tema o la letra de la canción.' };
    const out = {
      tema: String(body.tema || '').trim().slice(0, 500) || tema.slice(0, 500),
      estilo: String(body.estilo || body.genero || 'pop latino').slice(0, 80),
      duracion_s: Math.max(10, Math.min(120, Math.round(Number(body.duracion_s) || 30))),
      instrumental: body.instrumental === true,
      formato: body.formato === 'mp3' ? 'mp3' : 'wav',
    };
    if (body.letra) out.letra = String(body.letra).slice(0, 4000);
    if (body.genero) out.genero = String(body.genero).slice(0, 80);
    return out;
  }
  if (ruta === 'mezcla') {
    const voz = recortarB64(body.voz_base64);
    const musica = recortarB64(body.musica_base64);
    if (!voz || !musica) return { error: 'Hacen falta la locución y la música para mezclar.' };
    const vol = Number(body.volumen_musica);
    return { voz_base64: voz, musica_base64: musica, volumen_musica: Number.isFinite(vol) ? Math.max(0, Math.min(1, vol)) : 0.25 };
  }
  if (ruta === 'director') {
    const tema = String(body.tema || '').trim().slice(0, 800);
    const tipo = String(body.tipo || '');
    const formato = String(body.formato || '');
    const duracion = Math.round(Number(body.duracion_s) || 0);
    if (!tema) return { error: 'Escribe el tema de la pieza.' };
    if (!['video_cancion', 'minidrama', 'anuncio'].includes(tipo)) return { error: 'El tipo debe ser canción, minidrama o anuncio.' };
    if (duracion < 30 || duracion > 60) return { error: 'La duración del director es de 30 a 60 segundos.' };
    if (!['9:16', '16:9'].includes(formato)) return { error: 'El formato es 9:16 o 16:9.' };
    const personajes = (Array.isArray(body.personajes) ? body.personajes : []).slice(0, 3).map((p) => {
      const item = { nombre: String(p?.nombre || '').trim().slice(0, 40), voz: 'es-mx' };
      const img = recortarB64(p?.imagen_base64);
      if (img) item.imagen_base64 = img;
      return item;
    }).filter((p) => p.nombre);
    const out = {
      tema,
      tipo,
      duracion_s: duracion,
      formato,
      estilo: String(body.estilo || '').trim().slice(0, 80),
      marca: String(body.marca || 'AllDiamanteAI').trim().slice(0, 80),
      producto: String(body.producto || '').trim().slice(0, 120),
      idioma: 'es',
      subtitulos: body.subtitulos === true,
      personajes,
    };
    const foto = recortarB64(body.imagen_producto_base64);
    if (foto) out.imagen_producto_base64 = foto;
    return out;
  }
  return null;
}

async function guardarGrande(id, b64, mime) {
  const store = getStore('estudio-ia-privada');
  const exp = Date.now() + 60 * 60 * 1000;
  await store.set(`medio:${id}`, Buffer.from(b64, 'base64'), { metadata: { mime, exp } });
  const firma = mac(`medio|${id}|${exp}`);
  return `/.netlify/functions/estudio-ia-estado?descarga=${encodeURIComponent(id)}&exp=${exp}&firma=${encodeURIComponent(firma)}`;
}

export function firmaMedioValida(id, exp, firma, env = process.env, ahora = Date.now()) {
  const vence = Number(exp);
  if (!trabajoIaValido(id) || !Number.isSafeInteger(vence) || vence < ahora) return false;
  return igual(mac(`medio|${id}|${vence}`, env), firma);
}

export async function leerMedioIa(id, ahora = Date.now()) {
  const store = getStore('estudio-ia-privada');
  const got = await store.getWithMetadata(`medio:${id}`, { type: 'arrayBuffer' });
  if (!got?.data) return null;
  const exp = Number(got.metadata?.exp || 0);
  if (exp && ahora > exp) return null;
  return { buffer: got.data, mime: String(got.metadata?.mime || 'application/octet-stream') };
}

function sinMediosGrandes(data) {
  const out = { ...data };
  for (const campo of ['audio_base64', 'video_base64', 'voz_base64', 'musica_base64', 'imagen_base64']) {
    if (out[campo] && String(out[campo]).length > 200) out[campo] = undefined;
  }
  return out;
}

export async function iniciarTrabajoIa(ruta, body, { fetchImpl = globalThis.fetch, env = process.env, ahoraMs = Date.now() } = {}) {
  const spec = RUTAS_IA[ruta];
  if (!spec) return { ok: false, status: 400, error: 'Ruta de la IA privada desconocida.' };
  if (!clave(env)) return { ok: false, status: 503, error: mensajeIaClaro(0, {}, spec.clase) };
  const cuerpo = cuerpoPuerta(ruta, body);
  if (!cuerpo) return { ok: false, status: 400, error: 'No se pudo armar el pedido.' };
  if (cuerpo.error) return { ok: false, status: 400, error: cuerpo.error };
  const base = urlClaseIa(spec.clase, env);
  if (!base) {
    const aviso = diagnosticoIa(env).clases[spec.clase]?.mensaje;
    return { ok: false, status: 500, error: aviso || 'La URL de la IA privada no es válida.' };
  }
  let status = 0;
  let data = {};
  try {
    const r = await fetchImpl(`${base}/v1/${spec.ruta}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${clave(env)}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(20000),
    });
    status = r.status;
    data = await r.json().catch(() => ({}));
  } catch (err) {
    console.warn('[ia-puerta] arranque', spec.ruta, err?.name || 'error');
    return { ok: false, status: 502, error: mensajeIaClaro(0, {}, spec.clase) };
  }
  console.log(`[ia-puerta] ${spec.ruta} status=${status} estado=${data.estado || '-'}`);
  if (!data.trabajo_id || data.estado === 'fallo' || data.ok === false) {
    return { ok: false, status: status || 502, error: mensajeIaClaro(status, data, spec.clase) };
  }
  if (!trabajoIaValido(data.trabajo_id)) {
    return { ok: false, status: 502, error: 'La IA privada devolvió un identificador que no se puede consultar.' };
  }
  return {
    ok: true,
    pendiente: true,
    clase: spec.clase,
    ruta: spec.ruta,
    trabajo_id: data.trabajo_id,
    iniciado_en: ahoraMs,
    tope_ms: spec.topeMs,
    sello: firmarSelloPuerta(spec.clase, spec.ruta, data.trabajo_id, ahoraMs, env),
    accion: spec.accion,
  };
}

export async function consultarTrabajoIa({
  clase,
  ruta,
  trabajoId,
  iniciadoEn,
  sello,
  fetchImpl = globalThis.fetch,
  env = process.env,
  ahoraMs = Date.now(),
} = {}) {
  if (!selloPuertaValido(clase, ruta, trabajoId, iniciadoEn, sello, env)) {
    return { ok: false, status: 400, error: 'Consulta no válida.' };
  }
  const spec = RUTAS_IA[ruta];
  const edad = ahoraMs - Number(iniciadoEn);
  if (edad > spec.topeMs + 60_000) {
    return { ok: true, usar_respaldo: false, estado: 'fallo', error: `La IA privada (${clase}) tardó demasiado. Puedes volver a intentarlo.` };
  }
  const base = urlClaseIa(clase, env);
  let status = 0;
  let data = {};
  try {
    const r = await fetchImpl(`${base}/v1/${ruta}/${encodeURIComponent(trabajoId)}`, {
      headers: { Authorization: `Bearer ${clave(env)}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(20000),
    });
    status = r.status;
    data = await r.json().catch(() => ({}));
  } catch (err) {
    console.warn('[ia-puerta] consulta', ruta, err?.name || 'error');
    if (edad >= spec.topeMs) {
      return { ok: true, estado: 'fallo', error: mensajeIaClaro(0, {}, clase) };
    }
    return {
      ok: true,
      estado: 'en_proceso',
      trabajo_id: trabajoId,
      despertando: true,
      aviso: mensajeIaClaro(0, {}, clase),
    };
  }
  if (status === 502 || status === 503 || status === 504) {
    if (edad >= spec.topeMs) {
      return { ok: true, estado: 'fallo', error: mensajeIaClaro(status, data, clase) };
    }
    return {
      ok: true,
      estado: 'en_proceso',
      trabajo_id: trabajoId,
      despertando: true,
      aviso: mensajeIaClaro(status, data, clase),
    };
  }
  if (status !== 200) {
    return { ok: true, estado: 'fallo', error: mensajeIaClaro(status, data, clase) };
  }
  if (data.estado === 'en_proceso') {
    return {
      ok: true,
      estado: 'en_proceso',
      trabajo_id: trabajoId,
      etapa: data.etapa || '',
      etapas: Array.isArray(data.etapas) ? data.etapas : [],
      hechas: data.hechas,
      total: data.total,
    };
  }
  if (data.estado !== 'listo') {
    return { ok: true, estado: 'fallo', error: mensajeIaClaro(status, data, clase) };
  }
  const entrega = sinMediosGrandes(data);
  entrega.estado = 'listo';
  entrega.ok = true;
  for (const campo of ['audio_base64', 'video_base64']) {
    const raw = String(data[campo] || '');
    if (!raw) continue;
    const mime = data.mime || (campo === 'video_base64' ? 'video/mp4' : 'audio/wav');
    if (raw.length <= MAX_B64) {
      entrega[campo] = raw;
      entrega.mime = mime;
      continue;
    }
    try {
      entrega[campo === 'video_base64' ? 'video_url' : 'audio_url'] = await guardarGrande(trabajoId, raw, mime);
      entrega.mime = mime;
    } catch (err) {
      console.warn('[ia-puerta] almacen', err?.name || 'error');
      return { ok: true, estado: 'fallo', error: 'El resultado es demasiado grande y no se pudo guardar.' };
    }
  }
  if (data.letra) entrega.letra = String(data.letra).slice(0, 8000);
  if (data.texto) entrega.texto = String(data.texto).slice(0, 8000);
  if (Array.isArray(data.segmentos)) entrega.segmentos = data.segmentos.slice(0, 400);
  if (data.duracion_s) entrega.duracion_s = data.duracion_s;
  if (Array.isArray(data.etapas)) entrega.etapas = data.etapas;
  return entrega;
}
