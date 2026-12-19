/**
 * Discurso / texto del Estudio VIAM.
 * Primero IA Privada (POST /v1/chat). Si falla o tarda, Groq y Gemini.
 * No toca la cascada de Clip IA.
 */
import { clamp, limitesDiscursoPara } from './estudio-limites.mjs';
import { briefAGuiaOral, directorFallback } from './estudio-director-semantico.mjs';
import { normalizarUrlIa } from './estudio-ia-privada.mjs';

export const PALABRAS_POR_MINUTO = 145;
export const IA_PRIVADA_CHAT_DEFAULT =
  'https://fcov75--ia-privada-estudio-estudio-servir.us-east.modal.run';
export const PRESUPUESTO_DISCURSO_MS = 52_000;
export const TIMEOUT_IA_PRIVADA_MS = 28_000;
export const TIMEOUT_GROQ_MS = 12_000;
export const TIMEOUT_GEMINI_MS = 14_000;
export const MODELOS_GROQ_DISCURSO = [
  'openai/gpt-oss-20b',
  'openai/gpt-oss-120b',
  'qwen/qwen3.8-27b',
];
export const MODELOS_GEMINI_DISCURSO = [
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
];

const SYSTEM_DISCURSO =
  'Eres locutor y copywriter de video del Ecosistema VIAM. Solo devuelves discurso o texto hablado en español, nunca letra de canción, nunca títulos ni notas de producción.';

export function envEstudio(nombre, env = process.env) {
  try {
    if (typeof Netlify !== 'undefined' && Netlify.env?.get) {
      const desdeNetlify = String(Netlify.env.get(nombre) || '').trim();
      if (desdeNetlify) return desdeNetlify;
    }
  } catch {
    /* ignore */
  }
  return String(env?.[nombre] || '').trim();
}

export function baseChatIaPrivada(env = process.env) {
  const chat = normalizarUrlIa(envEstudio('IA_PRIVADA_CHAT_URL', env));
  if (chat) return chat;
  const estudio = normalizarUrlIa(envEstudio('IA_PRIVADA_URL', env));
  if (estudio) return estudio;
  return IA_PRIVADA_CHAT_DEFAULT;
}

export function endpointChatIaPrivada(baseUrl) {
  const base = String(baseUrl || IA_PRIVADA_CHAT_DEFAULT).trim().replace(/\/+$/, '');
  return `${base}/v1/chat`;
}

export function palabrasParaDuracion(segundos) {
  const seg = Math.max(1, Number(segundos) || 1);
  return Math.max(8, Math.round((seg / 60) * PALABRAS_POR_MINUTO));
}

export function planDiscurso(duracionSeg, limites) {
  const minSeg = Number(limites?.minSeg) || 5;
  const maxSeg = Number(limites?.maxSeg) || 3600;
  const seg = clamp(duracionSeg, minSeg, maxSeg);
  const palabras = palabrasParaDuracion(seg);
  const maxTokens = Math.min(8000, Math.max(220, Math.round(palabras * 2.4) + 80));

  if (seg <= 12) {
    return {
      seg,
      palabras,
      maxTokens,
      guia: `Discurso ULTRA CORTO (~${seg} s, unas ${palabras} palabras a ${PALABRAS_POR_MINUTO} palabras por minuto). Una sola idea clara y un cierre. Cabe hablado en ${seg} segundos, sin relleno.`,
    };
  }
  if (seg <= 45) {
    return {
      seg,
      palabras,
      maxTokens,
      guia: `Discurso MUY CORTO (~${seg} s, unas ${palabras} palabras a ${PALABRAS_POR_MINUTO} palabras por minuto). Un gancho, el beneficio y un cierre con llamada a la acción. Un solo bloque, para hablarlo seguido.`,
    };
  }
  if (seg <= 240) {
    return {
      seg,
      palabras,
      maxTokens,
      guia: `Discurso de ~${seg} segundos (unas ${palabras} palabras a ${PALABRAS_POR_MINUTO} palabras por minuto). Estructura: saludo breve, problema, solución, ejemplo concreto y cierre con llamada a la acción. Párrafos cortos, orales, sin versos.`,
    };
  }
  if (seg <= 900) {
    return {
      seg,
      palabras,
      maxTokens,
      guia: `Guion hablado de ~${Math.round(seg / 60)} minutos (unas ${palabras} palabras a ${PALABRAS_POR_MINUTO} palabras por minuto). Escribe el discurso completo para leerlo en voz alta, con secciones cortas y tiempos aproximados. No es una canción.`,
    };
  }
  return {
    seg,
    palabras,
    maxTokens,
    guia: `Guion hablado para ${Math.round(seg / 60)} minutos (~${palabras} palabras a ${PALABRAS_POR_MINUTO} palabras por minuto). Cubre toda la duración: arranque completo, bloques numerados con tiempo aproximado y un cierre. El texto debe poder leerse en voz alta durante ${seg} segundos.`,
  };
}

export function armarPedidoDiscurso({ tema, tono, estilo, plan, director }) {
  const guiaDirector = briefAGuiaOral(director);
  return `Escribe un DISCURSO o texto hablado original en español latino (México), NO una letra de canción.
Tema o producto: ${tema}
Tono: ${tono}
Estilo de locución: ${estilo}
Duración objetivo: ${plan.seg} segundos.
Longitud objetivo: unas ${plan.palabras} palabras (ritmo de locución ${PALABRAS_POR_MINUTO} palabras por minuto).
${plan.guia}

Director Semántico VIAM (obedece significados y conjuntos, no solo palabras sueltas):
${guiaDirector || director?.cuadro_completo || tema}
Inferencias lógicas a respetar: ${(director?.inferencias || []).join(' ') || 'ninguna extra'}

Reglas:
- Para presentarlo en voz alta frente a cámara o como locución del video.
- Respeta el tono "${tono}" y el estilo de locución "${estilo}".
- Frases orales, claras, con acentos correctos.
- Acércate a ${plan.palabras} palabras para que quepa en ${plan.seg} segundos.
- Sin estribillos, sin coros, sin estructura verso/verso.
- Sin títulos tipo "Estrofa 1".
- Cierra con una llamada a la acción concreta.
- Devuelve SOLO el texto hablado.`;
}

function textoDeContenido(valor) {
  if (valor == null) return '';
  if (typeof valor === 'string') return valor;
  if (Array.isArray(valor)) {
    return valor.map((parte) => {
      if (typeof parte === 'string') return parte;
      return String(parte?.text || parte?.content || parte?.respuesta || '');
    }).join('');
  }
  if (typeof valor === 'object') {
    return String(valor.text || valor.content || valor.respuesta || '');
  }
  return String(valor);
}

export function limpiarDiscurso(texto) {
  let out = String(texto || '').replace(/^\uFEFF/, '').trim();
  const cercado = out.match(/^```(?:\w+)?\s*([\s\S]*?)\s*```$/);
  if (cercado) out = cercado[1].trim();
  out = out.replace(/^["«]|["»]$/g, '').trim();
  return out;
}

export function extraerTextoModelo(payload) {
  if (payload == null) return '';
  if (typeof payload === 'string') return limpiarDiscurso(payload);

  const candidatos = [
    payload.respuesta,
    payload.texto,
    payload.discurso,
    payload.letra,
    payload.content,
    payload.message?.content,
    payload.choices?.[0]?.message?.content,
    payload.choices?.[0]?.text,
    payload.candidates?.[0]?.content?.parts?.map((p) => p?.text || '').join(''),
  ];
  for (const c of candidatos) {
    const limpio = limpiarDiscurso(textoDeContenido(c));
    if (limpio) return limpio;
  }
  return '';
}

export function discursoUtil(texto, plan) {
  const limpio = limpiarDiscurso(texto);
  if (!limpio) return false;
  const palabras = limpio.split(/\s+/).filter(Boolean).length;
  const minimo = Math.max(6, Math.min(18, Math.round((plan?.palabras || 12) * 0.25)));
  return palabras >= minimo && limpio.length >= 24;
}

export function mensajeErrorDiscurso(intentos = []) {
  const lista = Array.isArray(intentos) ? intentos.filter(Boolean) : [];
  if (!lista.length) {
    return 'No se pudo redactar el discurso: no hay un servicio de IA disponible ahora. Espera un momento y pulsa Generar discurso otra vez.';
  }
  const ia = lista.find((x) => /^ia-privada\b/.test(x));
  const respaldos = lista.filter((x) => !/^ia-privada\b/.test(x));
  if (ia && respaldos.length) {
    return 'No se pudo redactar el discurso. La IA privada no entregó el texto y los respaldos tampoco respondieron. Espera unos segundos y pulsa Generar discurso otra vez.';
  }
  if (ia) {
    return 'No se pudo redactar el discurso: la IA privada no entregó el texto. Espera unos segundos y pulsa Generar discurso otra vez.';
  }
  return 'No se pudo redactar el discurso: los servicios de IA no entregaron texto. Espera unos segundos y pulsa Generar discurso otra vez.';
}

function motivoHttp(status) {
  if (status === 401 || status === 403) return 'sin_autorizacion';
  if (status === 404) return 'no_encontrado';
  if (status === 429) return 'limite';
  if (status >= 500) return 'caido';
  return `http_${status || 0}`;
}

function motivoRed(err) {
  const name = String(err?.name || '');
  if (name === 'TimeoutError' || name === 'AbortError') return 'timeout';
  return 'red';
}

async function fetchJsonTimeout(url, opciones, timeoutMs, fetchImpl) {
  const ms = Math.max(250, Number(timeoutMs) || 1000);
  const response = await fetchImpl(url, {
    ...opciones,
    signal: AbortSignal.timeout(ms),
  });
  const data = await response.json().catch(() => null);
  return { response, data };
}

async function intentarIaPrivada({ system, prompt, plan, env, fetchImpl, timeoutMs }) {
  const clave = envEstudio('IA_PRIVADA_CLAVE', env);
  if (!clave) return { ok: false, motivo: 'ia-privada sin_clave' };
  const url = endpointChatIaPrivada(baseChatIaPrivada(env));
  try {
    const { response, data } = await fetchJsonTimeout(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${clave}`,
      },
      body: JSON.stringify({
        system,
        messages: [{ role: 'user', content: prompt }],
        max_tokens: plan.maxTokens,
        temperature: 0.65,
      }),
    }, timeoutMs, fetchImpl);
    if (!response.ok) return { ok: false, motivo: `ia-privada ${motivoHttp(response.status)}` };
    const texto = extraerTextoModelo(data);
    if (!discursoUtil(texto, plan)) return { ok: false, motivo: 'ia-privada vacio' };
    return { ok: true, texto, modelo: 'ia-privada', fuente: 'ia-privada' };
  } catch (err) {
    return { ok: false, motivo: `ia-privada ${motivoRed(err)}` };
  }
}

async function intentarGroq({ system, prompt, plan, env, fetchImpl, timeoutMs, modelo }) {
  const key = envEstudio('GROQ_API_KEY', env);
  if (!key) return { ok: false, motivo: 'groq sin_clave' };
  try {
    const { response, data } = await fetchJsonTimeout(
      'https://api.groq.com/openai/v1/chat/completions',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: modelo,
          temperature: 0.65,
          max_tokens: plan.maxTokens,
          reasoning_effort: 'low',
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: prompt },
          ],
        }),
      },
      timeoutMs,
      fetchImpl,
    );
    if (!response.ok) return { ok: false, motivo: `groq ${modelo} ${motivoHttp(response.status)}` };
    const texto = extraerTextoModelo(data);
    if (!discursoUtil(texto, plan)) return { ok: false, motivo: `groq ${modelo} vacio` };
    return { ok: true, texto, modelo, fuente: 'groq' };
  } catch (err) {
    return { ok: false, motivo: `groq ${modelo} ${motivoRed(err)}` };
  }
}

async function intentarGemini({ system, prompt, plan, env, fetchImpl, timeoutMs, modelo }) {
  const key = envEstudio('GEMINI_API_KEY', env);
  if (!key) return { ok: false, motivo: 'gemini sin_clave' };
  try {
    const { response, data } = await fetchJsonTimeout(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent?key=${encodeURIComponent(key)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.65,
            maxOutputTokens: plan.maxTokens,
          },
        }),
      },
      timeoutMs,
      fetchImpl,
    );
    if (!response.ok) return { ok: false, motivo: `gemini ${modelo} ${motivoHttp(response.status)}` };
    const texto = extraerTextoModelo(data);
    if (!discursoUtil(texto, plan)) return { ok: false, motivo: `gemini ${modelo} vacio` };
    return { ok: true, texto, modelo, fuente: 'gemini' };
  } catch (err) {
    return { ok: false, motivo: `gemini ${modelo} ${motivoRed(err)}` };
  }
}

export async function generarDiscurso({
  tema,
  tono = 'cercano',
  estilo = 'claro y directo',
  duracionSeg,
  payloadPlan,
  env = process.env,
  fetchImpl = fetch,
  ahora = () => Date.now(),
  presupuestoMs = PRESUPUESTO_DISCURSO_MS,
} = {}) {
  const temaLimpio = String(tema || '').trim();
  if (!temaLimpio) {
    return { ok: false, status: 400, error: 'Indica el producto o el tema del discurso.' };
  }

  const limites = limitesDiscursoPara(payloadPlan);
  const pedido = Number(duracionSeg ?? Math.min(30, limites.maxSeg));
  if (Number.isFinite(pedido) && pedido > limites.maxSeg + 0.01) {
    return {
      ok: false,
      status: 403,
      error: `El plan gratuito pide un discurso de ${limites.minSeg} a ${limites.maxSeg} s. Premium desbloquea discursos más largos.`,
      upgrade: true,
    };
  }

  const plan = planDiscurso(pedido, limites);
  const tonoLimpio = String(tono || 'cercano').trim() || 'cercano';
  const estiloLimpio = String(estilo || 'claro y directo').trim() || 'claro y directo';
  const director = directorFallback(temaLimpio, 'discurso');
  const prompt = armarPedidoDiscurso({
    tema: temaLimpio,
    tono: tonoLimpio,
    estilo: estiloLimpio,
    plan,
    director,
  });

  const inicio = ahora();
  const restante = () => Math.max(0, presupuestoMs - (ahora() - inicio));
  const intentos = [];

  const probar = async (fn, tope) => {
    if (restante() < 1200) {
      intentos.push('tiempo agotado');
      return null;
    }
    const resultado = await fn(Math.min(tope, restante() - 200));
    if (resultado?.ok) return resultado;
    if (resultado?.motivo) intentos.push(resultado.motivo);
    return null;
  };

  const ia = await probar(
    (timeoutMs) => intentarIaPrivada({
      system: SYSTEM_DISCURSO,
      prompt,
      plan,
      env,
      fetchImpl,
      timeoutMs,
    }),
    TIMEOUT_IA_PRIVADA_MS,
  );
  if (ia) return empaquetarExito(ia, plan, director, intentos);

  for (const modelo of MODELOS_GROQ_DISCURSO) {
    if (!envEstudio('GROQ_API_KEY', env)) {
      intentos.push('groq sin_clave');
      break;
    }
    const groq = await probar(
      (timeoutMs) => intentarGroq({
        system: SYSTEM_DISCURSO,
        prompt,
        plan,
        env,
        fetchImpl,
        timeoutMs,
        modelo,
      }),
      TIMEOUT_GROQ_MS,
    );
    if (groq) return empaquetarExito(groq, plan, director, intentos);
  }

  for (const modelo of MODELOS_GEMINI_DISCURSO) {
    if (!envEstudio('GEMINI_API_KEY', env)) {
      intentos.push('gemini sin_clave');
      break;
    }
    const gemini = await probar(
      (timeoutMs) => intentarGemini({
        system: SYSTEM_DISCURSO,
        prompt,
        plan,
        env,
        fetchImpl,
        timeoutMs,
        modelo,
      }),
      TIMEOUT_GEMINI_MS,
    );
    if (gemini) return empaquetarExito(gemini, plan, director, intentos);
  }

  return {
    ok: false,
    status: 502,
    error: mensajeErrorDiscurso(intentos),
    intentos,
  };
}

function empaquetarExito(resultado, plan, director, intentos) {
  return {
    ok: true,
    status: 200,
    success: true,
    letra: resultado.texto,
    discurso: resultado.texto,
    modelo: resultado.modelo,
    fuente: resultado.fuente,
    duracionSeg: plan.seg,
    palabrasObjetivo: plan.palabras,
    tipo: 'discurso',
    intentosPrevios: intentos,
    director: {
      intencion: director.intencion,
      inferencias: director.inferencias?.slice(0, 4) || [],
      resumen_es: director.resumen_es,
      via: director.via,
    },
  };
}
