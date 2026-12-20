/**
 * Registro del Estudio VIAM Creativo.
 * Las pestañas nativas siguen en video_diamante.html.
 * Cada herramienta nueva de la IA privada es una entrada de CAPACIDADES_IA:
 * pestaña, campos, función Netlify y ruta. El navegador no conoce IA_PRIVADA_CLAVE
 * ni llama a Modal: solo habla con /.netlify/functions/ y consulta por trabajo_id.
 *
 * Imagen FLUX.2-klein-4B y Partituras salen de la clase música
 * (IA_PRIVADA_MUSICA_URL). Si esa variable falta, se usa musica-servir,
 * no IA_PRIVADA_URL. Transcripción, Búsqueda y Chat siguen reservadas:
 * completa la entrada (pestana: true, campos, funcion) sin copiar el polling.
 */
export const PESTANAS_NATIVAS = [
  { id: 'imagen', etiqueta: '🖼️ Imagen IA', tipo: 'nativo' },
  { id: 'letra', etiqueta: '🎙️ Discurso / texto', tipo: 'nativo' },
  { id: 'voz', etiqueta: '🗣️ Voz IA', tipo: 'nativo' },
  { id: 'movimiento', etiqueta: '🎥 Movimiento', tipo: 'nativo' },
  { id: 'clip', etiqueta: '✨ Clip IA', tipo: 'nativo' },
  { id: 'midi', etiqueta: '🎹 MIDI', tipo: 'nativo' },
  { id: 'alldiamante', etiqueta: '💎 AllDiamante', tipo: 'nativo' },
];

/** Duración de canciones en Música: 30 s mínimo; 6 min cantada; 8 min instrumental. */
export const DURACION_MUSICA_MIN_S = 30;
export const DURACION_MUSICA_CANTADA_MAX_S = 360;
export const DURACION_MUSICA_INSTRUMENTAL_MAX_S = 480;
export const TOPE_SONDEO_MUSICA_MS = 20 * 60 * 1000;
export const TOPE_SONDEO_DIRECTOR_MS = 45 * 60 * 1000;
export const TOPE_SONDEO_DEFECTO_MS = 8 * 60 * 1000;
export const ESTANCAMIENTO_DIRECTOR_MS = 20 * 60 * 1000;
export const VENTANA_REANUDAR_MS = 8 * 60 * 1000;

const TOPES_SONDEO_RUTA = {
  voz: 5 * 60 * 1000,
  transcribir: 5 * 60 * 1000,
  avatar: 8 * 60 * 1000,
  letra: 5 * 60 * 1000,
  musica: TOPE_SONDEO_MUSICA_MS,
  mezcla: 5 * 60 * 1000,
  partituras: 15 * 60 * 1000,
  imagen: 8 * 60 * 1000,
  director: TOPE_SONDEO_DIRECTOR_MS,
};

export function topeSondeoMs(meta = {}) {
  const ruta = String(meta.ruta || meta.clase || '');
  const porRuta = TOPES_SONDEO_RUTA[ruta]
    || (ruta === 'musica' ? TOPE_SONDEO_MUSICA_MS : TOPE_SONDEO_DEFECTO_MS);
  const pedido = Number(meta.tope_ms);
  if (Number.isFinite(pedido) && pedido > 0 && pedido < 60_000) return pedido;
  return Math.max(Number.isFinite(pedido) && pedido > 0 ? pedido : 0, porRuta);
}

export function huellaProgresoTrabajo(data = {}) {
  const etapas = Array.isArray(data.etapas)
    ? data.etapas.map((e) => `${e?.id || e?.nombre || ''}:${e?.estado || ''}:${e?.detalle || ''}:${e?.hechas ?? ''}`).join('|')
    : '';
  return [
    data.estado || '',
    data.etapa || '',
    data.subetapa || '',
    data.detalle || '',
    data.mensaje || '',
    data.hechas ?? '',
    data.total ?? '',
    data.progreso ?? '',
    etapas,
  ].join('~');
}

export function esErrorSondeoTransitorio(err, data = {}) {
  if (data?.transitorio || data?.despertando) return true;
  const status = Number(err?.status || data?.status || 0);
  if (status === 429 || status === 502 || status === 503 || status === 504) return true;
  const msg = String(err?.message || data?.error || data?.aviso || '');
  if (!msg) return false;
  if (/tardó demasiado|Consulta no válida|cancelad|no completó|no pudo autenticarse|Se requiere token|Token inválido/i.test(msg)) {
    return false;
  }
  return /no hay conexión|despertando|Failed to fetch|NetworkError|network|timeout|ECONNRESET|502|503|504|temporal|todavía no responde|se cortó un momento/i.test(msg);
}

export function textoEstadoSondeo(data = {}, seg = 0, cap = {}) {
  const elapsed = Number.isFinite(Number(seg)) ? Math.max(0, Math.round(Number(seg))) : 0;
  const etapa = String(data.etapa || data.subetapa || '').trim();
  const detalle = String(data.detalle || data.mensaje || data.aviso || '').trim();
  const partes = [];
  if (data.despertando || data.transitorio) {
    partes.push(cap.id === 'director' || cap.ruta === 'director' || data.clase === 'director'
      ? 'El director se está despertando o reconectando'
      : 'La IA privada se está despertando');
  } else if (cap.id === 'director' || cap.ruta === 'director') {
    partes.push('El director sigue trabajando');
  } else {
    partes.push('Trabajando');
  }
  if (etapa) partes.push(`etapa ${etapa}`);
  if (detalle && detalle !== etapa) partes.push(detalle);
  partes.push(`${elapsed} s`);
  return `${partes.join(' · ')}.`;
}

export function formatoDuracionMusica(segundos) {
  const n = Math.max(0, Math.round(Number(segundos) || 0));
  const minutos = Math.floor(n / 60);
  const resto = n % 60;
  return `${minutos}:${String(resto).padStart(2, '0')}`;
}

export function esPedidoInstrumental(valores = {}) {
  return valores.instrumental === true || String(valores.voz_tipo || '').trim() === 'instrumental';
}

export function maxDuracionMusica(instrumental) {
  return instrumental ? DURACION_MUSICA_INSTRUMENTAL_MAX_S : DURACION_MUSICA_CANTADA_MAX_S;
}

export function ajustarDuracionMusica(segundos, instrumental) {
  const max = maxDuracionMusica(!!instrumental);
  const n = Math.round(Number(segundos));
  const pedido = Number.isFinite(n) ? n : DURACION_MUSICA_MIN_S;
  const valor = Math.max(DURACION_MUSICA_MIN_S, Math.min(max, pedido));
  return {
    valor,
    max,
    instrumental: !!instrumental,
    recortado: Number.isFinite(n) && n > max,
    bajoMinimo: Number.isFinite(n) && n < DURACION_MUSICA_MIN_S,
  };
}

export function textoLecturaDuracionMusica(segundos, instrumental) {
  const max = maxDuracionMusica(!!instrumental);
  const modo = instrumental ? 'instrumental' : 'canción cantada';
  return `${formatoDuracionMusica(segundos)} · máximo ${formatoDuracionMusica(max)} en ${modo}`;
}

export const GENEROS_CANCION = [
  ['Pop', 'Pop'],
  ['Electrónica/Techno', 'Electrónica/Techno'],
  ['Kizomba', 'Kizomba'],
  ['Balada romántica', 'Balada romántica'],
  ['Rock', 'Rock'],
  ['Mariachi/Regional Mexicano', 'Mariachi/Regional Mexicano'],
  ['Salsa', 'Salsa'],
  ['Cumbia', 'Cumbia'],
  ['Bolero', 'Bolero'],
  ['Jazz', 'Jazz'],
  ['Orquestal/Sinfónica', 'Orquestal/Sinfónica'],
  ['Urbano/Reggaetón', 'Urbano/Reggaetón'],
  ['Bachata', 'Bachata'],
];

const VOCES_TIPO = [
  ['femenina', 'Femenina'],
  ['masculina', 'Masculina'],
  ['dúo', 'Dúo'],
  ['coro mixto', 'Coro mixto'],
  ['instrumental', 'Instrumental'],
];

const REGISTROS_VOCALES = [
  ['', 'Sin registro'],
  ['soprano', 'Soprano'],
  ['mezzosoprano', 'Mezzosoprano'],
  ['contralto', 'Contralto'],
  ['tenor', 'Tenor'],
  ['barítono', 'Barítono'],
  ['bajo', 'Bajo'],
];

const ESTILOS_VOCALES = [
  ['', 'Sin estilo'],
  ['melódica', 'Melódica'],
  ['potente', 'Potente'],
  ['íntima/suave', 'Íntima/suave'],
  ['operística', 'Operística'],
  ['rasgada/rock', 'Rasgada/rock'],
  ['romántica', 'Romántica'],
  ['urbana', 'Urbana'],
];

const INSTRUMENTOS_FINOS = [
  ['piano de cola', 'Piano de cola'],
  ['cuerdas orquestales', 'Cuerdas orquestales'],
  ['metales', 'Metales'],
  ['trompeta', 'Trompeta'],
  ['trompetas', 'Trompetas'],
  ['saxofón', 'Saxofón'],
  ['guitarra acústica', 'Guitarra acústica'],
  ['guitarra eléctrica', 'Guitarra eléctrica'],
  ['bajo', 'Bajo'],
  ['batería', 'Batería'],
  ['percusión', 'Percusión'],
  ['sintetizador', 'Sintetizador'],
];

const ENERGIAS = [
  ['', 'Sin especificar'],
  ['baja', 'Baja'],
  ['media', 'Media'],
  ['alta', 'Alta'],
];

const ANIMOS = [
  ['', 'Sin especificar'],
  ['romántico', 'Romántico'],
  ['íntimo', 'Íntimo'],
  ['festivo', 'Festivo'],
  ['alegre', 'Alegre'],
  ['nostálgico', 'Nostálgico'],
  ['solemne', 'Solemne'],
  ['enérgico', 'Enérgico'],
];

const COMPASES = [
  ['4/4', '4/4'],
  ['3/4', '3/4'],
  ['6/8', '6/8'],
  ['2/4', '2/4'],
];

const PLANTILLAS_PARTITURA = [
  ['orquesta', 'Orquesta'],
  ['salon', 'Salón'],
  ['mariachi', 'Mariachi'],
  ['jazz', 'Jazz'],
  ['rock', 'Rock'],
  ['camara', 'Cámara'],
  ['banda', 'Banda'],
];

const TAMAÑOS_IMAGEN = [
  ['512', '512'],
  ['768', '768'],
  ['1024', '1024'],
];

const TONOS_LETRA = [
  ['cercano', 'Cercano'],
  ['inspirador', 'Inspirador'],
  ['nostálgico', 'Nostálgico'],
  ['festivo', 'Festivo'],
];

export {
  VOCES_IA,
  EMOCIONES_IA,
  VOZ_IA_DEFECTO,
  EMOCION_IA_DEFECTO,
  VELOCIDAD_IA_MIN,
  VELOCIDAD_IA_MAX,
  VELOCIDAD_IA_DEFECTO,
  EXPRESIVIDAD_AVATAR_DEFECTO,
  MOVIMIENTO_CABEZA_DEFECTO,
  resolverVozIa,
  resolverEmocionIa,
  clampVelocidadIa,
  clampUnidadIa,
  opcionesVocesIaAgrupadas,
  opcionesEmocionesIa,
  estiloRespaldoVoz,
  cuerpoAvatarCatalogo,
} from './netlify/functions/lib/estudio-voz-catalogo.mjs';

import {
  VOCES_IA,
  EMOCIONES_IA,
  VOZ_IA_DEFECTO,
  EMOCION_IA_DEFECTO,
  VELOCIDAD_IA_MIN,
  VELOCIDAD_IA_MAX,
  VELOCIDAD_IA_DEFECTO,
  EXPRESIVIDAD_AVATAR_DEFECTO,
  MOVIMIENTO_CABEZA_DEFECTO,
  opcionesVocesIaAgrupadas,
  opcionesEmocionesIa,
  resolverVozIa,
  resolverEmocionIa,
  clampVelocidadIa,
  clampUnidadIa,
  estiloRespaldoVoz,
  cuerpoAvatarCatalogo,
} from './netlify/functions/lib/estudio-voz-catalogo.mjs';

export const CAPACIDADES_IA = {
  letra: {
    id: 'letra',
    tabId: 'ia-letra',
    pestana: true,
    etiqueta: '📝 Letra',
    clase: 'musica',
    ruta: 'letra',
    funcion: 'estudio-ia-musica',
    boton: 'Generar letra',
    ayuda: 'Letra en español con verso y coro, a partir de un tema y uno de los 13 géneros. Cuando esté lista puedes pasarla a Música. No es el discurso de la pestaña Discurso / texto.',
    campos: [
      { name: 'tema', tipo: 'text', label: 'Tema', required: true, placeholder: 'Ej: un anillo que vuelve a quien lo cuida' },
      { name: 'genero', tipo: 'select', label: 'Género', value: 'Balada romántica', options: GENEROS_CANCION, ancho: 'medio' },
      { name: 'tono', tipo: 'select', label: 'Tono', value: 'cercano', options: TONOS_LETRA, ancho: 'medio' },
      { name: 'duracion_s', tipo: 'number', label: 'Duración de referencia (30 s–6 min)', min: 30, max: 360, value: 30 },
    ],
    acciones: [
      { id: 'pasar-musica', etiqueta: '🎵 Usar esta letra en Música', oculto: true },
    ],
  },
  musica: {
    id: 'musica',
    tabId: 'ia-musica',
    pestana: true,
    etiqueta: '🎵 Música',
    clase: 'musica',
    ruta: 'musica',
    funcion: 'estudio-ia-musica',
    boton: 'Generar canción',
    ayuda: 'Canción con letra o instrumental. Elige de 30 segundos a 6 minutos si lleva voz, o hasta 8 minutos si es instrumental. Género y voz bastan para un pedido simple; el resto está en opciones avanzadas. Si subes una locución, al terminar se mezcla con la música (la música queda más baja). No se alarga el audio para fingir otra duración.',
    campos: [
      { name: 'tema', tipo: 'text', label: 'Tema', required: true, placeholder: 'De qué trata la canción' },
      { name: 'genero', tipo: 'select', label: 'Género', value: 'Pop', options: GENEROS_CANCION, ancho: 'medio' },
      { name: 'voz_tipo', tipo: 'select', label: 'Voz', value: 'femenina', options: VOCES_TIPO, ancho: 'medio' },
      { name: 'duracion_s', tipo: 'duracion', label: 'Duración', min: 30, max: 360, value: 30, ancho: 'medio' },
      { name: 'formato', tipo: 'select', label: 'Formato', value: 'wav', options: [['wav', 'WAV'], ['mp3', 'MP3']], ancho: 'medio' },
      { name: 'letra', tipo: 'textarea', label: 'Letra (opcional)', placeholder: 'Vacío: la IA escribe la letra. O tráela desde la pestaña Letra.' },
      { name: 'indicaciones_compositor', tipo: 'textarea', label: 'Indicaciones del compositor (opcional)', placeholder: 'Ej.: Inicio instrumental corto de piano, primera estrofa recitada, coro cantado con fuerza, solo de guitarra a la mitad y final instrumental largo con violín...' },
      { name: 'instrumental', tipo: 'checkbox', label: 'Instrumental, sin canto' },
      { name: 'registro_vocal', tipo: 'select', label: 'Registro vocal', value: '', options: REGISTROS_VOCALES, ancho: 'medio', avanzado: true },
      { name: 'estilo_vocal', tipo: 'select', label: 'Estilo vocal', value: '', options: ESTILOS_VOCALES, ancho: 'medio', avanzado: true },
      { name: 'instrumentacion', tipo: 'checks', label: 'Instrumentación', options: INSTRUMENTOS_FINOS, avanzado: true },
      { name: 'bpm', tipo: 'number', label: 'BPM (40–220, opcional)', min: 40, max: 220, ancho: 'medio', avanzado: true },
      { name: 'tonalidad', tipo: 'text', label: 'Tonalidad', placeholder: 'La menor', ancho: 'medio', avanzado: true },
      { name: 'energia', tipo: 'select', label: 'Energía', value: '', options: ENERGIAS, ancho: 'medio', avanzado: true },
      { name: 'animo', tipo: 'select', label: 'Ánimo', value: '', options: ANIMOS, ancho: 'medio', avanzado: true },
      { name: 'voz_base64', tipo: 'file', accept: 'audio/*', label: 'Locución para mezclar al terminar (opcional)' },
      { name: 'volumen_musica', tipo: 'number', label: 'Volumen de la música en la mezcla (0 a 1)', min: 0, max: 1, step: 0.05, value: 0.25 },
    ],
    acciones: [
      { id: 'riel-fondo', etiqueta: '🎹 Poner en el riel de fondo', oculto: true },
      { id: 'sacar-partituras', etiqueta: '🎼 Sacar partituras de esta canción', oculto: true },
    ],
  },
  partituras: {
    id: 'partituras',
    tabId: 'ia-partituras',
    pestana: true,
    etiqueta: '🎼 Partituras / Orquesta',
    clase: 'musica',
    ruta: 'partituras',
    funcion: 'estudio-ia-musica',
    boton: 'Sacar partituras',
    ayuda: 'Partitura general para el director y una particella por instrumento (PDF, MusicXML y MIDI). Sube un WAV o MP3 de hasta 4 MB, o trae la canción recién generada en Música: esa no se vuelve a subir. La duración que verás es la del audio, sin estirarla.',
    campos: [
      { name: 'audio_base64', tipo: 'file', accept: 'audio/wav,audio/mpeg,audio/mp3,.wav,.mp3', label: 'Audio WAV o MP3' },
      { name: 'titulo', tipo: 'text', label: 'Título', placeholder: 'El anillo', ancho: 'medio' },
      { name: 'compositor', tipo: 'text', label: 'Compositor', value: 'VIAM / Francisco Valdez', ancho: 'medio' },
      { name: 'genero', tipo: 'text', label: 'Género', placeholder: 'Balada', ancho: 'medio' },
      { name: 'bpm', tipo: 'number', label: 'BPM (opcional, 40–220)', min: 40, max: 220, ancho: 'medio' },
      { name: 'tonalidad', tipo: 'text', label: 'Tonalidad', placeholder: 'La menor', ancho: 'medio' },
      { name: 'compas', tipo: 'select', label: 'Compás', value: '4/4', options: COMPASES, ancho: 'medio' },
      { name: 'plantilla', tipo: 'select', label: 'Plantilla', value: 'orquesta', options: PLANTILLAS_PARTITURA },
    ],
  },
  imagen_flux: {
    id: 'imagen-flux',
    tabId: 'ia-imagen',
    pestana: true,
    etiqueta: '🖼️ Imagen IA (FLUX.2-klein-4B)',
    clase: 'musica',
    ruta: 'imagen',
    funcion: 'estudio-ia-musica',
    boton: 'Generar imagen',
    ayuda: 'PNG con FLUX.2-klein-4B, servido en la URL de música. El tamaño se ajusta a múltiplos de 16, entre 256 y 1024. La clave no sale del servidor.',
    campos: [
      { name: 'prompt', tipo: 'textarea', label: 'Descripción', required: true, placeholder: 'un anillo sobre la mesa, luz de tarde' },
      { name: 'width', tipo: 'select', label: 'Ancho', value: '1024', options: TAMAÑOS_IMAGEN, ancho: 'medio' },
      { name: 'height', tipo: 'select', label: 'Alto', value: '1024', options: TAMAÑOS_IMAGEN, ancho: 'medio' },
    ],
  },
  avatar: {
    id: 'avatar',
    tabId: 'ia-avatar',
    pestana: true,
    etiqueta: '🧑 Avatares / Lip-sync',
    clase: 'voz',
    ruta: 'avatar',
    funcion: 'estudio-ia-voz',
    boton: 'Generar avatar',
    ayuda: 'Lip-sync con una foto o un video. Si escribes el texto, elige voz, emoción y velocidad. Si subes tu audio, se usa tal cual. La expresividad facial y el movimiento de cabeza se aplican en ambos casos. El video dura lo que dure esa toma: no se estira.',
    campos: [
      { name: 'medio_base64', tipo: 'file', accept: 'image/*,video/mp4,video/webm', label: 'Foto o video del avatar', required: true },
      { name: 'texto', tipo: 'textarea', label: 'Texto que debe decir', placeholder: 'O sube un audio debajo, si ya tienes la voz.' },
      { name: 'audio_base64', tipo: 'file', accept: 'audio/*', label: 'Audio propio (opcional)' },
      { name: 'aviso_audio', tipo: 'nota', label: 'Si no subes un audio propio, el avatar habla con la voz, la emoción y la velocidad que elijas. Si subes tu audio, se usa el original y no se genera otra voz.' },
      { name: 'voz', tipo: 'select', label: 'Voz y tipo', value: VOZ_IA_DEFECTO, options: opcionesVocesIaAgrupadas('avatar'), ancho: 'medio', avatarTts: true },
      { name: 'emocion', tipo: 'select', label: 'Emoción', value: EMOCION_IA_DEFECTO, options: opcionesEmocionesIa(), ancho: 'medio', avatarTts: true },
      { name: 'velocidad', tipo: 'rango', label: 'Velocidad', min: VELOCIDAD_IA_MIN, max: VELOCIDAD_IA_MAX, step: 0.05, value: VELOCIDAD_IA_DEFECTO, lectura: 'velocidad', avatarTts: true },
      { name: 'expresividad', tipo: 'rango', label: 'Expresividad facial', min: 0, max: 1, step: 0.05, value: EXPRESIVIDAD_AVATAR_DEFECTO, lectura: 'unidad', ancho: 'medio' },
      { name: 'movimiento_cabeza', tipo: 'rango', label: 'Movimiento de cabeza', min: 0, max: 1, step: 0.05, value: MOVIMIENTO_CABEZA_DEFECTO, lectura: 'unidad', ancho: 'medio' },
    ],
    acciones: [
      { id: 'pizarra', etiqueta: '➕ Añadir a la pizarra', oculto: true },
    ],
  },
  director: {
    id: 'director',
    tabId: 'ia-director',
    pestana: true,
    etiqueta: '🎬 Director',
    clase: 'director',
    ruta: 'director',
    funcion: 'estudio-ia-director',
    reanudar: true,
    almacenamiento: 'viam-estudio-director',
    boton: 'Generar pieza',
    ayuda: 'Pieza de 30 a 60 segundos (canción, minidrama o anuncio). El avance muestra solo las etapas que reporta el director, sin simular porcentaje. Puede tardar 20–45 minutos, sobre todo en el arranque de clips; si cierras la página, este navegador reanuda la consulta.',
    campos: [
      { name: 'tema', tipo: 'textarea', label: 'Tema de la pieza', required: true, placeholder: 'Qué debe contar la pieza, en una o dos frases.' },
      { name: 'tipo', tipo: 'select', label: 'Tipo', value: 'minidrama', options: [['minidrama', 'Minidrama'], ['video_cancion', 'Video canción'], ['anuncio', 'Anuncio']], ancho: 'medio' },
      { name: 'formato', tipo: 'select', label: 'Formato', value: '9:16', options: [['9:16', 'Vertical 9:16'], ['16:9', 'Horizontal 16:9']], ancho: 'medio' },
      { name: 'duracion_s', tipo: 'number', label: 'Duración (30–60 s)', min: 30, max: 60, value: 30, ancho: 'medio' },
      { name: 'estilo', tipo: 'text', label: 'Estilo visual (opcional)', ancho: 'medio' },
      { name: 'marca', tipo: 'text', label: 'Marca', value: 'AllDiamanteAI', ancho: 'medio' },
      { name: 'producto', tipo: 'text', label: 'Producto (opcional)', ancho: 'medio' },
      { name: 'personaje', tipo: 'text', label: 'Nombre del personaje (opcional)' },
      { name: 'imagen_producto_base64', tipo: 'file', accept: 'image/*', label: 'Foto del producto (opcional)' },
      { name: 'subtitulos', tipo: 'checkbox', label: 'Pedir subtítulos' },
    ],
    acciones: [
      { id: 'pizarra', etiqueta: '➕ Añadir a la pizarra', oculto: true },
    ],
  },
  mezcla: {
    id: 'mezcla',
    pestana: false,
    clase: 'musica',
    ruta: 'mezcla',
    funcion: 'estudio-ia-musica',
    nota: 'Se dispara desde Música cuando hay locución. No es una pestaña propia.',
  },
  transcribir: {
    id: 'transcribir',
    pestana: false,
    etiqueta: '🎙️ Transcripción',
    clase: 'voz',
    ruta: 'transcribir',
    funcion: 'estudio-ia-voz',
    nota: 'Ya vive en AllDiamante. Una pestaña propia es pestana: true más sus campos.',
    campos: [],
  },
  busqueda: {
    id: 'busqueda',
    pestana: false,
    etiqueta: '🔎 Búsqueda',
    clase: 'estudio',
    ruta: 'busqueda',
    funcion: null,
    nota: 'Reservada. No llama a ningún servicio hasta tener ruta y función.',
    campos: [],
  },
  chat: {
    id: 'chat',
    pestana: false,
    etiqueta: '💬 Chat',
    clase: 'estudio',
    ruta: 'chat',
    funcion: null,
    nota: 'Reservada. El asistente de Video Diamante sigue en su diálogo, aparte de este registro.',
    campos: [],
  },
};

const GLOSA_ESTADO = {
  pendiente: 'en espera',
  en_proceso: 'en curso',
  listo: 'lista',
  fallo: 'no se pudo',
  error: 'no se pudo',
};

const resultados = new Map();
const consultasEnCurso = new Set();

export function conCapacidad(extra, base = CAPACIDADES_IA) {
  if (!extra?.id) throw new Error('La capacidad necesita id.');
  return { ...base, [extra.id]: { ...extra } };
}

export function pestanasVisibles(capacidades = CAPACIDADES_IA, nativas = PESTANAS_NATIVAS) {
  const ia = Object.values(capacidades)
    .filter((cap) => cap && cap.pestana === true && cap.tabId)
    .map((cap) => ({
      id: cap.tabId,
      etiqueta: cap.etiqueta,
      tipo: 'ia',
      capacidad: cap.id,
    }));
  const corte = nativas.findIndex((p) => p.id === 'alldiamante');
  if (corte < 0) return [...nativas, ...ia];
  return [...nativas.slice(0, corte), ...ia, ...nativas.slice(corte)];
}

export function capacidadPorTab(tabId, capacidades = CAPACIDADES_IA) {
  return Object.values(capacidades).find((cap) => cap.tabId === tabId) || null;
}

export function navegar(estado, id) {
  const pestanas = estado?.pestanas || [];
  if (!pestanas.some((p) => p.id === id)) {
    return { ...estado, error: 'Pestaña desconocida.' };
  }
  return { pestanas, activa: id, error: '' };
}

function escaparHtml(valor) {
  return String(valor ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
}

function rango(valor, min, max) {
  const n = Number(valor);
  if (!Number.isFinite(n)) return { ok: false };
  const redondo = Math.round(n * 100) / 100;
  if (redondo < min || redondo > max) return { ok: false, valor: redondo };
  return { ok: true, valor: redondo };
}

function enteroEnRango(valor, min, max) {
  const n = Math.round(Number(valor));
  if (!Number.isFinite(n) || n < min || n > max) return { ok: false, valor: n };
  return { ok: true, valor: n };
}

function listaValores(valor, max, largo) {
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

function ajustarLadoImagen(valor) {
  const n = Math.round(Number(valor));
  if (!Number.isFinite(n) || n < 256 || n > 1024) return { ok: false, valor: n };
  const ajustado = n - (n % 16);
  if (ajustado < 256) return { ok: false, valor: ajustado };
  return { ok: true, valor: ajustado };
}

function audioPartitura(tipo) {
  const t = String(tipo || '').toLowerCase();
  if (!t) return true;
  return t.includes('wav') || t.includes('mpeg') || t.includes('mp3');
}

function cuerpoPartituras(valores) {
  const audio = String(valores.audio_base64 || '');
  const trabajo = String(valores.trabajo_musica || '').trim();
  if (audio && !audioPartitura(valores.audio_base64_tipo)) {
    return { error: 'La partitura acepta WAV o MP3.' };
  }
  if (!audio && !trabajo) {
    return { error: 'Sube un WAV o MP3, o usa la canción que acabas de generar en Música.' };
  }
  if (!audio && !/^[A-Za-z0-9]{4,80}$/.test(trabajo)) {
    return { error: 'La canción enlazada no se puede consultar.' };
  }
  const compas = String(valores.compas || '4/4');
  if (!COMPASES.some(([id]) => id === compas)) return { error: 'El compás es 4/4, 3/4, 6/8 o 2/4.' };
  const plantilla = String(valores.plantilla || 'orquesta');
  if (!PLANTILLAS_PARTITURA.some(([id]) => id === plantilla)) {
    return { error: 'Elige una plantilla de la orquesta.' };
  }
  const cuerpo = {
    ruta: 'partituras',
    compas,
    plantilla,
    compositor: String(valores.compositor || 'VIAM / Francisco Valdez').trim().slice(0, 120) || 'VIAM / Francisco Valdez',
  };
  const titulo = String(valores.titulo || '').trim().slice(0, 120);
  if (titulo) cuerpo.titulo = titulo;
  if (audio) cuerpo.audio_base64 = audio;
  else cuerpo.trabajo_musica = trabajo;
  const genero = String(valores.genero || '').trim();
  const tonalidad = String(valores.tonalidad || '').trim();
  if (genero) cuerpo.genero = genero.slice(0, 80);
  if (tonalidad) cuerpo.tonalidad = tonalidad.slice(0, 40);
  if (valores.bpm !== undefined && valores.bpm !== '' && valores.bpm !== null) {
    const bpm = enteroEnRango(valores.bpm, 40, 220);
    if (!bpm.ok) return { error: 'El BPM va de 40 a 220. Si lo dejas vacío, se estima del audio.' };
    cuerpo.bpm = bpm.valor;
  }
  return cuerpo;
}

export function cuerpoCliente(id, valores = {}) {
  if (id === 'letra') {
    const tema = String(valores.tema || '').trim();
    if (!tema) return { error: 'Escribe el tema de la letra.' };
    const duracion = enteroEnRango(valores.duracion_s ?? 30, 30, 360);
    if (!duracion.ok) return { error: 'La letra usa una duración de referencia de 30 segundos a 6 minutos.' };
    const genero = String(valores.genero || '').trim();
    const cuerpo = {
      ruta: 'letra',
      tema,
      estilo: String(valores.estilo || genero || 'balada').trim() || 'balada',
      tono: String(valores.tono || 'cercano').trim() || 'cercano',
      duracion_s: duracion.valor,
    };
    if (genero) cuerpo.genero = genero;
    return cuerpo;
  }
  if (id === 'musica') {
    const tema = String(valores.tema || '').trim();
    const letra = String(valores.letra || '').trim();
    const voz = String(valores.voz_tipo || '').trim();
    const instrumental = esPedidoInstrumental({ instrumental: valores.instrumental === true, voz_tipo: voz });
    if (!tema && !letra) return { error: 'Escribe el tema o la letra de la canción.' };
    const maxDuracion = maxDuracionMusica(instrumental);
    const duracion = enteroEnRango(valores.duracion_s ?? 30, DURACION_MUSICA_MIN_S, maxDuracion);
    if (!duracion.ok) {
      return {
        error: instrumental
          ? 'La canción instrumental dura de 30 segundos a 8 minutos. No se alarga ni se recorta en silencio.'
          : 'La canción cantada dura de 30 segundos a 6 minutos. No se alarga ni se recorta en silencio.',
      };
    }
    const genero = String(valores.genero || '').trim();
    const estilo = String(valores.estilo || '').trim();
    const cuerpo = {
      ruta: 'musica',
      tema: tema || letra.slice(0, 500),
      estilo: estilo || genero || 'pop latino',
      duracion_s: duracion.valor,
      instrumental: instrumental || voz === 'instrumental',
      formato: valores.formato === 'mp3' ? 'mp3' : 'wav',
    };
    if (genero) cuerpo.genero = genero;
    if (voz) cuerpo.voz_tipo = voz;
    if (!cuerpo.instrumental && letra) cuerpo.letra = letra;
    if (!cuerpo.instrumental) {
      const variante = [valores.registro_vocal, valores.estilo_vocal]
        .map((parte) => String(parte || '').trim())
        .filter(Boolean)
        .join(', ');
      if (variante) cuerpo.variante_vocal = variante;
    }
    const instrumentos = listaValores(valores.instrumentacion, 12, 40);
    if (instrumentos.length) cuerpo.instrumentacion = instrumentos;
    if (valores.bpm !== undefined && valores.bpm !== '' && valores.bpm !== null) {
      const bpm = enteroEnRango(valores.bpm, 40, 220);
      if (!bpm.ok) return { error: 'El BPM va de 40 a 220. Si lo dejas vacío, la IA elige el pulso.' };
      cuerpo.bpm = bpm.valor;
    }
    const tonalidad = String(valores.tonalidad || '').trim();
    const energia = String(valores.energia || '').trim();
    const animo = String(valores.animo || '').trim();
    if (tonalidad) cuerpo.tonalidad = tonalidad.slice(0, 40);
    if (energia) cuerpo.energia = energia.slice(0, 40);
    if (animo) cuerpo.animo = animo.slice(0, 40);
    const indicaciones = String(valores.indicaciones_compositor || '').trim().slice(0, 2000);
    if (indicaciones) cuerpo.indicaciones_compositor = indicaciones;
    return cuerpo;
  }
  if (id === 'partituras') {
    return cuerpoPartituras(valores);
  }
  if (id === 'imagen-flux') {
    const prompt = String(valores.prompt || '').trim();
    if (!prompt) return { error: 'Describe la imagen.' };
    const width = ajustarLadoImagen(valores.width ?? 1024);
    const height = ajustarLadoImagen(valores.height ?? 1024);
    if (!width.ok || !height.ok) return { error: 'El tamaño va de 256 a 1024 px.' };
    return { ruta: 'imagen', prompt: prompt.slice(0, 2000), width: width.valor, height: height.valor };
  }
  if (id === 'mezcla') {
    if (!valores.voz_base64 || !valores.musica_base64) {
      return { error: 'Hacen falta la locución y la música para mezclar.' };
    }
    const volumen = rango(valores.volumen_musica ?? 0.25, 0, 1);
    if (!volumen.ok) return { error: 'El volumen de la música va de 0 a 1.' };
    return {
      ruta: 'mezcla',
      voz_base64: valores.voz_base64,
      musica_base64: valores.musica_base64,
      volumen_musica: volumen.valor,
    };
  }
  if (id === 'avatar') {
    const tipo = String(valores.medio_base64_tipo || '');
    const medio = String(valores.medio_base64 || '');
    const texto = String(valores.texto || '').trim();
    const audio = String(valores.audio_base64 || '');
    if (!medio) return { error: 'Sube una foto o un video para el avatar.' };
    if (!texto && !audio) return { error: 'Escribe el texto o sube el audio que debe decir el avatar.' };
    const cuerpo = {
      ruta: 'avatar',
      ...cuerpoAvatarCatalogo(valores, { audioPropio: !!audio }),
    };
    if (tipo.startsWith('video/')) cuerpo.video_base64 = medio;
    else cuerpo.imagen_base64 = medio;
    if (texto) cuerpo.texto = texto;
    if (audio) cuerpo.audio_base64 = audio;
    return cuerpo;
  }
  if (id === 'director') {
    const tema = String(valores.tema || '').trim();
    const tipo = String(valores.tipo || '');
    const formato = String(valores.formato || '');
    if (!tema) return { error: 'Escribe el tema de la pieza.' };
    if (!['video_cancion', 'minidrama', 'anuncio'].includes(tipo)) {
      return { error: 'El tipo debe ser canción, minidrama o anuncio.' };
    }
    if (!['9:16', '16:9'].includes(formato)) return { error: 'El formato es 9:16 o 16:9.' };
    const duracion = enteroEnRango(valores.duracion_s ?? 30, 30, 60);
    if (!duracion.ok) {
      return { error: 'La duración del director es de 30 a 60 segundos. No se arma una pieza más larga encadenando tomas cortas.' };
    }
    const cuerpo = {
      ruta: 'director',
      tema,
      tipo,
      formato,
      duracion_s: duracion.valor,
      estilo: String(valores.estilo || '').trim(),
      marca: String(valores.marca || 'AllDiamanteAI').trim() || 'AllDiamanteAI',
      producto: String(valores.producto || '').trim(),
      subtitulos: valores.subtitulos === true,
    };
    const nombre = String(valores.personaje || '').trim();
    if (nombre) cuerpo.personajes = [{ nombre }];
    if (valores.imagen_producto_base64) cuerpo.imagen_producto_base64 = valores.imagen_producto_base64;
    return cuerpo;
  }
  const cap = CAPACIDADES_IA[id];
  if (cap && cap.pestana === false) return { error: 'Esta herramienta todavía no está conectada como pestaña.' };
  return { error: 'Esa herramienta no está en el Estudio.' };
}

export function describirEtapas(data = {}) {
  const salida = [];
  const hechas = Number(data.hechas);
  const total = Number(data.total);
  if (Number.isFinite(hechas) && Number.isFinite(total) && total > 0) {
    salida.push({
      tipo: 'conteo',
      texto: `${hechas} de ${total} etapas que reporta el director`,
    });
  }
  const etapas = Array.isArray(data.etapas) ? data.etapas : [];
  for (const etapa of etapas) {
    const id = String(etapa?.id || etapa?.nombre || '').trim();
    if (!id) continue;
    const estado = String(etapa?.estado || 'pendiente');
    const glosa = GLOSA_ESTADO[estado] || estado;
    const extra = String(etapa?.detalle || etapa?.mensaje || '').trim();
    const avance = Number.isFinite(Number(etapa?.hechas)) && Number.isFinite(Number(etapa?.total)) && Number(etapa.total) > 0
      ? ` (${Number(etapa.hechas)}/${Number(etapa.total)})`
      : '';
    salida.push({
      tipo: 'etapa',
      id,
      estado,
      texto: extra ? `${id}: ${glosa}${avance} · ${extra}` : `${id}: ${glosa}${avance}`,
    });
  }
  if (!etapas.length && data.etapa) {
    salida.push({ tipo: 'actual', texto: `Etapa actual: ${String(data.etapa)}` });
  }
  const detalle = String(data.detalle || data.subetapa || data.mensaje || '').trim();
  if (detalle) {
    salida.push({ tipo: 'detalle', texto: detalle });
  }
  if (data.despertando || data.transitorio) {
    salida.push({
      tipo: 'aviso',
      texto: 'El servicio se está despertando. Lo de arriba es solo lo que el director ya confirmó.',
    });
  }
  return salida;
}

export function htmlBarra(pestanas, activa = 'imagen') {
  return pestanas.map((p) => {
    const on = p.id === activa;
    return `<button type="button" class="tab-estudio${on ? ' activo' : ''}" data-tab="${escaparHtml(p.id)}" role="tab" aria-selected="${on ? 'true' : 'false'}">${escaparHtml(p.etiqueta)}</button>`;
  }).join('');
}

function htmlCampo(campo, tabId) {
  const id = `${tabId}-${campo.name}`;
  const label = escaparHtml(campo.label || campo.name);
  const marcaTts = campo.avatarTts ? ' data-avatar-tts="1"' : '';
  if (campo.tipo === 'nota') {
    return `<p class="estudio-ia-aviso-audio" data-avatar-aviso="1">${label}</p>`;
  }
  if (campo.tipo === 'checkbox') {
    return `<div class="grupo-control"><label class="chk-movimiento" for="${escaparHtml(id)}"><input type="checkbox" id="${escaparHtml(id)}" data-campo="${escaparHtml(campo.name)}"> ${label}</label></div>`;
  }
  if (campo.tipo === 'checks') {
    const boxes = (campo.options || []).map(([valor, texto]) => (
      `<label class="estudio-ia-check"><input type="checkbox" data-campo="${escaparHtml(campo.name)}" data-valor="${escaparHtml(valor)}"> ${escaparHtml(texto)}</label>`
    )).join('');
    return `<fieldset class="estudio-ia-instrumentos"><legend>${label}</legend>${boxes}</fieldset>`;
  }
  if (campo.tipo === 'select') {
    const pintarOpcion = ([valor, texto]) => {
      const selected = String(valor) === String(campo.value ?? '') ? ' selected' : '';
      return `<option value="${escaparHtml(valor)}"${selected}>${escaparHtml(texto)}</option>`;
    };
    const options = (campo.options || []).map((item) => {
      if (item && item.grupo && Array.isArray(item.opciones)) {
        return `<optgroup label="${escaparHtml(item.grupo)}">${item.opciones.map(pintarOpcion).join('')}</optgroup>`;
      }
      return pintarOpcion(item);
    }).join('');
    return `<div class="grupo-control"${marcaTts}><label for="${escaparHtml(id)}">${label}</label><select id="${escaparHtml(id)}" class="select-tipografia" data-campo="${escaparHtml(campo.name)}">${options}</select></div>`;
  }
  if (campo.tipo === 'rango') {
    const min = campo.min ?? 0;
    const max = campo.max ?? 1;
    const step = campo.step ?? 0.05;
    const value = campo.value ?? min;
    const lectura = textoLecturaRango(value, campo.lectura);
    return `<div class="grupo-control"${marcaTts}><label for="${escaparHtml(id)}">${label}</label><input type="range" id="${escaparHtml(id)}" class="estudio-ia-rango" data-campo="${escaparHtml(campo.name)}" data-lectura="${escaparHtml(campo.lectura || 'unidad')}" min="${escaparHtml(min)}" max="${escaparHtml(max)}" step="${escaparHtml(step)}" value="${escaparHtml(value)}"><p class="estudio-ia-rango-lectura" id="lectura-${escaparHtml(id)}" aria-live="polite">${escaparHtml(lectura)}</p></div>`;
  }
  if (campo.tipo === 'textarea') {
    const tope = campo.name === 'indicaciones_compositor' ? ' maxlength="2000"' : '';
    return `<div class="grupo-control"><label for="${escaparHtml(id)}">${label}</label><textarea id="${escaparHtml(id)}" class="pizarra-letra" style="min-height:80px;" data-campo="${escaparHtml(campo.name)}" placeholder="${escaparHtml(campo.placeholder || '')}"${tope}></textarea></div>`;
  }
  if (campo.tipo === 'duracion') {
    const min = campo.min ?? DURACION_MUSICA_MIN_S;
    const max = campo.max ?? DURACION_MUSICA_CANTADA_MAX_S;
    const value = campo.value ?? DURACION_MUSICA_MIN_S;
    const lectura = textoLecturaDuracionMusica(value, false);
    return `<div class="grupo-control estudio-ia-duracion"><label for="${escaparHtml(id)}">${label}</label><input type="range" id="${escaparHtml(id)}" class="estudio-ia-rango" data-campo="${escaparHtml(campo.name)}" min="${escaparHtml(min)}" max="${escaparHtml(max)}" step="1" value="${escaparHtml(value)}"><p class="estudio-ia-duracion-lectura" id="lectura-${escaparHtml(id)}" aria-live="polite">${escaparHtml(lectura)}</p></div>`;
  }
  if (campo.tipo === 'file') {
    return `<div class="grupo-control"><label for="${escaparHtml(id)}">${label}</label><input class="estudio-ia-archivo" type="file" id="${escaparHtml(id)}" data-campo="${escaparHtml(campo.name)}" accept="${escaparHtml(campo.accept || '')}"></div>`;
  }
  const min = campo.min != null ? ` min="${escaparHtml(campo.min)}"` : '';
  const max = campo.max != null ? ` max="${escaparHtml(campo.max)}"` : '';
  const step = campo.step != null ? ` step="${escaparHtml(campo.step)}"` : '';
  const value = campo.value != null ? ` value="${escaparHtml(campo.value)}"` : '';
  const tipo = campo.tipo === 'number' ? 'number' : 'text';
  return `<div class="grupo-control"><label for="${escaparHtml(id)}">${label}</label><input type="${tipo}" id="${escaparHtml(id)}" class="input-texto-premium" data-campo="${escaparHtml(campo.name)}" placeholder="${escaparHtml(campo.placeholder || '')}"${min}${max}${step}${value}></div>`;
}

export function textoLecturaRango(valor, modo = 'unidad') {
  const n = Number(valor);
  const cifra = Number.isFinite(n) ? n : 0;
  if (modo === 'velocidad') {
    const ritmo = cifra < 0.98 ? 'más pausada' : cifra > 1.02 ? 'más ágil' : 'ritmo natural';
    return `${cifra.toFixed(2)}× · ${ritmo}`;
  }
  const tono = Math.abs(cifra - 0.85) < 0.03 || Math.abs(cifra - 0.7) < 0.03
    ? 'natural'
    : cifra < 0.35 ? 'suave' : cifra > 0.9 ? 'marcada' : 'media';
  return `${cifra.toFixed(2)} · ${tono}`;
}

function htmlFila(campos, tabId) {
  let html = '';
  let i = 0;
  const lista = campos || [];
  while (i < lista.length) {
    const campo = lista[i];
    const siguiente = lista[i + 1];
    if (campo.ancho === 'medio' && siguiente?.ancho === 'medio') {
      html += `<div class="fila-dos">${htmlCampo(campo, tabId)}${htmlCampo(siguiente, tabId)}</div>`;
      i += 2;
      continue;
    }
    html += htmlCampo(campo, tabId);
    i += 1;
  }
  return html;
}

function htmlCampos(campos, tabId) {
  let html = '';
  let i = 0;
  const lista = campos || [];
  while (i < lista.length) {
    if (lista[i].avanzado) {
      const grupo = [];
      while (i < lista.length && lista[i].avanzado) {
        grupo.push(lista[i]);
        i += 1;
      }
      html += `<details class="estudio-ia-avanzado"><summary>Opciones avanzadas</summary>${htmlFila(grupo, tabId)}</details>`;
      continue;
    }
    const campo = lista[i];
    const siguiente = lista[i + 1];
    if (campo.ancho === 'medio' && siguiente && !siguiente.avanzado && siguiente.ancho === 'medio') {
      html += `<div class="fila-dos">${htmlCampo(campo, tabId)}${htmlCampo(siguiente, tabId)}</div>`;
      i += 2;
      continue;
    }
    html += htmlCampo(campo, tabId);
    i += 1;
  }
  return html;
}

export function htmlPanel(cap) {
  if (!cap?.pestana || !cap.tabId) return '';
  const acciones = (cap.acciones || []).map((accion) => (
    `<button type="button" class="btn-viam-subir" data-accion="${escaparHtml(accion.id)}" style="background:#1E90FF;${accion.oculto ? 'display:none;' : ''}">${escaparHtml(accion.etiqueta)}</button>`
  )).join('');
  const reanudar = cap.reanudar
    ? '<button type="button" class="btn-viam-subir" data-accion="reanudar" style="display:none;background:#555;">Reanudar consulta</button>'
    : '';
  return `<div id="panel-estudio-${escaparHtml(cap.tabId)}" class="panel-estudio" data-capacidad="${escaparHtml(cap.id)}">
    <p class="estudio-ia-ayuda">${escaparHtml(cap.ayuda || '')}</p>
    <p class="estudio-ia-nota" id="nota-${escaparHtml(cap.tabId)}"></p>
    ${htmlCampos(cap.campos, cap.tabId)}
    <button type="button" class="btn-viam-subir" id="btn-${escaparHtml(cap.tabId)}" data-accion="generar">${escaparHtml(cap.boton || 'Generar')}</button>
    ${reanudar}
    <div class="acciones-estudio">${acciones}</div>
    <div class="estudio-ia-etapas" id="etapas-${escaparHtml(cap.tabId)}"></div>
    <div class="estudio-ia-resultado" id="preview-${escaparHtml(cap.tabId)}"></div>
    <span class="status-archivo" id="status-${escaparHtml(cap.tabId)}" style="display:block;margin-top:8px;"></span>
  </div>`;
}

export function htmlPanelesIa(capacidades = CAPACIDADES_IA) {
  return Object.values(capacidades).map((cap) => htmlPanel(cap)).join('');
}

export function archivoABase64(file, maxBytes = 4_000_000) {
  return new Promise((resolve, reject) => {
    if (!file) {
      resolve('');
      return;
    }
    if (file.size > maxBytes) {
      reject(new Error('El archivo pasa de 4 MB. Usa uno más corto.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const texto = String(reader.result || '');
      const coma = texto.indexOf(',');
      resolve(coma >= 0 ? texto.slice(coma + 1) : texto);
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.readAsDataURL(file);
  });
}

export async function sondearTrabajo(meta, {
  pedir,
  intervaloMs = 4000,
  alProgreso,
  signal,
  ahora = () => Date.now(),
  esperar = (ms) => new Promise((resolver) => setTimeout(resolver, ms)),
} = {}) {
  if (typeof pedir !== 'function') throw new Error('Falta la consulta del trabajo.');
  const inicio = Number(meta?.iniciado_en) || ahora();
  const sesion = ahora();
  const tope = topeSondeoMs(meta);
  const esDirector = meta?.ruta === 'director' || meta?.clase === 'director';
  const estancamientoMs = esDirector ? ESTANCAMIENTO_DIRECTOR_MS : Math.min(tope, 8 * 60 * 1000);
  const yaVencido = ahora() - inicio >= tope;
  let vueltas = 0;
  let huella = '';
  let ultimoAvance = ahora();
  let ultimoOk = 0;
  while (true) {
    vueltas += 1;
    if (vueltas > 3000) throw new Error('La consulta del trabajo se detuvo.');
    if (signal?.aborted) throw new Error('Generación cancelada.');
    if (vueltas > 1) await esperar(intervaloMs);
    if (signal?.aborted) throw new Error('Generación cancelada.');
    const edad = ahora() - inicio;
    const edadSesion = ahora() - sesion;
    if (!yaVencido && edad >= tope) break;
    if (yaVencido && edadSesion >= VENTANA_REANUDAR_MS) break;
    let data;
    try {
      data = await pedir({
        clase: meta.clase,
        ruta: meta.ruta,
        trabajo_id: meta.trabajo_id,
        iniciado_en: meta.iniciado_en,
        sello: meta.sello,
      });
    } catch (err) {
      if (signal?.aborted) throw new Error('Generación cancelada.');
      if (!esErrorSondeoTransitorio(err)) throw err;
      data = {
        estado: 'en_proceso',
        transitorio: true,
        despertando: true,
        aviso: err?.message || 'La consulta se cortó un momento. Sigo esperando.',
      };
    }
    if (data?.transitorio && data?.estado !== 'listo' && data?.estado !== 'fallo') {
      data = { ...data, estado: data.estado || 'en_proceso', despertando: true };
    }
    const seg = Math.round((ahora() - inicio) / 1000);
    if (alProgreso) alProgreso(data, seg);
    if (data?.estado === 'listo') return data;
    if (data?.estado === 'fallo') throw new Error(mensajeErrorEstudio(data.error || 'La IA privada no completó el trabajo.', meta));
    if (!data?.transitorio) ultimoOk = ahora();
    const siguiente = huellaProgresoTrabajo(data);
    if (siguiente !== huella) {
      huella = siguiente;
      ultimoAvance = ahora();
    } else if (data?.estado === 'en_proceso' && !data?.transitorio) {
      ultimoAvance = ahora();
    }
    if (ahora() - ultimoAvance >= estancamientoMs && ahora() - (ultimoOk || sesion) >= estancamientoMs) {
      break;
    }
  }
  throw new Error('La IA privada tardó demasiado. Puedes volver a intentarlo.');
}

export function pintarEtapas(caja, data) {
  if (!caja) return;
  const lineas = describirEtapas(data);
  if (!lineas.length) {
    caja.textContent = '';
    return;
  }
  const etapas = Array.isArray(data?.etapas) ? data.etapas : [];
  const listas = etapas.filter((e) => e?.estado === 'listo').length;
  const total = Number(data?.total);
  const hechas = Number(data?.hechas);
  const denom = Number.isFinite(total) && total > 0 ? total : etapas.length;
  const numer = Number.isFinite(hechas) && hechas >= 0 ? hechas : listas;
  const barra = denom
    ? `<div class="estudio-ia-barra" aria-hidden="true"><div style="width:${Math.round((Math.min(numer, denom) / denom) * 100)}%"></div></div>`
    : '';
  caja.innerHTML = barra + lineas.map((linea) => `<p class="estudio-ia-etapa">${escaparHtml(linea.texto)}</p>`).join('');
}

function blobDesdeBase64Local(b64, mime) {
  if (typeof globalThis.blobDesdeBase64 === 'function') return globalThis.blobDesdeBase64(b64, mime);
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime || 'application/octet-stream' });
}

function b64Seguro(valor) {
  const s = String(valor || '');
  return /^[A-Za-z0-9+/=]+$/.test(s) ? s : '';
}

function textoDuracion(valor) {
  const n = Number(valor);
  if (!Number.isFinite(n) || n <= 0) return '';
  const texto = Number.isInteger(n) ? String(n) : String(Math.round(n * 1000) / 1000);
  return `${texto} s`;
}

const MIME_A_EXTENSION = {
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/wave': 'wav',
  'audio/x-wav': 'wav',
  'audio/midi': 'mid',
  'audio/mid': 'mid',
  'audio/x-midi': 'mid',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
  'application/zip': 'zip',
  'application/x-zip-compressed': 'zip',
  'application/vnd.recordare.musicxml+xml': 'musicxml',
  'application/xml': 'musicxml',
  'text/xml': 'musicxml',
  'text/plain': 'txt',
};

export function fechaArchivoEstudio(fecha = new Date()) {
  const d = fecha instanceof Date && !Number.isNaN(fecha.getTime()) ? fecha : new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

export function sanitizarNombreArchivo(nombre) {
  const limpio = String(nombre || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[/\\?%*:|"<>]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '')
    .slice(0, 120);
  return limpio || 'obra-viam.bin';
}

export function extensionDesdeMime(mime, nombreOriginal) {
  const tipo = String(mime || '').toLowerCase().split(';')[0].trim();
  if (MIME_A_EXTENSION[tipo]) return MIME_A_EXTENSION[tipo];
  if (tipo.includes('mpeg') || tipo.includes('mp3')) return 'mp3';
  if (tipo.includes('wav')) return 'wav';
  if (tipo.includes('midi')) return 'mid';
  if (tipo.includes('mp4')) return 'mp4';
  if (tipo.includes('webm')) return 'webm';
  if (tipo.includes('png')) return 'png';
  if (tipo.includes('jpeg') || tipo.includes('jpg')) return 'jpg';
  if (tipo.includes('webp')) return 'webp';
  if (tipo.includes('pdf')) return 'pdf';
  if (tipo.includes('zip')) return 'zip';
  if (tipo.includes('musicxml') || tipo.includes('xml')) return 'musicxml';
  if (tipo.startsWith('text/')) return 'txt';
  const desdeNombre = String(nombreOriginal || '').match(/\.([A-Za-z0-9]{2,8})$/);
  if (desdeNombre) return desdeNombre[1].toLowerCase();
  return 'bin';
}

export function nombreArchivoEstudio(base, mime, opciones = {}) {
  const fecha = opciones.fecha;
  const ext = extensionDesdeMime(mime, opciones.nombreOriginal);
  const raiz = sanitizarNombreArchivo(String(base || 'obra-viam').replace(/\.[^.]+$/, ''));
  return `${raiz}-${fechaArchivoEstudio(fecha)}.${ext}`;
}

function nombrePiezaPartitura(original, base, mime, fecha) {
  const limpio = sanitizarNombreArchivo(original);
  if (limpio && /\.[A-Za-z0-9]{2,8}$/.test(limpio) && limpio !== 'obra-viam.bin') return limpio;
  return nombreArchivoEstudio(base, mime, { fecha, nombreOriginal: original });
}

function mimeImagen(data = {}) {
  const mime = String(data.mime || '').toLowerCase();
  if (mime.startsWith('image/')) return mime.split(';')[0].trim();
  return 'image/png';
}

function mimeAudio(data = {}) {
  const mime = String(data.mime || '').toLowerCase();
  if (mime.startsWith('audio/')) return mime.split(';')[0].trim();
  return 'audio/wav';
}

function mimeVideo(data = {}) {
  const mime = String(data.mime || '').toLowerCase();
  if (mime.startsWith('video/')) return mime.split(';')[0].trim();
  return 'video/mp4';
}

function claveCapacidad(meta = {}, data = {}) {
  return String(meta.capacidad || data.ruta || data.capacidad || '').trim();
}

function entregaArchivo({
  id, etiqueta, base, mime, b64, url, texto, blob, nombreOriginal, fecha, nombre,
}) {
  const limpio = b64Seguro(b64);
  if (!limpio && !url && texto == null && !blob) return null;
  return {
    id,
    etiqueta,
    mime: mime || 'application/octet-stream',
    nombre: nombre || nombreArchivoEstudio(base, mime, { fecha, nombreOriginal }),
    b64: limpio,
    url: url || '',
    texto: texto == null ? null : String(texto),
    blob: blob || null,
  };
}

function entregasPieza(pieza = {}, prefijo, titulo, fecha) {
  const base = sanitizarNombreArchivo(titulo || prefijo).toLowerCase() || prefijo;
  return [
    entregaArchivo({
      id: `${prefijo}-pdf`,
      etiqueta: 'Descargar PDF',
      base: `${base}-viam`,
      mime: 'application/pdf',
      b64: pieza.pdf_base64,
      url: pieza.pdf_url,
      nombreOriginal: pieza.pdf,
      fecha,
      nombre: (pieza.pdf_base64 || pieza.pdf_url)
        ? nombrePiezaPartitura(pieza.pdf, `${base}-viam`, 'application/pdf', fecha)
        : '',
    }),
    entregaArchivo({
      id: `${prefijo}-musicxml`,
      etiqueta: 'Descargar MusicXML',
      base: `${base}-viam`,
      mime: 'application/vnd.recordare.musicxml+xml',
      b64: pieza.musicxml_base64,
      url: pieza.musicxml_url,
      nombreOriginal: pieza.musicxml,
      fecha,
      nombre: (pieza.musicxml_base64 || pieza.musicxml_url)
        ? nombrePiezaPartitura(pieza.musicxml, `${base}-viam`, 'application/vnd.recordare.musicxml+xml', fecha)
        : '',
    }),
    entregaArchivo({
      id: `${prefijo}-mid`,
      etiqueta: 'Descargar MIDI',
      base: `${base}-viam`,
      mime: 'audio/midi',
      b64: pieza.mid_base64,
      url: pieza.mid_url,
      nombreOriginal: pieza.mid,
      fecha,
      nombre: (pieza.mid_base64 || pieza.mid_url)
        ? nombrePiezaPartitura(pieza.mid, `${base}-viam`, 'audio/midi', fecha)
        : '',
    }),
  ].filter(Boolean);
}

export function entregasDescargables(data = {}, meta = {}) {
  const fecha = meta.fecha;
  const cap = claveCapacidad(meta, data);
  const salida = [];
  const empujar = (entrega) => { if (entrega) salida.push(entrega); };

  if (data.audio_base64 || data.audio_url) {
    const mime = mimeAudio(data);
    let etiqueta = 'Descargar audio';
    let base = 'audio-viam';
    if (data.mezclada || cap === 'mezcla') {
      etiqueta = 'Descargar mezcla';
      base = 'mezcla-viam';
    } else if (cap === 'musica' || cap === 'ia-musica') {
      etiqueta = 'Descargar canción';
      base = 'cancion-viam';
    } else if (cap === 'voz' || cap === 'ia-voz') {
      etiqueta = 'Descargar voz';
      base = 'voz-viam';
    }
    empujar(entregaArchivo({
      id: 'audio',
      etiqueta,
      base,
      mime,
      b64: data.audio_base64,
      url: data.audio_url,
      fecha,
    }));
  }

  if (data.video_base64 || data.video_url) {
    const mime = mimeVideo(data);
    let etiqueta = 'Descargar video';
    let base = 'video-viam';
    if (cap === 'avatar' || cap === 'ia-avatar') {
      etiqueta = 'Descargar avatar';
      base = 'avatar-viam';
    } else if (cap === 'director' || cap === 'ia-director') {
      etiqueta = 'Descargar video';
      base = 'director-viam';
    } else if (cap === 'clip') {
      etiqueta = 'Descargar video';
      base = 'clip-viam';
    }
    empujar(entregaArchivo({
      id: 'video',
      etiqueta,
      base,
      mime,
      b64: data.video_base64,
      url: data.video_url,
      fecha,
    }));
  }

  if (data.imagen_base64 || data.imagen_url) {
    const mime = mimeImagen(data);
    empujar(entregaArchivo({
      id: 'imagen',
      etiqueta: 'Descargar imagen',
      base: 'imagen-viam',
      mime,
      b64: data.imagen_base64,
      url: data.imagen_url,
      fecha,
    }));
  }

  if (data.letra) {
    empujar(entregaArchivo({
      id: 'letra',
      etiqueta: 'Descargar letra',
      base: 'letra-viam',
      mime: 'text/plain',
      texto: data.letra,
      fecha,
    }));
  }

  if (data.texto || data.discurso) {
    const texto = data.texto || data.discurso;
    const transcripcion = cap === 'transcribir' || Array.isArray(data.segmentos);
    const discurso = cap === 'discurso' || cap === 'letra-nativa' || !!data.discurso;
    empujar(entregaArchivo({
      id: 'texto',
      etiqueta: transcripcion ? 'Descargar transcripción' : (discurso ? 'Descargar discurso' : 'Descargar texto'),
      base: transcripcion ? 'transcripcion-viam' : (discurso ? 'discurso-viam' : 'texto-viam'),
      mime: 'text/plain',
      texto: Array.isArray(data.segmentos) && data.segmentos.length
        ? `${texto}\n\n${data.segmentos.map((s) => `${s.inicio}–${s.fin} ${s.texto}`).join('\n')}`
        : texto,
      fecha,
    }));
  }

  if (data.paquete_base64 || data.paquete_url) {
    empujar(entregaArchivo({
      id: 'paquete',
      etiqueta: 'Descargar partituras',
      base: 'partituras-viam',
      mime: 'application/zip',
      b64: data.paquete_base64,
      url: data.paquete_url,
      fecha,
    }));
  }

  if (data.partitura_general) {
    salida.push(...entregasPieza(data.partitura_general, 'general', 'partitura-general', fecha));
  }
  (Array.isArray(data.particellas) ? data.particellas : []).forEach((pieza, i) => {
    const titulo = pieza?.instrumento || `instrumento-${i + 1}`;
    salida.push(...entregasPieza(pieza || {}, `pieza-${i}`, titulo, fecha));
  });

  return salida;
}

export async function blobDesdeEntrega(entrega) {
  if (!entrega) return null;
  if (entrega.blob) return entrega.blob;
  if (entrega.texto != null) {
    return new Blob([entrega.texto], { type: entrega.mime || 'text/plain;charset=utf-8' });
  }
  if (entrega.b64) return blobDesdeBase64Local(entrega.b64, entrega.mime);
  if (entrega.url) {
    const respuesta = await fetch(entrega.url);
    if (!respuesta.ok) throw new Error('No se pudo obtener el archivo para descargarlo.');
    const blob = await respuesta.blob();
    if (entrega.mime && (!blob.type || blob.type === 'application/octet-stream')) {
      return new Blob([blob], { type: entrega.mime });
    }
    return blob;
  }
  return null;
}

export function descargarBlobEstudio(blob, nombre, doc = globalThis.document) {
  if (!blob || !doc?.createElement || !doc.body) return false;
  const urlApi = globalThis.URL;
  if (!urlApi?.createObjectURL) return false;
  const href = urlApi.createObjectURL(blob);
  const a = doc.createElement('a');
  a.href = href;
  a.download = sanitizarNombreArchivo(nombre);
  a.rel = 'noopener';
  a.style.display = 'none';
  doc.body.appendChild(a);
  a.click();
  a.remove();
  const revocar = () => {
    try { urlApi.revokeObjectURL(href); } catch { /* ya revocado */ }
  };
  if (typeof globalThis.setTimeout === 'function') globalThis.setTimeout(revocar, 4000);
  else revocar();
  return true;
}

export async function descargarEntregaEstudio(entrega, doc = globalThis.document) {
  const blob = await blobDesdeEntrega(entrega);
  if (!blob) return false;
  const mime = blob.type || entrega?.mime;
  const nombre = entrega?.nombre || nombreArchivoEstudio('obra-viam', mime);
  return descargarBlobEstudio(blob, nombre, doc);
}

function botonDescargaHtml(entrega) {
  if (!entrega) return '';
  return `<button type="button" class="btn-viam-subir estudio-ia-descarga" data-descarga="${escaparHtml(entrega.id)}" data-nombre="${escaparHtml(entrega.nombre)}" data-mime="${escaparHtml(entrega.mime)}">${escaparHtml(entrega.etiqueta)}</button>`;
}

function htmlBotones(entregas) {
  const botones = (entregas || []).map(botonDescargaHtml).filter(Boolean).join('');
  if (!botones) return '';
  return `<div class="acciones-estudio">${botones}</div>`;
}

function bloquePieza(titulo, entregas) {
  const html = htmlBotones(entregas);
  if (!html) return '';
  return `<section class="estudio-ia-pieza"><h3>${escaparHtml(titulo)}</h3>${html}</section>`;
}

function htmlImagen(data, meta = {}) {
  const b64 = b64Seguro(data.imagen_base64);
  const src = data.imagen_url || (b64 ? `data:${mimeImagen(data)};base64,${b64}` : '');
  if (!src) return '';
  const modelo = data.modelo || 'FLUX.2-klein-4B';
  const licencia = data.licencia ? ` · ${data.licencia}` : '';
  const descarga = htmlBotones(entregasDescargables({
    imagen_base64: data.imagen_base64,
    imagen_url: data.imagen_url,
    mime: data.mime,
  }, meta).filter((e) => e.id === 'imagen'));
  return `<img class="estudio-ia-foto" alt="Imagen generada con FLUX.2-klein-4B" src="${escaparHtml(src)}"><p class="estudio-ia-meta">${escaparHtml(modelo)}${escaparHtml(licencia)}</p>${descarga}`;
}

function htmlPartituras(data, meta = {}) {
  const duracion = textoDuracion(data.duracion_s);
  const licencias = [
    data.modelo_separacion ? `Separación: ${data.modelo_separacion}${data.licencia_separacion ? ` (${data.licencia_separacion})` : ''}` : '',
    data.modelo_transcripcion ? `Transcripción: ${data.modelo_transcripcion}${data.licencia_transcripcion ? ` (${data.licencia_transcripcion})` : ''}` : '',
    data.modelo_partitura ? `Partitura: ${data.modelo_partitura}${data.licencia_partitura ? ` (${data.licencia_partitura})` : ''}` : '',
    data.grabador ? `Grabado con ${data.grabador}${data.licencia_grabador ? ` (${data.licencia_grabador})` : ''}` : '',
  ].filter(Boolean);
  const entregas = entregasDescargables(data, meta);
  const zip = htmlBotones(entregas.filter((e) => e.id === 'paquete'));
  const general = bloquePieza(
    'Partitura General (Director)',
    entregas.filter((e) => e.id.startsWith('general-')),
  );
  const piezas = (Array.isArray(data.particellas) ? data.particellas : [])
    .map((pieza, i) => bloquePieza(
      pieza?.instrumento || 'Instrumento',
      entregas.filter((e) => e.id.startsWith(`pieza-${i}-`)),
    ))
    .join('');
  if (!duracion && !licencias.length && !zip && !general && !piezas) return '';
  return [
    duracion ? `<p class="estudio-ia-meta">Duración real del audio: ${escaparHtml(duracion)}. No se estira.</p>` : '',
    licencias.length ? `<p class="estudio-ia-meta">${escaparHtml(licencias.join(' · '))}</p>` : '',
    zip,
    general,
    piezas,
  ].join('');
}

function esPartitura(data) {
  return !!(data?.paquete_base64 || data?.paquete_url || data?.partitura_general
    || (Array.isArray(data?.particellas) && data.particellas.length));
}

export function htmlEntrega(data = {}, meta = {}) {
  const imagen = (data.imagen_base64 || data.imagen_url) ? htmlImagen(data, meta) : '';
  const partituras = esPartitura(data) ? htmlPartituras(data, meta) : '';
  return `${imagen}${partituras}`;
}

function revocarUrlsCaja(caja) {
  const urls = Array.isArray(caja._urls) ? caja._urls : [];
  for (const href of urls) {
    try { URL.revokeObjectURL(href); } catch { /* ya revocado */ }
  }
  caja._urls = [];
  if (caja._objeto) {
    try { URL.revokeObjectURL(caja._objeto); } catch { /* ya revocado */ }
    caja._objeto = '';
  }
}

function recordarUrl(caja, href) {
  caja._urls = Array.isArray(caja._urls) ? caja._urls : [];
  caja._urls.push(href);
  caja._objeto = href;
  return href;
}

async function alClicDescarga(ev) {
  const boton = ev.target?.closest?.('[data-descarga]');
  const caja = ev.currentTarget;
  if (!boton || !caja?._descargas) return;
  const entrega = caja._descargas[boton.dataset.descarga];
  if (!entrega) return;
  ev.preventDefault?.();
  boton.disabled = true;
  try {
    await descargarEntregaEstudio(entrega);
  } catch (err) {
    const aviso = caja.parentNode?.querySelector?.('.status-archivo')
      || globalThis.document?.getElementById?.('status-alldiamante');
    if (aviso) aviso.textContent = err?.message || 'No se pudo descargar el archivo.';
  } finally {
    boton.disabled = false;
  }
}

function enlazarDescargas(caja) {
  if (!caja || caja._descargasListas) return;
  caja._descargasListas = true;
  caja.addEventListener?.('click', alClicDescarga);
}

export function enlacePartituras(guardado = {}) {
  const trabajo = String(guardado.trabajo_id || '').trim();
  if (!/^[A-Za-z0-9]{4,80}$/.test(trabajo)) return { error: 'Genera la canción primero.' };
  return {
    tab: 'ia-partituras',
    trabajo_musica: trabajo,
    titulo: String(guardado.tema || '').trim(),
    genero: String(guardado.genero || '').trim(),
    bpm: guardado.bpm ? String(guardado.bpm) : '',
    tonalidad: String(guardado.tonalidad || '').trim(),
    aviso: 'Canción enlazada. Revisa la plantilla y pulsa Sacar partituras. No hace falta volver a subir el audio.',
  };
}

export function aplicarEnlacePartituras(doc, enlace) {
  if (!doc || !enlace || enlace.error) return false;
  activarPestana(enlace.tab, doc);
  const destino = doc.getElementById?.('panel-estudio-ia-partituras');
  if (destino) {
    destino.dataset = destino.dataset || {};
    destino.dataset.trabajoMusica = enlace.trabajo_musica;
  }
  const poner = (campo, valor) => {
    const nodo = doc.getElementById?.(`ia-partituras-${campo}`);
    if (nodo && valor && !String(nodo.value || '').trim()) nodo.value = valor;
  };
  poner('titulo', enlace.titulo);
  poner('genero', enlace.genero);
  poner('bpm', enlace.bpm);
  poner('tonalidad', enlace.tonalidad);
  const aviso = doc.getElementById?.('status-ia-partituras');
  if (aviso) aviso.textContent = enlace.aviso;
  return true;
}

export function pintarResultado(caja, data, meta = {}) {
  if (!caja) return null;
  revocarUrlsCaja(caja);
  caja.innerHTML = '';
  const extra = htmlEntrega(data, meta);
  if (extra) {
    const nodo = document.createElement('div');
    nodo.innerHTML = extra;
    caja.appendChild(nodo);
  }
  let blob = null;
  const b64 = data?.audio_base64 || data?.video_base64;
  const url = data?.audio_url || data?.video_url;
  const esVideo = !!(data?.video_base64 || data?.video_url);
  const mime = data?.mime || (esVideo ? 'video/mp4' : 'audio/wav');
  if (b64) {
    blob = blobDesdeBase64Local(b64, mime);
    const objeto = recordarUrl(caja, URL.createObjectURL(blob));
    const media = document.createElement(esVideo ? 'video' : 'audio');
    media.src = objeto;
    media.controls = true;
    if (esVideo) media.playsInline = true;
    caja.appendChild(media);
  } else if (url) {
    const media = document.createElement(esVideo ? 'video' : 'audio');
    media.src = url;
    media.controls = true;
    if (esVideo) media.playsInline = true;
    caja.appendChild(media);
  }
  if (data?.letra) {
    const pre = document.createElement('pre');
    pre.textContent = data.letra;
    caja.appendChild(pre);
  }
  if (data?.texto) {
    const pre = document.createElement('pre');
    pre.textContent = data.texto;
    caja.appendChild(pre);
  }
  const entregas = entregasDescargables(data, meta);
  if (blob) {
    const claveMedia = esVideo ? 'video' : 'audio';
    const mediaEntrega = entregas.find((entrega) => entrega.id === claveMedia);
    if (mediaEntrega) mediaEntrega.blob = blob;
  }
  caja._descargas = Object.fromEntries(entregas.map((entrega) => [entrega.id, entrega]));
  const yaEnHtml = new Set();
  if (data?.imagen_base64 || data?.imagen_url) yaEnHtml.add('imagen');
  if (esPartitura(data)) {
    for (const entrega of entregas) {
      if (entrega.id === 'paquete' || entrega.id.startsWith('general-') || entrega.id.startsWith('pieza-')) {
        yaEnHtml.add(entrega.id);
      }
    }
  }
  const extras = entregas.filter((entrega) => !yaEnHtml.has(entrega.id));
  if (extras.length) {
    const acciones = document.createElement('div');
    acciones.className = 'acciones-estudio';
    acciones.innerHTML = extras.map(botonDescargaHtml).join('');
    caja.appendChild(acciones);
  }
  enlazarDescargas(caja);
  return blob;
}

export function activarPestana(id, doc = globalThis.document) {
  if (!doc || typeof doc.querySelector !== 'function') return false;
  const barra = doc.querySelector('#seccion-estudio-viam .tabs-estudio');
  const boton = barra?.querySelector(`.tab-estudio[data-tab="${CSS.escape(id)}"]`);
  if (!boton) return false;
  barra.querySelectorAll('.tab-estudio').forEach((nodo) => {
    const activo = nodo === boton;
    nodo.classList.toggle('activo', activo);
    nodo.setAttribute('aria-selected', activo ? 'true' : 'false');
  });
  doc.querySelectorAll('#seccion-estudio-viam .panel-estudio').forEach((panel) => {
    panel.classList.toggle('activo', panel.id === `panel-estudio-${id}`);
  });
  return true;
}

async function pedirFuncion(funcion, body) {
  if (typeof globalThis.ensureAccessToken === 'function') await globalThis.ensureAccessToken();
  const headers = typeof globalThis.authHeaders === 'function'
    ? globalThis.authHeaders({ 'Content-Type': 'application/json' })
    : { 'Content-Type': 'application/json' };
  let respuesta;
  try {
    respuesta = await fetch(`/.netlify/functions/${funcion}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('No hay conexión con la función del Estudio. Si el sitio acaba de publicar, espera un momento y vuelve a intentar.');
  }
  const data = await respuesta.json().catch(() => ({}));
  if (body?.trabajo_id) return normalizarConsultaIa(respuesta, data);
  if (!respuesta.ok || data.error) {
    if (data.error) throw new Error(data.error);
    if (respuesta.status === 404 || respuesta.status === 405 || respuesta.status === 501) {
      throw new Error('No está la función del servidor. Publica el sitio con las funciones del Estudio e inténtalo de nuevo.');
    }
    throw new Error('La función del Estudio no respondió con un resultado. Vuelve a intentar en un momento.');
  }
  return data;
}

export function normalizarConsultaIa(respuesta, data = {}) {
  const status = Number(respuesta?.status || 0);
  if (status === 429 || status === 502 || status === 503 || status === 504 || status === 0) {
    return {
      estado: 'en_proceso',
      transitorio: true,
      despertando: true,
      aviso: data?.error || data?.aviso || 'La consulta se cortó un momento. Sigo esperando.',
    };
  }
  if (data?.estado === 'listo' || data?.estado === 'en_proceso' || data?.estado === 'fallo') return data;
  if (status === 404 || status === 405 || status === 501) {
    const err = new Error('No está la función del servidor. Publica el sitio con las funciones del Estudio e inténtalo de nuevo.');
    err.status = status;
    throw err;
  }
  if (!respuesta?.ok || data?.error) {
    const err = new Error(data?.error || 'La consulta del trabajo no devolvió un estado. Vuelve a intentar.');
    err.status = status;
    throw err;
  }
  return data;
}

async function leerDiagnostico() {
  try {
    if (typeof globalThis.ensureAccessToken === 'function') await globalThis.ensureAccessToken();
    const headers = typeof globalThis.authHeaders === 'function' ? globalThis.authHeaders() : {};
    const respuesta = await fetch('/.netlify/functions/estudio-ia-estado?diagnostico=1', { headers });
    if (!respuesta.ok) return null;
    const data = await respuesta.json();
    if (!data || typeof data.clave !== 'boolean' || !data.clases) return null;
    return data;
  } catch {
    return null;
  }
}

const RUIDO_TECNICO = /pytorch|untyped\s*storage|typedstorage|traceback|tqdm|\d{1,3}%\||unknown format|userwarning|futurewarning|deprecationwarning|runtimeerror|cuda (?:error|out of memory)|site-packages|file\s+"[^"]+\.py"|stack trace|errno\s*\d+|libsndfile|soundfile|wave\.error|\bffmpeg\b|\blibrosa\b|exception:|IA_PRIVADA_|Netlify/i;

export function textoNotaEstudio(diag, clase) {
  if (!diag) return '';
  const info = diag.clases?.[clase];
  if (diag.clave !== false && info?.lista !== false) return '';
  const mensaje = String(info?.mensaje || diag.mensaje || '').trim();
  if (!mensaje || /IA_PRIVADA_|Netlify/i.test(mensaje)) {
    if (diag.clave === false) return 'El estudio no puede usar la IA en este momento. Inténtalo más tarde.';
    return 'El servicio no está disponible ahora. Inténtalo más tarde.';
  }
  return mensaje;
}

export function mensajeErrorEstudio(texto, capacidad = {}) {
  const crudo = String(texto || '').trim();
  const ruta = String(capacidad.ruta || capacidad.id || '');
  if (!crudo) return 'No se pudo completar el trabajo. Vuelve a intentar.';
  if (/unknown format/i.test(crudo) || RUIDO_TECNICO.test(crudo)) {
    if (ruta === 'avatar' || capacidad.id === 'avatar') {
      return 'No pude crear el avatar con ese archivo. Usa una foto frontal clara, con el rostro bien visible, y vuelve a intentar.';
    }
    if (ruta === 'partituras' || capacidad.id === 'partituras') {
      return 'No pude leer ese audio. Usa un WAV estándar o un MP3 y vuelve a intentar.';
    }
    if (ruta === 'transcribir' || ruta === 'voz' || ruta === 'mezcla') {
      return 'No pude usar ese audio. Prueba con un WAV o un MP3 y vuelve a intentar.';
    }
    return 'No se pudo completar el trabajo. Revisa los archivos e inténtalo de nuevo.';
  }
  return crudo;
}

function pintarNota(doc, tabId, diag, clase) {
  const nota = doc.getElementById(`nota-${tabId}`);
  if (!nota) return;
  const info = diag?.clases?.[clase];
  nota.textContent = textoNotaEstudio(diag, clase);
  const fallo = !!(diag && (diag.clave === false || info?.lista === false));
  nota.classList.toggle('error', fallo);
}

async function leerValores(panel) {
  const valores = {};
  for (const input of panel.querySelectorAll('[data-campo]')) {
    const nombre = input.dataset.campo;
    if (input.type === 'file') {
      const file = input.files?.[0];
      if (!file) continue;
      valores[nombre] = await archivoABase64(file);
      valores[`${nombre}_tipo`] = file.type || '';
    } else if (input.type === 'checkbox' && input.dataset.valor) {
      if (!input.checked) continue;
      if (!Array.isArray(valores[nombre])) valores[nombre] = [];
      valores[nombre].push(input.dataset.valor);
    } else if (input.type === 'checkbox') {
      valores[nombre] = input.checked;
    } else {
      valores[nombre] = input.value;
    }
  }
  return valores;
}

async function urlABase64(url) {
  const respuesta = await fetch(url);
  if (!respuesta.ok) return '';
  const bytes = new Uint8Array(await respuesta.arrayBuffer());
  if (bytes.length > 4_000_000) return '';
  let bin = '';
  const paso = 0x8000;
  for (let i = 0; i < bytes.length; i += paso) {
    bin += String.fromCharCode(...bytes.subarray(i, i + paso));
  }
  return btoa(bin);
}

function guardarDirector(cap, meta) {
  if (!cap.almacenamiento || typeof localStorage === 'undefined') return;
  localStorage.setItem(cap.almacenamiento, JSON.stringify(meta));
  const boton = document.querySelector(`#panel-estudio-${cap.tabId} [data-accion="reanudar"]`);
  if (boton) boton.style.display = 'inline-block';
}

function olvidarDirector(cap) {
  if (!cap.almacenamiento || typeof localStorage === 'undefined') return;
  localStorage.removeItem(cap.almacenamiento);
  const boton = document.querySelector(`#panel-estudio-${cap.tabId} [data-accion="reanudar"]`);
  if (boton) boton.style.display = 'none';
}

function mostrarAccion(panel, id, visible) {
  const boton = panel.querySelector(`[data-accion="${id}"]`);
  if (boton) boton.style.display = visible ? 'inline-block' : 'none';
}

async function consultarHastaElFinal(meta, status, etapas, cap = {}) {
  return sondearTrabajo(meta, {
    pedir: (body) => pedirFuncion('estudio-ia-estado', body),
    alProgreso(data, seg) {
      if (status) status.textContent = textoEstadoSondeo(data, seg, cap.ruta ? cap : meta);
      pintarEtapas(etapas, data);
    },
  });
}

async function ejecutarCapacidad(cap, valores, status, etapas) {
  if (!cap.funcion) throw new Error('Esta herramienta todavía no está conectada al servidor.');
  const cuerpo = cuerpoCliente(cap.id, valores);
  if (cuerpo.error) throw new Error(cuerpo.error);
  if (status) status.textContent = cap.id === 'director'
    ? 'El director puede tardar 20–45 minutos. Puedes cerrar y volver a consultar.'
    : 'Enviando a la IA privada…';
  const meta = await pedirFuncion(cap.funcion, cuerpo);
  if (!meta.tope_ms) meta.tope_ms = topeSondeoMs(meta);
  if (cap.reanudar) guardarDirector(cap, meta);
  const data = await consultarHastaElFinal(meta, status, etapas, cap);
  if (meta?.trabajo_id && !data.trabajo_id) data.trabajo_id = meta.trabajo_id;
  return data;
}

async function generarDesdePanel(cap, doc) {
  const panel = doc.getElementById(`panel-estudio-${cap.tabId}`);
  const status = doc.getElementById(`status-${cap.tabId}`);
  const etapas = doc.getElementById(`etapas-${cap.tabId}`);
  const preview = doc.getElementById(`preview-${cap.tabId}`);
  const boton = doc.getElementById(`btn-${cap.tabId}`);
  if (!panel || !boton) return;
  if (consultasEnCurso.has(cap.tabId)) return;
  consultasEnCurso.add(cap.tabId);
  boton.disabled = true;
  try {
    const valores = await leerValores(panel);
    if (cap.id === 'partituras' && panel.dataset.trabajoMusica && !valores.audio_base64) {
      valores.trabajo_musica = panel.dataset.trabajoMusica;
    }
    let data = await ejecutarCapacidad(cap, valores, status, etapas);
    let blob = pintarResultado(preview, data, { capacidad: cap.id });
    let cierre = 'Listo.';
    if (cap.id === 'musica' && valores.voz_base64 && (data.audio_base64 || data.audio_url)) {
      if (status) status.textContent = 'Canción lista. Mezclando con la locución…';
      let musica = data.audio_base64 || '';
      if (!musica && data.audio_url) musica = await urlABase64(data.audio_url);
      if (!musica) {
        cierre = 'La canción está lista, pero no pude leerla para mezclarla. La mezcla no se inventa.';
      } else {
        const mezcla = await ejecutarCapacidad(CAPACIDADES_IA.mezcla, {
          voz_base64: valores.voz_base64,
          musica_base64: musica,
          volumen_musica: valores.volumen_musica,
        }, status, etapas);
        mezcla.mezclada = true;
        data = mezcla;
        blob = pintarResultado(preview, data, { capacidad: 'mezcla' });
        cierre = 'Mezcla lista.';
      }
    }
    resultados.set(cap.tabId, {
      data,
      blob,
      trabajo_id: data.trabajo_id || '',
      tema: valores.tema || valores.titulo || '',
      genero: data.genero || valores.genero || valores.estilo || '',
      bpm: data.bpm || valores.bpm || '',
      tonalidad: data.tonalidad || valores.tonalidad || '',
    });
    if (cap.id === 'letra' && data.letra) {
      panel.dataset.letra = data.letra;
      panel.dataset.tema = valores.tema || '';
      mostrarAccion(panel, 'pasar-musica', true);
    }
    mostrarAccion(panel, 'riel-fondo', !!(blob && (data.audio_base64 || data.audio_url)));
    mostrarAccion(panel, 'sacar-partituras', cap.id === 'musica' && !!data.trabajo_id);
    mostrarAccion(panel, 'pizarra', !!(blob && (data.video_base64 || data.video_url)));
    if (cap.reanudar) olvidarDirector(cap);
    if (status) status.textContent = cierre;
  } catch (err) {
    const mensaje = mensajeErrorEstudio(err?.message || 'La IA privada no respondió.', cap);
    if (status) status.textContent = mensaje;
    const conservar = /tardó demasiado|despertando|cancelada/i.test(mensaje);
    if (cap.reanudar && !conservar) olvidarDirector(cap);
  } finally {
    consultasEnCurso.delete(cap.tabId);
    boton.disabled = false;
  }
}

async function reanudarDirector(cap, doc) {
  const status = doc.getElementById(`status-${cap.tabId}`);
  const etapas = doc.getElementById(`etapas-${cap.tabId}`);
  const preview = doc.getElementById(`preview-${cap.tabId}`);
  let meta = null;
  try {
    meta = JSON.parse(localStorage.getItem(cap.almacenamiento) || 'null');
  } catch {
    meta = null;
  }
  if (!meta?.trabajo_id) {
    if (status) status.textContent = 'No hay una pieza pendiente en este navegador.';
    return;
  }
  if (consultasEnCurso.has(cap.tabId)) return;
  consultasEnCurso.add(cap.tabId);
  const boton = doc.getElementById(`btn-${cap.tabId}`);
  if (boton) boton.disabled = true;
  try {
    if (status) status.textContent = 'Retomando la consulta del director…';
    if (!meta.tope_ms) meta.tope_ms = topeSondeoMs(meta);
    const data = await consultarHastaElFinal(meta, status, etapas, cap);
    const blob = pintarResultado(preview, data, { capacidad: cap.id });
    resultados.set(cap.tabId, { data, blob });
    mostrarAccion(doc.getElementById(`panel-estudio-${cap.tabId}`), 'pizarra', !!blob);
    olvidarDirector(cap);
    if (status) status.textContent = 'La pieza del director está lista.';
  } catch (err) {
    if (status) status.textContent = mensajeErrorEstudio(err?.message || 'No se pudo reanudar.', cap);
  } finally {
    consultasEnCurso.delete(cap.tabId);
    if (boton) boton.disabled = false;
  }
}

function ponerEnRiel(tabId, status) {
  const guardado = resultados.get(tabId);
  if (!guardado?.blob) {
    if (status) status.textContent = 'Primero genera el audio.';
    return;
  }
  if (typeof globalThis.cargarAudio !== 'function') {
    if (status) status.textContent = 'El riel de fondo no está listo en esta página.';
    return;
  }
  const mime = guardado.blob.type || 'audio/wav';
  const ext = mime.includes('mpeg') || mime.includes('mp3') ? 'mp3' : 'wav';
  const file = new File([guardado.blob], `estudio-musica-${Date.now()}.${ext}`, { type: mime });
  Promise.resolve(globalThis.cargarAudio(file, 'fondo')).then(() => {
    if (status) status.textContent = 'Audio en el riel de fondo. La locución del riel 1 no se toca.';
  }).catch((err) => {
    if (status) status.textContent = err?.message || 'No se pudo poner el audio en el riel.';
  });
}

function ponerEnPizarra(tabId, status) {
  const guardado = resultados.get(tabId);
  if (!guardado?.blob) {
    if (status) status.textContent = 'Primero genera el video.';
    return;
  }
  if (typeof globalThis.agregarMedioDesdeBlob !== 'function') {
    if (status) status.textContent = 'La pizarra no está lista en esta página.';
    return;
  }
  const ext = (guardado.blob.type || '').includes('webm') ? 'webm' : 'mp4';
  globalThis.agregarMedioDesdeBlob(guardado.blob, `estudio-ia-${Date.now()}.${ext}`, 'video', {
    origen: 'ia_privada',
    movimiento: false,
  });
  if (status) status.textContent = 'Video añadido a la pizarra, con la duración que entregó la IA.';
}

export function modoInstrumentalDesdePanel(panel) {
  if (!panel?.querySelector) return false;
  const chk = panel.querySelector('[data-campo="instrumental"]');
  const voz = panel.querySelector('[data-campo="voz_tipo"]');
  return chk?.checked === true || String(voz?.value || '').trim() === 'instrumental';
}

export function sincronizarDuracionMusica(panel, { avisar } = {}) {
  if (!panel?.querySelector) return null;
  const rango = panel.querySelector('[data-campo="duracion_s"]');
  if (!rango) return null;
  const instrumental = modoInstrumentalDesdePanel(panel);
  const max = maxDuracionMusica(instrumental);
  const previo = Math.round(Number(rango.value) || DURACION_MUSICA_MIN_S);
  rango.min = String(DURACION_MUSICA_MIN_S);
  rango.max = String(max);
  const ajuste = ajustarDuracionMusica(previo, instrumental);
  rango.value = String(ajuste.valor);
  const lectura = panel.querySelector('.estudio-ia-duracion-lectura');
  if (lectura) lectura.textContent = textoLecturaDuracionMusica(ajuste.valor, instrumental);
  if (ajuste.recortado && typeof avisar === 'function') {
    avisar(`Las canciones cantadas llegan a ${formatoDuracionMusica(DURACION_MUSICA_CANTADA_MAX_S)}. Dejé la duración en ${formatoDuracionMusica(ajuste.valor)}.`);
  }
  return { ...ajuste, valorPrevio: previo };
}

export function sincronizarAvatarAudioPropio(panel) {
  if (!panel?.querySelector) return false;
  const audio = panel.querySelector('[data-campo="audio_base64"]');
  const propio = !!(audio?.files?.[0]);
  panel.querySelectorAll('[data-avatar-tts]').forEach((nodo) => {
    nodo.style.display = propio ? 'none' : '';
    nodo.querySelectorAll('select, input').forEach((campo) => {
      campo.disabled = propio;
    });
  });
  const aviso = panel.querySelector('[data-avatar-aviso]');
  if (aviso) {
    aviso.textContent = propio
      ? 'Se usará tu audio original, sin generar otra voz. La expresividad facial y el movimiento de cabeza se siguen aplicando.'
      : 'Si no subes un audio propio, el avatar habla con la voz, la emoción y la velocidad que elijas. Si subes tu audio, se usa el original y no se genera otra voz.';
  }
  return propio;
}

function actualizarLecturaRangoCampo(input) {
  if (!input?.id) return;
  const lectura = input.parentNode?.querySelector?.('.estudio-ia-rango-lectura')
    || input.ownerDocument?.getElementById?.(`lectura-${input.id}`);
  if (lectura) lectura.textContent = textoLecturaRango(input.value, input.dataset?.lectura || 'unidad');
}

function enlazarAvatarControles(doc, hueco) {
  const panel = doc.getElementById?.('panel-estudio-ia-avatar');
  if (!panel || !hueco) return;
  const refrescar = () => sincronizarAvatarAudioPropio(panel);
  hueco.addEventListener('change', (ev) => {
    if (!panel.contains(ev.target)) return;
    if (ev.target?.dataset?.campo === 'audio_base64') refrescar();
  });
  hueco.addEventListener('input', (ev) => {
    if (!panel.contains(ev.target)) return;
    if (ev.target?.dataset?.campo === 'velocidad'
      || ev.target?.dataset?.campo === 'expresividad'
      || ev.target?.dataset?.campo === 'movimiento_cabeza') {
      actualizarLecturaRangoCampo(ev.target);
    }
  });
  panel.querySelectorAll('input[type="range"][data-campo]').forEach((input) => actualizarLecturaRangoCampo(input));
  refrescar();
}

function enlazarDuracionMusica(doc, hueco) {
  const panel = doc.getElementById?.('panel-estudio-ia-musica');
  if (!panel || !hueco) return;
  const status = doc.getElementById?.('status-ia-musica');
  const refrescar = (conAviso) => {
    sincronizarDuracionMusica(panel, {
      avisar: conAviso && status
        ? (texto) => { status.textContent = texto; }
        : undefined,
    });
  };
  hueco.addEventListener('input', (ev) => {
    if (!panel.contains(ev.target)) return;
    if (ev.target?.dataset?.campo === 'duracion_s') refrescar(false);
  });
  hueco.addEventListener('change', (ev) => {
    if (!panel.contains(ev.target)) return;
    const campo = ev.target?.dataset?.campo;
    if (campo === 'instrumental' || campo === 'voz_tipo' || campo === 'duracion_s') {
      refrescar(campo === 'instrumental' || campo === 'voz_tipo');
    }
  });
  refrescar(false);
}

function pestanaInicial(doc) {
  const panel = doc.querySelector('#seccion-estudio-viam .panel-estudio.activo');
  if (panel?.id?.startsWith('panel-estudio-')) return panel.id.slice('panel-estudio-'.length);
  return 'imagen';
}

export function montarEstudio(doc = globalThis.document) {
  const seccion = doc?.getElementById?.('seccion-estudio-viam');
  const barra = seccion?.querySelector('.tabs-estudio');
  const hueco = doc.getElementById?.('estudio-paneles-ia');
  if (!seccion || !barra || !hueco || barra.dataset.registro === '1') return false;
  const activa = pestanaInicial(doc);
  barra.setAttribute('role', 'tablist');
  barra.innerHTML = htmlBarra(pestanasVisibles(), activa);
  hueco.innerHTML = htmlPanelesIa();
  barra.dataset.registro = '1';
  enlazarDuracionMusica(doc, hueco);
  enlazarAvatarControles(doc, hueco);
  for (const cap of Object.values(CAPACIDADES_IA)) {
    if (!cap.pestana || !cap.almacenamiento) continue;
    try {
      if (localStorage.getItem(cap.almacenamiento)) {
        const boton = doc.querySelector(`#panel-estudio-${cap.tabId} [data-accion="reanudar"]`);
        if (boton) boton.style.display = 'inline-block';
        reanudarDirector(cap, doc);
      }
    } catch { /* navegador sin almacenamiento */ }
  }
  barra.addEventListener('click', (ev) => {
    const tab = ev.target.closest?.('.tab-estudio');
    if (!tab || !barra.contains(tab)) return;
    activarPestana(tab.dataset.tab, doc);
  });
  hueco.addEventListener('click', (ev) => {
    const boton = ev.target.closest?.('[data-accion]');
    if (!boton || !hueco.contains(boton)) return;
    const panel = boton.closest('.panel-estudio');
    const cap = CAPACIDADES_IA[panel?.dataset.capacidad];
    if (!cap) return;
    const accion = boton.dataset.accion;
    const status = doc.getElementById(`status-${cap.tabId}`);
    if (accion === 'generar') {
      generarDesdePanel(cap, doc);
      return;
    }
    if (accion === 'reanudar') {
      reanudarDirector(cap, doc);
      return;
    }
    if (accion === 'sacar-partituras') {
      const enlace = enlacePartituras(resultados.get(cap.tabId) || {});
      if (enlace.error) {
        if (status) status.textContent = enlace.error;
        return;
      }
      aplicarEnlacePartituras(doc, enlace);
      return;
    }
    if (accion === 'pasar-musica') {
      activarPestana('ia-musica', doc);
      const letra = doc.getElementById('ia-musica-letra');
      const tema = doc.getElementById('ia-musica-tema');
      if (letra) letra.value = panel.dataset.letra || '';
      if (tema && panel.dataset.tema && !tema.value.trim()) tema.value = panel.dataset.tema;
      const aviso = doc.getElementById('status-ia-musica');
      if (aviso) aviso.textContent = 'Letra cargada. Revisa el tema y pulsa Generar.';
      return;
    }
    if (accion === 'riel-fondo') ponerEnRiel(cap.tabId, status);
    if (accion === 'pizarra') ponerEnPizarra(cap.tabId, status);
  });
  leerDiagnostico().then((diag) => {
    if (!diag) return;
    for (const cap of Object.values(CAPACIDADES_IA)) {
      if (!cap.pestana) continue;
      pintarNota(doc, cap.tabId, diag, cap.clase);
    }
  });
  return true;
}

function iniciarEnNavegador() {
  if (typeof document === 'undefined') return;
  const arrancar = () => {
    try {
      montarEstudio(document);
    } catch (err) {
      console.error('[estudio-viam]', err?.message || err);
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arrancar);
  else arrancar();
}

if (typeof globalThis !== 'undefined') {
  globalThis.EstudioViam = {
    CAPACIDADES_IA,
    pestanasVisibles,
    activarPestana,
    sondearTrabajo,
    topeSondeoMs,
    huellaProgresoTrabajo,
    esErrorSondeoTransitorio,
    textoEstadoSondeo,
    normalizarConsultaIa,
    pintarEtapas,
    pintarResultado,
    htmlEntrega,
    entregasDescargables,
    descargarBlobEstudio,
    descargarEntregaEstudio,
    blobDesdeEntrega,
    nombreArchivoEstudio,
    extensionDesdeMime,
    sanitizarNombreArchivo,
    fechaArchivoEstudio,
    describirEtapas,
    textoNotaEstudio,
    mensajeErrorEstudio,
    archivoABase64,
    cuerpoCliente,
    VOCES_IA,
    EMOCIONES_IA,
    resolverVozIa,
    resolverEmocionIa,
    clampVelocidadIa,
    clampUnidadIa,
    opcionesVocesIaAgrupadas,
    opcionesEmocionesIa,
    estiloRespaldoVoz,
    cuerpoAvatarCatalogo,
    textoLecturaRango,
    sincronizarAvatarAudioPropio,
    formatoDuracionMusica,
    ajustarDuracionMusica,
    sincronizarDuracionMusica,
    enlacePartituras,
    aplicarEnlacePartituras,
    montarEstudio,
  };
}

iniciarEnNavegador();
