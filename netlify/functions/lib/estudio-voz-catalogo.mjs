/**
 * Catálogo de POST /v1/voz y GET /v1/voces (Qwen3-TTS VoiceDesign).
 * El Estudio reenvía estos ids; los alias viejos y los de niño/niña/mayor siguen valiendo.
 */

export const VOZ_IA_DEFECTO = 'mujer-calida';
export const EMOCION_IA_DEFECTO = 'neutral';
export const VELOCIDAD_IA_MIN = 0.75;
export const VELOCIDAD_IA_MAX = 1.35;
export const VELOCIDAD_IA_DEFECTO = 1;
export const EXPRESIVIDAD_AVATAR_DEFECTO = 0.85;
export const MOVIMIENTO_CABEZA_DEFECTO = 0.7;

export const VOCES_IA = [
  { id: 'hombre-grave', etiqueta: 'Hombre grave profesional', genero: 'hombre', tesitura: 'barítono grave' },
  { id: 'hombre-calido', etiqueta: 'Hombre cálido', genero: 'hombre', tesitura: 'barítono medio cálido' },
  { id: 'hombre-joven', etiqueta: 'Hombre joven dinámico', genero: 'hombre', tesitura: 'tenor claro' },
  { id: 'hombre-narrador', etiqueta: 'Hombre narrador sereno', genero: 'hombre', tesitura: 'barítono narrativo' },
  { id: 'mujer-calida', etiqueta: 'Mujer cálida cercana', genero: 'mujer', tesitura: 'mezzosoprano cálida' },
  { id: 'mujer-clara', etiqueta: 'Mujer profesional clara', genero: 'mujer', tesitura: 'soprano clara' },
  { id: 'mujer-serena', etiqueta: 'Mujer serena narrativa', genero: 'mujer', tesitura: 'contralto serena' },
  { id: 'mujer-joven', etiqueta: 'Mujer joven luminosa', genero: 'mujer', tesitura: 'soprano ligera' },
  { id: 'nino', etiqueta: 'Niño', genero: 'nino', tesitura: 'voz infantil masculina natural' },
  { id: 'nina', etiqueta: 'Niña', genero: 'nina', tesitura: 'voz infantil femenina natural' },
  { id: 'anciano', etiqueta: 'Anciano', genero: 'anciano', tesitura: 'voz masculina mayor cálida y pausada' },
  { id: 'anciana', etiqueta: 'Anciana', genero: 'anciana', tesitura: 'voz femenina mayor dulce y serena' },
];

export const EMOCIONES_IA = [
  { id: 'neutral', etiqueta: 'Neutral / clara' },
  { id: 'inspirador', etiqueta: 'Inspirador' },
  { id: 'calido', etiqueta: 'Cálido / empático' },
  { id: 'sereno', etiqueta: 'Sereno / relajado' },
  { id: 'entusiasta', etiqueta: 'Entusiasta / alegre' },
  { id: 'serio', etiqueta: 'Serio / profesional' },
  { id: 'emotivo', etiqueta: 'Emotivo' },
];

const VOZ_POR_ID = new Set(VOCES_IA.map((voz) => voz.id));
const EMOCION_POR_ID = new Set(EMOCIONES_IA.map((emocion) => emocion.id));

const ALIAS_VOZ = {
  'es-mx': 'mujer-calida',
  es_mx: 'mujer-calida',
  'es-mx-latam': 'mujer-calida',
  default: 'mujer-calida',
  mujer: 'mujer-calida',
  femenina: 'mujer-calida',
  'mujer-femenina': 'mujer-calida',
  calida: 'mujer-calida',
  hombre: 'hombre-grave',
  masculina: 'hombre-grave',
  masculino: 'hombre-grave',
  firme: 'hombre-grave',
  'hombre-firme': 'hombre-grave',
  nino: 'nino',
  ninos: 'nino',
  chico: 'nino',
  'infantil-hombre': 'nino',
  nina: 'nina',
  ninas: 'nina',
  chica: 'nina',
  'infantil-mujer': 'nina',
  anciano: 'anciano',
  abuelo: 'anciano',
  'mayor-hombre': 'anciano',
  'hombre-mayor': 'anciano',
  viejo: 'anciano',
  anciana: 'anciana',
  abuela: 'anciana',
  'mayor-mujer': 'anciana',
  'mujer-mayor': 'anciana',
  vieja: 'anciana',
};

const ALIAS_EMOCION = {
  neutral: 'neutral',
  neutro: 'neutral',
  natural: 'neutral',
  plano: 'neutral',
  inspirador: 'inspirador',
  inspiradora: 'inspirador',
  motivador: 'inspirador',
  motivadora: 'inspirador',
  calido: 'calido',
  empatico: 'calido',
  cercano: 'calido',
  calida: 'calido',
  sereno: 'sereno',
  serena: 'sereno',
  relajado: 'sereno',
  relajada: 'sereno',
  calma: 'sereno',
  tranquilo: 'sereno',
  tranquila: 'sereno',
  entusiasta: 'entusiasta',
  alegre: 'entusiasta',
  alegria: 'entusiasta',
  dinamico: 'entusiasta',
  serio: 'serio',
  seria: 'serio',
  profesional: 'serio',
  firme: 'serio',
  formal: 'serio',
  emotivo: 'emotivo',
  emotiva: 'emotivo',
  sentido: 'emotivo',
  conmovedor: 'emotivo',
};

export function normalizarClaveVoz(valor) {
  return String(valor || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function resolverVozIa(valor) {
  const clave = normalizarClaveVoz(valor);
  if (!clave) return VOZ_IA_DEFECTO;
  if (VOZ_POR_ID.has(clave)) return clave;
  return ALIAS_VOZ[clave] || VOZ_IA_DEFECTO;
}

export function resolverEmocionIa(valor) {
  const clave = normalizarClaveVoz(valor);
  if (!clave) return EMOCION_IA_DEFECTO;
  if (EMOCION_POR_ID.has(clave)) return clave;
  return ALIAS_EMOCION[clave] || EMOCION_IA_DEFECTO;
}

export function clampVelocidadIa(valor) {
  if (valor === undefined || valor === null || valor === '') return undefined;
  const n = Number(valor);
  if (!Number.isFinite(n)) return undefined;
  const acotada = Math.max(VELOCIDAD_IA_MIN, Math.min(VELOCIDAD_IA_MAX, n));
  return Math.round(acotada * 100) / 100;
}

export function clampUnidadIa(valor, defecto) {
  if (valor === undefined || valor === null || valor === '') return defecto;
  const n = Number(valor);
  if (!Number.isFinite(n)) return defecto;
  const acotada = Math.max(0, Math.min(1, n));
  return Math.round(acotada * 100) / 100;
}

export function fichaVozIa(valor) {
  const id = resolverVozIa(valor);
  return VOCES_IA.find((voz) => voz.id === id) || VOCES_IA.find((voz) => voz.id === VOZ_IA_DEFECTO);
}

export function etiquetaVozIa(voz) {
  return `${voz.etiqueta} (${voz.tesitura})`;
}

function opcionesDeGeneros(generos) {
  return VOCES_IA
    .filter((voz) => generos.includes(voz.genero))
    .map((voz) => [voz.id, etiquetaVozIa(voz)]);
}

/** Voz IA: Hombre, Mujer, Infantil y Adulto mayor. Avatar: los 6 grupos de GET /v1/voces. */
export function opcionesVocesIaAgrupadas(modo = 'voz') {
  if (modo === 'avatar') {
    return [
      { grupo: 'Hombre', opciones: opcionesDeGeneros(['hombre']) },
      { grupo: 'Mujer', opciones: opcionesDeGeneros(['mujer']) },
      { grupo: 'Niño', opciones: opcionesDeGeneros(['nino']) },
      { grupo: 'Niña', opciones: opcionesDeGeneros(['nina']) },
      { grupo: 'Anciano', opciones: opcionesDeGeneros(['anciano']) },
      { grupo: 'Anciana', opciones: opcionesDeGeneros(['anciana']) },
    ];
  }
  return [
    { grupo: 'Hombre', opciones: opcionesDeGeneros(['hombre']) },
    { grupo: 'Mujer', opciones: opcionesDeGeneros(['mujer']) },
    { grupo: 'Infantil', opciones: opcionesDeGeneros(['nino', 'nina']) },
    { grupo: 'Adulto mayor', opciones: opcionesDeGeneros(['anciano', 'anciana']) },
  ];
}

export function opcionesEmocionesIa() {
  return EMOCIONES_IA.map((emocion) => [emocion.id, emocion.etiqueta]);
}

/** El respaldo Groq/Gemini/Fal solo distingue cuatro estilos. */
export function estiloRespaldoVoz(valor) {
  const id = resolverVozIa(valor);
  if (id === 'hombre-grave' || id === 'hombre-narrador' || id === 'anciano') return 'firme';
  if (id.startsWith('hombre-') || id === 'nino') return 'masculina';
  if (id === 'mujer-calida' || id === 'mujer-serena' || id === 'anciana') return 'calida';
  return 'femenina';
}

export function cuerpoVozCatalogo(body = {}, { incluirVelocidad = true } = {}) {
  const out = {
    voz: resolverVozIa(body.voz),
    emocion: resolverEmocionIa(body.emocion),
  };
  if (incluirVelocidad) {
    const velocidad = clampVelocidadIa(body.velocidad);
    if (velocidad !== undefined) out.velocidad = velocidad;
  }
  return out;
}

/** Avatar: cara siempre; voz/emoción/velocidad solo si no hay audio propio. */
export function cuerpoAvatarCatalogo(body = {}, { audioPropio = false } = {}) {
  const out = {
    expresividad: clampUnidadIa(body.expresividad, EXPRESIVIDAD_AVATAR_DEFECTO),
    movimiento_cabeza: clampUnidadIa(body.movimiento_cabeza, MOVIMIENTO_CABEZA_DEFECTO),
  };
  if (!audioPropio) {
    Object.assign(out, cuerpoVozCatalogo(body));
    if (out.velocidad === undefined) out.velocidad = VELOCIDAD_IA_DEFECTO;
  }
  return out;
}
