/**
 * Director Semántico VIAM — cerebro de escena por significados y conjuntos.
 *
 * No pulimos palabra por palabra: leemos la orden como un cuadro completo
 * (sujetos, objetos, acciones, colores, sonidos, secuencia) e inferimos
 * lo lógico del mundo (p. ej. camaleón → cambia de color en cada superficie).
 */

const MODELOS_DIRECTOR = [
  'llama-3.3-70b-versatile',
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b',
  'llama-3.1-8b-instant',
];

export function groqKeyDirector() {
  try {
    if (typeof Netlify !== 'undefined' && Netlify.env?.get) {
      return Netlify.env.get('GROQ_API_KEY') || '';
    }
  } catch {
    /* ignore */
  }
  return process.env.GROQ_API_KEY || '';
}

export function sinAcentos(texto) {
  return String(texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function listaUnica(arr) {
  const out = [];
  const seen = new Set();
  for (const x of arr || []) {
    const s = String(x || '').replace(/\s+/g, ' ').trim();
    if (!s) continue;
    const k = sinAcentos(s);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(s);
  }
  return out;
}

function parsearJsonDirector(raw) {
  const texto = String(raw || '').trim();
  if (!texto) return null;
  const match = texto.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]);
  } catch {
    return null;
  }
}

/** Elige un resumen concreto; evita que reglas genéricas (“mientras”) dominen. */
export function elegirResumenInferencias(inferencias, original = '') {
  const lista = Array.isArray(inferencias) ? inferencias : [];
  const concreta = lista.find((x) => !/continuidad temporal/i.test(String(x || '')));
  return String(concreta || lista[0] || original).slice(0, 220);
}

/** Inferencias locales rápidas cuando no hay Groq o como refuerzo. */
export function inferenciasLocales(orden) {
  const n = sinAcentos(orden);
  const out = [];

  if (/\bcamaleon\b/.test(n)) {
    out.push('El camaleón cambia de color según cada superficie que pisa (árbol, piedra, hielo, desierto, fruta, vehículo, etc.), sin que haga falta pedirlo.');
  }
  if (/\b(mujer|hombre|novio|novia|persona).{0,80}(cafe|taza|laptop|escritorio)\b/.test(n)
    || /\b(cafe|taza).{0,80}(novio|novia|mujer|hombre)\b/.test(n)) {
    out.push('Escena de interacción SFW: ambas personas vestidas, taza de café entregada y sonrisa en el mismo plano (nunca desnudos ni retrato erótico).');
  }
  if (/\b(espejo|recamara|habitacion).{0,40}(manzana|afroamerican|mujer)|manzana.{0,60}(espejo|recamara)\b/.test(n)
    || (/\bespejo\b/.test(n) && /\b(recamara|habitacion|manzana)\b/.test(n))) {
    out.push('Recámara + espejo de cuerpo completo: se ve el reflejo, la manzana en la mano hacia la boca y el cuarto; no un retrato outdoor sin espejo.');
  }
  if (/\b(carro|coche|auto|automovil|vehiculo|deportivo).{0,80}(carretera|camino|montana|ciudad)\b/.test(n)
    || /\b(manej|conduc).{0,80}(carretera|camino|montana)\b/.test(n)) {
    out.push('Plano amplio de conducción: vehículo deportivo en la carretera/montaña con la ciudad al fondo; no un close-up de cara sin coche.');
  } else if (/\b(carro|coche|auto|automovil|conduc|manej|volante|ventanilla)\b/.test(n)
    && /\b(tienda|escaparat|joyeria|diamante)\b/.test(n)) {
    out.push('Interior de auto de lujo: conductora al volante, tablero/asientos visibles; la tienda o calle se ve POR LA VENTANA (no un retrato suelto sin coche).');
  }
  if (/\b(tienda|escaparat|joyeria|diamante)\b/.test(n) && !/\b(carretera|montana)\b/.test(n)) {
    out.push('Escaparate/tienda de diamantes o joyería reconocible fuera del vehículo o en la calle descrita.');
  }
  if (/\bucranian\w*\b/.test(n)) {
    out.push('Etnia/apariencia ucraniana (europea del este) según lo pedido, sin sustituir por otro origen.');
  }
  if (/\bsiames|siamesa\b/.test(n)) {
    out.push('Raza siamés: cuerpo crema, puntos oscuros en cara/orejas/patas, ojos azules.');
  }
  if (/\bcasco|astronauta\b/.test(n)) {
    out.push('El casco de astronauta debe verse claro sobre el sujeto.');
  }
  if (/\bvolcan|erupcion|piroclast|relampago|rayo\b/.test(n)) {
    out.push('Ambiente dramático: humo/ceniza, relámpagos y energía de erupción, no postal pacífica.');
  }
  if (/\b(cangrejo|anguila|pez|tiburon|delfin|ballena|pulpo|venado|cebra|colibri|animal)\w*\b/.test(n)
    && !/\b(mujer|hombre|persona|novio|novia)\w*\b/.test(n)) {
    out.push('Fauna/naturaleza: mostrar los animales nombrados en su hábitat; NO sustituir por personas ni bañistas en el agua.');
  }
  if (/\bcangrejo\b/.test(n) && /\banguila/.test(n)) {
    out.push('Cangrejo nadando entre anguilas eléctricas en río caudaloso de montaña — vida acuática realista, sin humanos.');
  }
  if (/\b(fogata|hoguera|campfire)\b/.test(n)) {
    out.push('Fogata alta visible con llamas naranjas, chispas y luz de fuego sobre los sujetos; no un claro vacío sin fuego.');
  }
  if (/\b(bail|danz|danc)\w*\b/.test(n)) {
    out.push('Actuación corporal: la persona BAILA/se mueve de verdad (pasos, giro, vestido en movimiento), no una silueta quieta.');
  }
  if (/\bluna\b/.test(n) && /\bllena\b/.test(n)) {
    out.push('Luna llena grande y clara en el cielo nocturno.');
  }
  if (/\bestrellad/.test(n) || (/\bcielo\b/.test(n) && /\bestrell/.test(n))) {
    out.push('Cielo muy estrellado / vía láctea visible, no un cielo vacío.');
  }
  if (/\b(arcoiris|arco iris)\b/.test(n)) {
    out.push('Arcoíris brillante completo y visible en el cielo; no omitirlo.');
  }
  if (/\b(yate|barco|lancha)\b/.test(n)) {
    if (/\b(varad|encall|acantilado|stranded|cliff)\w*\b/.test(n)) {
      out.push('El barco está donde lo pidió el usuario (varado en acantilado, isla o rocas); no lo pongas flotando en mar abierto ni lo sustituyas por un yate en el agua.');
    } else {
      out.push('Yate/barco visible en el agua con tamaño claro; no sustituirlo solo por orilla.');
    }
  }
  if (/\bbarco pirata\b/.test(n) || (/\bpirata\b/.test(n) && /\bbarco\b/.test(n))) {
    out.push('Barco pirata reconocible (casco, mástiles, velas o jarcias) en el lugar exacto que pidió el usuario.');
  }
  if (/\bmarinero\b/.test(n)) {
    out.push('Marinero visible asomándose por el costado del barco, mirando hacia fuera; no omitirlo ni dejar el barco vacío.');
  }
  if (/\bsirena\b/.test(n)) {
    out.push('Sirena hermosa posada en la roca, observando al marinero y sonriéndole; ambos se miran en el mismo cuadro.');
  }
  if (/\bmarinero\b/.test(n) && /\bsirena\b/.test(n)) {
    out.push('Interacción completa: marinero en el barco + sirena en la roca, miradas cruzadas y sonrisa visibles; no recortar a un solo personaje ni a un paisaje vacío.');
  }
  if (/\bpesc/.test(n)) {
    if (/\b(megalodon|tiburon|shark|kraken|batall|luch|pelea)\b/.test(n)) {
      out.push('Hombre en bote forcejeando con caña flexionada contra el megalodón/tiburón junto al bote; escala realista de lucha (no monstruo tamaño montaña).');
    } else if (/\btranquil/.test(n)) {
      out.push('Persona pescando con caña visible, acción tranquila de pesca.');
    } else {
      out.push('Persona pescando con caña claramente visible.');
    }
  }
  if (/\bmegalodon\b/.test(n)) {
    out.push('Megalodón visible emergiendo del agua junto al bote: más grande que el bote pero NO del tamaño de una montaña ni llenando el cielo; mandíbula y salpicadura claras.');
  }
  if (/\bpresa\b/.test(n) && /\b(bote|barco|pesc|agua|desiert|poblad)\b/.test(n)) {
    out.push('Presa/dique de concreto o embalse desértico visible; no un fiordo brumoso ni río de bosque verde.');
  }
  if (/\b(desiert|poblad)\b/.test(n)) {
    out.push('Poblado desértico con casas/edificios áridos visibles en la orilla; montañas secas, luz de día clara.');
  }
  if (/\bpantera\b/.test(n) && /\bmono|capuchin/.test(n)) {
    out.push('Pantera acechando/acercándose al mono capuchino en el árbol; el mono a punto de brincar de rama — ambos animales claros y en acción.');
  }
  if (/\b(amanecer|atardecer|noche|lluvia|nieve|niebla)\b/.test(n)) {
    out.push('La atmósfera y la luz deben coherir con el momento del día o clima nombrado.');
  }
  // Continuidad genérica al final y solo si no hay inferencia concreta de escena.
  if (out.length === 0 && /\b(caminando|camina|recorriendo|secuencia|luego|despues|mientras)\b/.test(n)) {
    out.push('Hay continuidad temporal: el movimiento y la secuencia deben sentirse lógicos cuadro a cuadro.');
  }
  return out;
}

function extraerTokensBasicos(orden) {
  const stop = new Set([
    'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'de', 'del', 'en', 'con', 'por', 'para',
    'al', 'a', 'y', 'o', 'u', 'que', 'se', 'su', 'sus', 'mi', 'tu', 'lo', 'le', 'les', 'es', 'son',
    'muy', 'mas', 'como', 'mientras', 'esta', 'este', 'hay', 'tiene', 'hacer', 'haciendo',
  ]);
  const vistos = new Set();
  const out = [];
  for (const w of String(orden || '').replace(/[.,;:!?¿¡]/g, ' ').split(/\s+/)) {
    const token = w.trim();
    const k = sinAcentos(token);
    if (k.length < 3 || stop.has(k) || /^\d+$/.test(k) || vistos.has(k)) continue;
    vistos.add(k);
    out.push(token);
    if (out.length >= 24) break;
  }
  return out;
}

/**
 * Brief de emergencia sin LLM: arma conjuntos mínimos + inferencias locales.
 */
export function directorFallback(orden, modalidad = 'imagen') {
  const original = String(orden || '').replace(/\s+/g, ' ').trim();
  const tokens = extraerTokensBasicos(original);
  const inferencias = inferenciasLocales(original);
  const cuadro = [
    `Escena pedida: ${original}.`,
    inferencias.length ? `Inferencias lógicas: ${inferencias.join(' ')}` : '',
    'Mostrar el conjunto completo (sujetos, objetos, acciones y atmósfera) en un solo cuadro coherente.',
  ].filter(Boolean).join(' ');

  const nOrig = sinAcentos(original);
  const fauna = /\b(cangrejo|anguila|pez|tiburon|delfin|ballena|pulpo|venado|cebra|colibri|animal|crab|eel)\w*\b/.test(nOrig)
    && !/\b(mujer|hombre|persona|novio|novia|marinero|sirena)\w*\b/.test(nOrig);
  const personas = /\b(mujer|hombre|persona|novio|novia|chico|chica|afroamerican|ucranian|marinero|sirena|pirata)\w*\b/.test(nOrig);
  const calidad = fauna
    ? 'Show the named wildlife clearly in habitat with correct animal anatomy, hyperrealistic detail, natural lighting. No people. No text/watermark.'
    : personas
      ? 'Show the complete set together with perfect symmetrical human anatomy, hyperrealistic detail, natural lighting. No text/watermark.'
      : 'Show the complete set together with coherent geometry/perspective, hyperrealistic detail, natural lighting. Do not invent people. No text/watermark.';

  const briefVisual = [
    `Photorealistic 16:9 scene that OBEYS the full meaning of: "${original}".`,
    `Key elements: ${tokens.join(', ') || original}.`,
    inferencias.length ? `Implied world logic: ${inferencias.join(' ')}` : '',
    calidad,
  ].filter(Boolean).join(' ');

  const briefMotion = [
    briefVisual,
    'Continuous natural motion matching the described actions and sequence; camera logic supports the story.',
  ].join(' ');

  return normalizarBrief({
    orden_original: original,
    modalidad,
    intencion: original.slice(0, 160),
    conjuntos: {
      sujetos: tokens.slice(0, 16),
      objetos: [],
      lugares: [],
      colores: [],
      acciones: [],
      movimientos: [],
      sonidos: [],
      atmosfera: [],
      secuencia: [],
    },
    inferencias,
    cuadro_completo: cuadro,
    brief_visual_en: briefVisual,
    brief_motion_en: briefMotion,
    brief_voz_es: `Narra con naturalidad la escena y su sentido completo: ${original}`,
    brief_musica: {
      mood: /volcan|erupcion|rayo|energia|cometa/i.test(original) ? 'dramatico' : 'cinematico',
      tempo: /caminando|lento|suave/i.test(original) ? 'moderado' : 'medio',
      estilo: 'cinematico',
    },
    prohibidos: [
      'inventar otra escena',
      'omitir sujetos u objetos del conjunto',
      'paisaje genérico si no se pidió',
      'recorte que rompa la acción',
      ...(fauna ? ['sustituir animales por personas', 'bañistas humanas', 'grupo de mujeres en el agua'] : []),
    ],
    estilo_camara: modalidad === 'clip' ? 'plano continuo con movimiento natural' : 'plano medio-ancho 16:9',
    resumen_es: elegirResumenInferencias(inferencias, original),
    via: 'fallback-local',
  }, modalidad);
}

function normalizarBrief(data, modalidad = 'imagen') {
  const original = String(data.orden_original || data.orden || '').replace(/\s+/g, ' ').trim();
  const conjuntosIn = data.conjuntos || {};
  const conjuntos = {
    sujetos: listaUnica(conjuntosIn.sujetos),
    objetos: listaUnica(conjuntosIn.objetos),
    lugares: listaUnica(conjuntosIn.lugares),
    colores: listaUnica(conjuntosIn.colores),
    acciones: listaUnica(conjuntosIn.acciones),
    movimientos: listaUnica(conjuntosIn.movimientos),
    sonidos: listaUnica(conjuntosIn.sonidos),
    atmosfera: listaUnica(conjuntosIn.atmosfera),
    secuencia: listaUnica(conjuntosIn.secuencia),
  };
  const inferencias = listaUnica([
    ...(Array.isArray(data.inferencias) ? data.inferencias : []),
    ...inferenciasLocales(original),
  ]).slice(0, 8);

  const briefVisual = String(data.brief_visual_en || data.prompt_en || '').trim()
    || directorFallback(original, modalidad).brief_visual_en;
  const briefMotion = String(data.brief_motion_en || '').trim() || `${briefVisual} Natural continuous motion.`;
  const musica = data.brief_musica && typeof data.brief_musica === 'object'
    ? data.brief_musica
    : { mood: 'cinematico', tempo: 'medio', estilo: 'cinematico' };

  return {
    orden_original: original,
    modalidad: String(data.modalidad || modalidad),
    intencion: String(data.intencion || original).slice(0, 220),
    conjuntos,
    inferencias,
    cuadro_completo: String(data.cuadro_completo || original).slice(0, 900),
    brief_visual_en: briefVisual.slice(0, 1800),
    brief_motion_en: briefMotion.slice(0, 1800),
    brief_voz_es: String(data.brief_voz_es || '').slice(0, 600),
    brief_musica: {
      mood: String(musica.mood || 'cinematico').slice(0, 40),
      tempo: String(musica.tempo || 'medio').slice(0, 40),
      estilo: String(musica.estilo || 'cinematico').slice(0, 40),
    },
    prohibidos: listaUnica(data.prohibidos).slice(0, 10),
    estilo_camara: String(data.estilo_camara || '16:9 medium-wide').slice(0, 120),
    resumen_es: (() => {
      const r = String(data.resumen_es || data.resumen || '').trim();
      if (r && !/continuidad temporal/i.test(r)) return r.slice(0, 220);
      return elegirResumenInferencias(inferencias, original);
    })(),
    via: String(data.via || 'director'),
  };
}

const SYSTEM_DIRECTOR = `Eres el Director Semántico del Ecosistema VIAM (Video Diamante y ContacNeed).
Tu trabajo es construir el CUADRO COMPLETO sin omitir NADA nombrado.

Dada una orden del usuario (suele estar en español), DEBES capturar TODO:
- sujetos (personas, animales) con cantidad y especie
- objetos (yate, fogata, taza, casco, etc.)
- lugares y entorno (parque, lago, bosque, cielo)
- clima/fenómenos (arcoíris, luna llena, amanecer, estrellas)
- acciones y movimiento (bailar, pescar, acercarse, brincar)
- colores, sonidos, atmósfera, secuencia temporal
- INFERENCIAS LÓGICAS del mundo real (ej. camaleón ⇒ cambia de color; pantera acechando ⇒ sigilo; fogata ⇒ luz/chispas)

Reglas de obediencia TOTAL (nada se pasa por alto):
1) Cada sustantivo concreto cuenta: si dice yate Y arcoíris Y pescador, los TRES deben quedar en conjuntos + brief.
2) Número importa: "dos monos" ≠ un mono; "fogata alta" ≠ brasas flojas.
3) Acción importa: bailando/acercándose/brincando/pescando = pose/movimiento dinámico, nunca estatua.
4) No inventes otra historia: amplía la pedida con lógica, no la sustituyas ni borres props.
5) Si hay dos sujetos en interacción (pantera↔mono, mujer↔novio, hombre↔megalodón), ambos visibles.
6) SFW: personas vestidas.
7) Si hay coche/conducir/tienda: vehículo + lugar visibles; no close-up.
8) Calidad 5 estrellas: anatomía humana/animal correcta; objetos con geometría limpia; paisaje coherente.
9) brief_visual_en / brief_motion_en en inglés. En CLIP: brief_motion_en prioriza actuación corporal continua del sujeto (NO solo zoom de cámara).
10) brief_voz_es en español oral breve.
11) NUNCA aplanes acción épica: si pide megalodón/tiburón/batalla/presa/desierto, DEBEN quedar en conjuntos + brief + resumen. PROHIBIDO sustituir por "pesca tranquila", yate con arcoíris, o paisaje verde genérico.
12) NUNCA contradigas el lugar ni los sujetos del usuario: si el barco está varado en un acantilado, NO lo pongas flotando en el agua. Conserva marinero, sirena, roca, miradas, sonrisa e iluminación pedida.
13) brief_visual_en debe nombrar CADA sujeto, acción, lugar e interacción; no resumas ni recortes personajes secundarios.
14) Responde SOLO JSON válido con esta forma:
{
  "intencion":"...",
  "conjuntos":{"sujetos":[],"objetos":[],"lugares":[],"colores":[],"acciones":[],"movimientos":[],"sonidos":[],"atmosfera":[],"secuencia":[]},
  "inferencias":["..."],
  "cuadro_completo":"...",
  "brief_visual_en":"...",
  "brief_motion_en":"...",
  "brief_voz_es":"...",
  "brief_musica":{"mood":"...","tempo":"...","estilo":"..."},
  "prohibidos":["omitir yate","omitir arcoíris","omitir sujetos nombrados"],
  "estilo_camara":"...",
  "resumen_es":"..."
}`;

/**
 * Dirige una orden hacia un brief semántico completo.
 * @param {string} orden
 * @param {{ modalidad?: 'imagen'|'clip'|'voz'|'discurso'|'musica' }} [opts]
 */
export async function dirigirEscena(orden, { modalidad = 'imagen' } = {}) {
  const original = String(orden || '').replace(/\s+/g, ' ').trim();
  const base = directorFallback(original, modalidad);
  if (!original) return base;

  const apiKey = groqKeyDirector();
  if (!apiKey) return base;

  const tarea = {
    imagen: 'Dirige una FOTO fija 16:9 del cuadro completo.',
    clip: 'Dirige un CLIP/VIDEO corto con secuencia, movimiento e inferencias visibles.',
    voz: 'Dirige una locución: qué debe sentirse y decirse.',
    discurso: 'Dirige un discurso hablado coherente con la intención del usuario.',
    musica: 'Dirige el clima musical (mood/tempo/estilo) coherente con la escena.',
  }[modalidad] || 'Dirige la escena completa.';

  const messages = [
    { role: 'system', content: SYSTEM_DIRECTOR },
    {
      role: 'user',
      content: `${tarea}\nModalidad: ${modalidad}\nOrden del usuario: ${original}\n\nRecuerda: conjuntos + inferencias lógicas + cuadro completo. No te quedes en palabras sueltas.`,
    },
  ];

  try {
    for (const model of MODELOS_DIRECTOR) {
      const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          max_tokens: 900,
          messages,
        }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) continue;
      const parsed = parsearJsonDirector(data?.choices?.[0]?.message?.content);
      if (!parsed) continue;
      return normalizarBrief({
        ...parsed,
        orden_original: original,
        modalidad,
        via: `director:${model}`,
      }, modalidad);
    }
  } catch (err) {
    console.warn('dirigirEscena:', err?.message || err);
  }
  return base;
}

/** Convierte el brief del director en prompt listo para generadores visuales. */
export function briefAPromptVisual(brief, { motion = false } = {}) {
  if (!brief) return '';
  const base = motion ? (brief.brief_motion_en || brief.brief_visual_en) : brief.brief_visual_en;
  const conjuntos = brief.conjuntos || {};
  const mustParts = [
    ...listaUnica(conjuntos.sujetos),
    ...listaUnica(conjuntos.objetos),
    ...listaUnica(conjuntos.lugares),
  ].slice(0, 20);
  const must = mustParts.length ? `MUST INCLUDE (full set visible): ${mustParts.join(', ')}. ` : '';
  const infer = (brief.inferencias || []).length
    ? ` World logic: ${brief.inferencias.join(' ')}`
    : '';
  const prohib = (brief.prohibidos || []).length
    ? ` FORBIDDEN: ${brief.prohibidos.join('; ')}.`
    : '';
  const cam = brief.estilo_camara ? ` Camera: ${brief.estilo_camara}.` : '';
  const original = String(brief.orden_original || '').trim();
  const ancla = original ? `Exact user order: "${original}". ` : '';
  return `${ancla}${must}${base}${infer}${cam}${prohib} Exact meaning of the user order. Show EVERY named subject, action, place and interaction. Hyperrealistic detail, perfect symmetrical anatomy, clean object geometry, no text.`
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 2000);
}

/** Guía corta para discurso/voz a partir del director. */
export function briefAGuiaOral(brief) {
  if (!brief) return '';
  const partes = [
    brief.brief_voz_es,
    brief.cuadro_completo ? `Cuadro: ${brief.cuadro_completo}` : '',
    (brief.inferencias || []).length ? `Incluye con naturalidad: ${brief.inferencias.join(' ')}` : '',
  ].filter(Boolean);
  return partes.join('\n').slice(0, 1200);
}
