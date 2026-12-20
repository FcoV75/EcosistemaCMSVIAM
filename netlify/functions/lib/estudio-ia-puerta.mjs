/**
 * Puerta de la IA privada para voz, música y director.
 * La clave no se registra ni se manda al navegador.
 * El clip sigue en estudio-ia-privada.mjs y no se toca aquí.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { getStore } from '@netlify/blobs';
import { normalizarUrlIa } from './estudio-ia-privada.mjs';
import { cuerpoAvatarCatalogo, cuerpoVozCatalogo } from './estudio-voz-catalogo.mjs';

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
  musica: { clase: 'musica', ruta: 'musica', accion: 'estudio_ia_musica', topeMs: 20 * 60 * 1000 },
  mezcla: { clase: 'musica', ruta: 'mezcla', accion: 'estudio_ia_mezcla', topeMs: 5 * 60 * 1000 },
  partituras: { clase: 'musica', ruta: 'partituras', accion: 'estudio_ia_partituras', topeMs: 15 * 60 * 1000 },
  imagen: { clase: 'musica', ruta: 'imagen', accion: 'estudio_ia_imagen', topeMs: 8 * 60 * 1000 },
  director: { clase: 'director', ruta: 'director', accion: 'estudio_ia_director', topeMs: 45 * 60 * 1000 },
};

/** Tras el tope de trabajo, todavía se puede recoger una pieza que ya terminó. */
export const CONSULTA_RECUPERACION_MS = 2 * 60 * 60 * 1000;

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
 * Arranque en frío medido: 20.3 s en voz y 23.4 s en música.
 * Las funciones estudio-ia-* cortan a los 26 s, así que 25 s cabe y no reintenta el POST
 * (un reintento crearía otro trabajo si el primero ya se aceptó).
 */
export const ARRANQUE_FRIO_MS = 25_000;

/**
 * 1. URL propia de la clase, si está puesta (aunque sea inválida: no se ignora un error de configuración).
 * 2. El servicio Modal publicado de esa clase (voz-servir, musica-servir, director-servir).
 * IA_PRIVADA_URL es solo el Estudio (clips). No se usa aquí: el H100 no trae estas librerías.
 */
export function urlClaseIa(clase, env = process.env) {
  const nombre = ENV_POR_CLASE[clase];
  if (!nombre || !URLS_MODAL_DEFECTO[clase]) return '';
  const especifica = String(env[nombre] ?? '').trim();
  if (especifica) return normalizarUrlIa(especifica);
  return URLS_MODAL_DEFECTO[clase];
}

export function origenClaseIa(clase, env = process.env) {
  const nombre = ENV_POR_CLASE[clase];
  if (!nombre || !URLS_MODAL_DEFECTO[clase]) return 'invalida';
  const especifica = String(env[nombre] ?? '').trim();
  if (especifica) return normalizarUrlIa(especifica) ? nombre : 'invalida';
  return 'defecto';
}

export function diagnosticoIa(env = process.env) {
  const clavePresente = !!String(env.IA_PRIVADA_CLAVE || '').trim();
  const clases = {};
  for (const clase of Object.keys(ENV_POR_CLASE)) {
    const origen = origenClaseIa(clase, env);
    const lista = origen !== 'invalida';
    const nombre = NOMBRE_CLASE[clase] || clase;
    let mensaje = '';
    if (!clavePresente) {
      mensaje = 'El estudio no puede usar la IA en este momento. Inténtalo más tarde.';
    } else if (!lista) {
      mensaje = `El servicio de ${nombre} no está disponible ahora. Inténtalo más tarde.`;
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

function recogerMotivo(data) {
  return String(data?.motivo || data?.error || '');
}

function esRuidoTecnico(texto) {
  const t = String(texto || '');
  if (!t.trim()) return false;
  return /pytorch|untyped\s*storage|typedstorage|traceback|tqdm|\d{1,3}%\||unknown format|userwarning|futurewarning|deprecationwarning|runtimeerror|cuda (?:error|out of memory)|site-packages|file\s+"[^"]+\.py"|stack trace|errno\s*\d+|libsndfile|soundfile|wave\.error|\bffmpeg\b|\blibrosa\b|exception:|oserror|valueerror|typeerror|IA_PRIVADA_|Netlify/i.test(t);
}

function mensajeFalloArchivo(ruta, clase) {
  if (ruta === 'avatar') {
    return 'No pude crear el avatar con ese archivo. Usa una foto frontal clara, con el rostro bien visible, y vuelve a intentar.';
  }
  if (ruta === 'partituras') {
    return 'No pude leer ese audio. Usa un WAV estándar o un MP3 y vuelve a intentar.';
  }
  if (ruta === 'transcribir' || ruta === 'mezcla' || ruta === 'voz') {
    return 'No pude usar ese audio. Prueba con un WAV o un MP3 y vuelve a intentar.';
  }
  if (ruta === 'imagen') {
    return 'No pude generar la imagen. Revisa la descripción y vuelve a intentar.';
  }
  if (clase === 'director' || ruta === 'director') {
    return 'No pude armar la pieza. Revisa el tema y las fotos, y vuelve a intentar.';
  }
  const nombre = NOMBRE_CLASE[clase] || clase || 'estudio';
  return `El servicio de ${nombre} no pudo completar el trabajo. Vuelve a intentar en un momento.`;
}

function motivoParaUsuario(motivoCrudo, ruta, clase, env = process.env) {
  const original = String(motivoCrudo || '');
  const limpio = limpiar(original, env);
  if (!original.trim() && !limpio) return '';
  if (/unknown format/i.test(original) || /unknown format/i.test(limpio)) {
    if (ruta === 'avatar') {
      return 'No pude usar esa imagen o ese video. Usa una foto frontal clara o un MP4 y vuelve a intentar.';
    }
    return 'No pude leer ese audio. Usa un WAV estándar o un MP3 y vuelve a intentar.';
  }
  if (ruta === 'avatar' && /face|rostro|landmark|no face|mediapipe|imagen|photo|foto|video/i.test(original)) {
    return 'No pude usar esa imagen. Sube una foto frontal clara, con el rostro bien visible.';
  }
  if ((ruta === 'partituras' || ruta === 'transcribir' || ruta === 'mezcla')
    && /audio|wav|mp3|formato|decode|corrupt/i.test(original)
    && esRuidoTecnico(original)) {
    return ruta === 'partituras'
      ? 'No pude leer ese audio. Usa un WAV estándar o un MP3 y vuelve a intentar.'
      : 'No pude usar ese audio. Prueba con un WAV o un MP3 y vuelve a intentar.';
  }
  if (esRuidoTecnico(original) || esRuidoTecnico(limpio)) {
    return mensajeFalloArchivo(ruta, clase);
  }
  return limpio;
}

export function mensajeIaClaro(status, data, clase, ruta = '') {
  const nombre = NOMBRE_CLASE[clase] || clase || 'estudio';
  if (!clave()) return 'El estudio no puede usar la IA en este momento. Inténtalo más tarde.';
  if (status === 401) return 'El estudio no pudo autenticarse con la IA. Inténtalo más tarde.';
  if (status === 404) return `El servicio de ${nombre} no está disponible ahora. Inténtalo más tarde.`;
  if (status === 502 || status === 503 || status === 504 || status === 0) {
    return `El servicio de ${nombre} se está despertando o todavía no responde. Espera un momento y vuelve a intentar.`;
  }
  const crudo = recogerMotivo(data);
  const amable = motivoParaUsuario(crudo, ruta, clase);
  if (amable) return amable;
  return `El servicio de ${nombre} no pudo completar el trabajo. Vuelve a intentar.`;
}

function recortarB64(valor) {
  const s = String(valor || '').trim();
  if (!s) return '';
  if (s.length > MAX_ENTRADA) return '';
  return s;
}

function listaCorta(valor, max = 12, largo = 40) {
  const partes = Array.isArray(valor) ? valor : String(valor || '').split(/[,|/]/);
  const salida = [];
  for (const parte of partes) {
    const limpio = String(parte || '').trim().slice(0, largo);
    if (!limpio || salida.includes(limpio)) continue;
    salida.push(limpio);
    if (salida.length >= max) break;
  }
  return salida;
}

const COMPASES_PARTITURA = new Set(['4/4', '3/4', '6/8', '2/4']);
const PLANTILLAS_PARTITURA = new Set(['orquesta', 'salon', 'mariachi', 'jazz', 'rock', 'camara', 'banda']);

function cuerpoPartituras(body) {
  const audio = recortarB64(body.audio_base64);
  const trabajo = String(body.trabajo_musica || '').trim();
  if (body.audio_base64 && !audio) return { error: 'El audio es demasiado grande. Usa un MP3 o la canción recién generada.' };
  if (!audio && !trabajo) return { error: 'Sube un WAV o MP3, o indica la canción recién generada.' };
  if (!audio && !trabajoIaValido(trabajo)) return { error: 'La canción enlazada no se puede consultar.' };
  const compas = String(body.compas || '4/4');
  if (!COMPASES_PARTITURA.has(compas)) return { error: 'El compás es 4/4, 3/4, 6/8 o 2/4.' };
  const plantilla = String(body.plantilla || 'orquesta');
  if (!PLANTILLAS_PARTITURA.has(plantilla)) return { error: 'Elige una plantilla de la orquesta.' };
  const out = {
    compas,
    plantilla,
    compositor: String(body.compositor || 'VIAM / Francisco Valdez').trim().slice(0, 120) || 'VIAM / Francisco Valdez',
  };
  const titulo = String(body.titulo || '').trim().slice(0, 120);
  if (titulo) out.titulo = titulo;
  if (audio) out.audio_base64 = audio;
  else out.trabajo_musica = trabajo;
  const genero = String(body.genero || '').trim().slice(0, 80);
  const tonalidad = String(body.tonalidad || '').trim().slice(0, 40);
  if (genero) out.genero = genero;
  if (tonalidad) out.tonalidad = tonalidad;
  if (body.bpm !== undefined && body.bpm !== '' && body.bpm !== null) {
    const bpm = Math.round(Number(body.bpm));
    if (!Number.isFinite(bpm) || bpm < 40 || bpm > 220) return { error: 'El BPM va de 40 a 220.' };
    out.bpm = bpm;
  }
  return out;
}

export function cuerpoPuerta(ruta, body = {}) {
  const spec = RUTAS_IA[ruta];
  if (!spec) return null;
  if (ruta === 'voz') {
    const texto = String(body.texto || '').trim().slice(0, 4000);
    if (!texto) return { error: 'Escribe el texto de la locución.' };
    const out = {
      texto,
      idioma: 'es',
      formato: body.formato === 'mp3' ? 'mp3' : 'wav',
      ...cuerpoVozCatalogo(body),
    };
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
    const out = { idioma: 'es', ...cuerpoAvatarCatalogo(body, { audioPropio: !!audio }) };
    if (video) out.video_base64 = video;
    else out.imagen_base64 = imagen;
    if (texto) out.texto = texto;
    if (audio) out.audio_base64 = audio;
    return out;
  }
  if (ruta === 'letra') {
    const tema = String(body.tema || '').trim().slice(0, 500);
    if (!tema) return { error: 'Escribe el tema de la letra.' };
    const genero = String(body.genero || '').trim().slice(0, 80);
    const out = {
      tema,
      estilo: String(body.estilo || genero || 'balada').slice(0, 80),
      idioma: 'es',
      duracion_s: Math.max(30, Math.min(360, Math.round(Number(body.duracion_s) || 30))),
      tono: String(body.tono || 'cercano').slice(0, 40),
    };
    if (genero) out.genero = genero;
    return out;
  }
  if (ruta === 'musica') {
    const tema = String(body.tema || body.letra || '').trim().slice(0, 4000);
    if (!tema) return { error: 'Escribe el tema o la letra de la canción.' };
    const voz = String(body.voz_tipo || '').trim().slice(0, 40);
    const instrumental = body.instrumental === true || voz === 'instrumental';
    const maxDuracion = instrumental ? 480 : 360;
    const out = {
      tema: String(body.tema || '').trim().slice(0, 500) || tema.slice(0, 500),
      estilo: String(body.estilo || body.genero || 'pop latino').slice(0, 80),
      duracion_s: Math.max(30, Math.min(maxDuracion, Math.round(Number(body.duracion_s) || 30))),
      instrumental,
      formato: body.formato === 'mp3' ? 'mp3' : 'wav',
    };
    if (body.letra && !out.instrumental) out.letra = String(body.letra).slice(0, 4000);
    if (body.genero) out.genero = String(body.genero).slice(0, 80);
    if (voz) out.voz_tipo = voz;
    if (out.instrumental) delete out.letra;
    const indicaciones = String(body.indicaciones_compositor || '').trim().slice(0, 2000);
    if (indicaciones) out.indicaciones_compositor = indicaciones;
    const variante = String(body.variante_vocal || '').trim().slice(0, 80);
    if (variante && !out.instrumental) out.variante_vocal = variante;
    const instrumentos = listaCorta(body.instrumentacion);
    if (instrumentos.length) out.instrumentacion = instrumentos;
    if (body.bpm !== undefined && body.bpm !== '' && body.bpm !== null) {
      const bpm = Math.round(Number(body.bpm));
      if (!Number.isFinite(bpm) || bpm < 40 || bpm > 220) return { error: 'El BPM va de 40 a 220.' };
      out.bpm = bpm;
    }
    const tonalidad = String(body.tonalidad || '').trim().slice(0, 40);
    const energia = String(body.energia || '').trim().slice(0, 40);
    const animo = String(body.animo || '').trim().slice(0, 40);
    if (tonalidad) out.tonalidad = tonalidad;
    if (energia) out.energia = energia;
    if (animo) out.animo = animo;
    return out;
  }
  if (ruta === 'partituras') {
    return cuerpoPartituras(body);
  }
  if (ruta === 'imagen') {
    const prompt = String(body.prompt || '').trim().slice(0, 2000);
    if (!prompt) return { error: 'Describe la imagen.' };
    const width = Math.round(Number(body.width) || 1024);
    const height = Math.round(Number(body.height) || 1024);
    if (width < 256 || width > 1024 || height < 256 || height > 1024) {
      return { error: 'El tamaño va de 256 a 1024 px.' };
    }
    const lado = (n) => {
      const ajustado = n - (n % 16);
      return Math.max(256, Math.min(1024, ajustado));
    };
    return { prompt, width: lado(width), height: lado(height) };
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

function slotMedio(parte) {
  return String(parte || '').replace(/[^a-z0-9]/gi, '').slice(0, 24);
}

async function guardarGrande(id, b64, mime, parte = '') {
  const store = getStore('estudio-ia-privada');
  const exp = Date.now() + 60 * 60 * 1000;
  const slot = slotMedio(parte);
  const claveStore = slot ? `medio:${id}:${slot}` : `medio:${id}`;
  await store.set(claveStore, Buffer.from(b64, 'base64'), { metadata: { mime, exp } });
  const firma = mac(slot ? `medio|${id}|${slot}|${exp}` : `medio|${id}|${exp}`);
  const extra = slot ? `&parte=${encodeURIComponent(slot)}` : '';
  return `/.netlify/functions/estudio-ia-estado?descarga=${encodeURIComponent(id)}&exp=${exp}&firma=${encodeURIComponent(firma)}${extra}`;
}

export function firmaMedioValida(id, exp, firma, env = process.env, ahora = Date.now(), parte = '') {
  const vence = Number(exp);
  const slot = slotMedio(parte);
  if (!trabajoIaValido(id) || !Number.isSafeInteger(vence) || vence < ahora) return false;
  const mensaje = slot ? `medio|${id}|${slot}|${vence}` : `medio|${id}|${vence}`;
  return igual(mac(mensaje, env), firma);
}

export async function leerMedioIa(id, ahora = Date.now(), parte = '') {
  const store = getStore('estudio-ia-privada');
  const slot = slotMedio(parte);
  const claveStore = slot ? `medio:${id}:${slot}` : `medio:${id}`;
  const got = await store.getWithMetadata(claveStore, { type: 'arrayBuffer' });
  if (!got?.data) return null;
  const exp = Number(got.metadata?.exp || 0);
  if (exp && ahora > exp) return null;
  return { buffer: got.data, mime: String(got.metadata?.mime || 'application/octet-stream') };
}

function sinMediosGrandes(data) {
  const out = { ...data };
  for (const campo of ['audio_base64', 'video_base64', 'voz_base64', 'musica_base64', 'imagen_base64', 'paquete_base64']) {
    if (out[campo] && String(out[campo]).length > 200) out[campo] = undefined;
  }
  return out;
}

const TOPE_RESPUESTA = 3_500_000;

async function ponerBinario(id, parte, raw, mime, bolsa) {
  const texto = String(raw || '');
  if (!texto) return {};
  if (texto.length <= MAX_B64 && bolsa.restante >= texto.length) {
    bolsa.restante -= texto.length;
    return { base64: texto };
  }
  try {
    const url = await guardarGrande(id, texto, mime, parte);
    return { url };
  } catch (err) {
    console.warn('[ia-puerta] almacen', err?.name || 'error');
    return { fallo: true };
  }
}

async function piezaCliente(pieza, trabajoId, prefijo, bolsa, faltas) {
  const fuente = pieza && typeof pieza === 'object' ? pieza : {};
  const out = {
    instrumento: String(fuente.instrumento || '').slice(0, 80),
    pdf: String(fuente.pdf || '').slice(0, 160),
    musicxml: String(fuente.musicxml || '').slice(0, 160),
    mid: String(fuente.mid || '').slice(0, 160),
  };
  const formatos = [
    ['pdf_base64', 'pdf_url', 'application/pdf', 'pdf'],
    ['musicxml_base64', 'musicxml_url', 'application/vnd.recordare.musicxml+xml', 'xml'],
    ['mid_base64', 'mid_url', 'audio/midi', 'mid'],
  ];
  for (const [campoB64, campoUrl, mime, slot] of formatos) {
    const puesto = await ponerBinario(trabajoId, `${prefijo}${slot}`, fuente[campoB64], mime, bolsa);
    if (puesto.base64) out[campoB64] = puesto.base64;
    if (puesto.url) out[campoUrl] = puesto.url;
    if (puesto.fallo) faltas.push(`${prefijo}-${slot}`);
  }
  return out;
}

async function adjuntarPartituras(entrega, data, trabajoId) {
  const bolsa = { restante: TOPE_RESPUESTA };
  const faltas = [];
  const zip = await ponerBinario(trabajoId, 'zip', data.paquete_base64, 'application/zip', bolsa);
  if (zip.base64) entrega.paquete_base64 = zip.base64;
  if (zip.url) entrega.paquete_url = zip.url;
  if (zip.fallo) faltas.push('paquete');
  entrega.mime = data.mime || 'application/zip';
  if (data.partitura_general && typeof data.partitura_general === 'object') {
    entrega.partitura_general = await piezaCliente(data.partitura_general, trabajoId, 'general', bolsa, faltas);
  }
  const lista = Array.isArray(data.particellas) ? data.particellas.slice(0, 24) : [];
  entrega.particellas = [];
  for (let i = 0; i < lista.length; i += 1) {
    entrega.particellas.push(await piezaCliente(lista[i], trabajoId, `p${i}`, bolsa, faltas));
  }
  const copiar = [
    'titulo', 'compositor', 'genero', 'bpm', 'tonalidad', 'compas', 'plantilla', 'duracion_s',
    'modelo_separacion', 'licencia_separacion', 'modelo_transcripcion', 'licencia_transcripcion',
    'modelo_partitura', 'licencia_partitura', 'grabador', 'licencia_grabador',
  ];
  for (const campo of copiar) {
    if (data[campo] !== undefined && data[campo] !== null && data[campo] !== '') entrega[campo] = data[campo];
  }
  if (Array.isArray(data.instrumentos)) {
    entrega.instrumentos = data.instrumentos.slice(0, 24).map((nombre) => String(nombre).slice(0, 80));
  }
  const hayAlgo = !!(entrega.paquete_base64 || entrega.paquete_url
    || entrega.particellas.some((pieza) => pieza.pdf_base64 || pieza.pdf_url || pieza.mid_base64 || pieza.mid_url));
  if (!hayAlgo && faltas.length) {
    return { ok: true, estado: 'fallo', error: 'El resultado es demasiado grande y no se pudo guardar.' };
  }
  if (faltas.length) entrega.aviso = 'Algún archivo era demasiado grande y no se pudo guardar. El resto está listo.';
  return entrega;
}

async function adjuntarImagen(entrega, data, trabajoId) {
  const raw = String(data.imagen_base64 || '');
  entrega.mime = 'image/png';
  if (data.modelo) entrega.modelo = String(data.modelo).slice(0, 80);
  if (data.licencia) entrega.licencia = String(data.licencia).slice(0, 40);
  if (data.width) entrega.width = data.width;
  if (data.height) entrega.height = data.height;
  if (!raw) return entrega;
  if (raw.length <= MAX_B64) {
    entrega.imagen_base64 = raw;
    return entrega;
  }
  try {
    entrega.imagen_url = await guardarGrande(trabajoId, raw, 'image/png', 'imagen');
    return entrega;
  } catch (err) {
    console.warn('[ia-puerta] almacen', err?.name || 'error');
    return { ok: true, estado: 'fallo', error: 'El resultado es demasiado grande y no se pudo guardar.' };
  }
}

export async function iniciarTrabajoIa(ruta, body, { fetchImpl = globalThis.fetch, env = process.env, ahoraMs = Date.now() } = {}) {
  const spec = RUTAS_IA[ruta];
  if (!spec) return { ok: false, status: 400, error: 'Ruta de la IA privada desconocida.' };
  if (!clave(env)) return { ok: false, status: 503, error: mensajeIaClaro(0, {}, spec.clase, spec.ruta) };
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
      signal: AbortSignal.timeout(ARRANQUE_FRIO_MS),
    });
    status = r.status;
    data = await r.json().catch(() => ({}));
  } catch (err) {
    console.warn('[ia-puerta] arranque', spec.ruta, err?.name || 'error');
    return { ok: false, status: 502, error: mensajeIaClaro(0, {}, spec.clase, spec.ruta) };
  }
  console.log(`[ia-puerta] ${spec.ruta} status=${status} estado=${data.estado || '-'}`);
  if (!data.trabajo_id || data.estado === 'fallo' || data.ok === false) {
    return { ok: false, status: status || 502, error: mensajeIaClaro(status, data, spec.clase, spec.ruta) };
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

function textoAvance(valor, tope = 240) {
  const texto = String(valor || '').replace(/\s+/g, ' ').trim();
  return texto ? texto.slice(0, tope) : '';
}

function copiarAvanceDirector(destino, data = {}) {
  const etapa = textoAvance(data.etapa, 80);
  if (etapa) destino.etapa = etapa;
  const detalle = textoAvance(data.detalle || data.subetapa || data.mensaje || data.aviso);
  if (detalle) destino.detalle = detalle;
  if (data.aviso) destino.aviso = textoAvance(data.aviso);
  if (data.mensaje) destino.mensaje = textoAvance(data.mensaje);
  if (data.subetapa) destino.subetapa = textoAvance(data.subetapa, 80);
  const progreso = Number(data.progreso);
  if (Number.isFinite(progreso)) destino.progreso = progreso;
  if (Number.isFinite(Number(data.hechas))) destino.hechas = Number(data.hechas);
  if (Number.isFinite(Number(data.total))) destino.total = Number(data.total);
  if (Array.isArray(data.etapas)) {
    destino.etapas = data.etapas.slice(0, 24).map((etapa) => {
      const item = {
        id: textoAvance(etapa?.id || etapa?.nombre, 40),
        estado: textoAvance(etapa?.estado, 40) || 'pendiente',
      };
      const extra = textoAvance(etapa?.detalle || etapa?.mensaje || etapa?.aviso);
      if (extra) item.detalle = extra;
      const hecho = Number(etapa?.hechas ?? etapa?.progreso);
      const total = Number(etapa?.total);
      if (Number.isFinite(hecho)) item.hechas = hecho;
      if (Number.isFinite(total)) item.total = total;
      return item;
    }).filter((etapa) => etapa.id);
  }
  return destino;
}

function avanceEnProceso(trabajoId, data = {}) {
  return copiarAvanceDirector({
    ok: true,
    estado: 'en_proceso',
    trabajo_id: trabajoId,
    etapa: '',
    etapas: [],
  }, data);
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
  const vencido = edad >= spec.topeMs;
  const fueraDeRecuperacion = edad > spec.topeMs + CONSULTA_RECUPERACION_MS;
  if (fueraDeRecuperacion) {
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
    if (vencido) {
      return { ok: true, estado: 'fallo', error: `La IA privada (${clase}) tardó demasiado. Puedes volver a intentarlo.` };
    }
    return {
      ok: true,
      estado: 'en_proceso',
      trabajo_id: trabajoId,
      despertando: true,
      transitorio: true,
      aviso: mensajeIaClaro(0, {}, clase, ruta),
    };
  }
  if (status === 502 || status === 503 || status === 504) {
    if (vencido) {
      return { ok: true, estado: 'fallo', error: mensajeIaClaro(status, data, clase, ruta) };
    }
    return {
      ok: true,
      estado: 'en_proceso',
      trabajo_id: trabajoId,
      despertando: true,
      transitorio: true,
      aviso: mensajeIaClaro(status, data, clase, ruta),
    };
  }
  if (status !== 200) {
    return { ok: true, estado: 'fallo', error: mensajeIaClaro(status, data, clase, ruta) };
  }
  if (data.estado === 'en_proceso') {
    if (vencido) {
      return { ok: true, estado: 'fallo', error: `La IA privada (${clase}) tardó demasiado. Puedes volver a intentarlo.` };
    }
    return avanceEnProceso(trabajoId, data);
  }
  if (data.estado !== 'listo') {
    return { ok: true, estado: 'fallo', error: mensajeIaClaro(status, data, clase, ruta) };
  }
  const entrega = sinMediosGrandes(data);
  entrega.estado = 'listo';
  entrega.ok = true;
  entrega.trabajo_id = trabajoId;
  delete entrega.paquete_base64;
  delete entrega.partitura_general;
  delete entrega.particellas;
  delete entrega.imagen_base64;
  delete entrega.archivo;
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
  copiarAvanceDirector(entrega, data);
  if (data.voz_id) entrega.voz_id = String(data.voz_id).slice(0, 40);
  if (data.voz_etiqueta) entrega.voz_etiqueta = String(data.voz_etiqueta).slice(0, 80);
  if (data.tesitura) entrega.tesitura = String(data.tesitura).slice(0, 80);
  if (data.emocion) entrega.emocion = String(data.emocion).slice(0, 40);
  if (ruta === 'imagen') return adjuntarImagen(entrega, data, trabajoId);
  if (ruta === 'partituras') return adjuntarPartituras(entrega, data, trabajoId);
  return entrega;
}
