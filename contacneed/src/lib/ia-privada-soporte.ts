import { consumirRitmo, reiniciarRitmoBusqueda } from './busqueda-perfiles'
import { limpiarMarkdownVisible } from './texto-limpio'

/** H100 de Estudio. Se queda caliente 300 s y no comparte VRAM con música. */
export const IA_PRIVADA_CHAT_DEFAULT =
  'https://fcov75--ia-privada-estudio-estudio-servir.us-east.modal.run'
/**
 * Tope de la función SSR `server` en contacneed/netlify.toml.
 * Netlify corta esa función a los 26 s.
 */
export const TOPE_SSR_CONTACNEED_MS = 26_000
/**
 * Frío medido de estudio-servir /v1/chat: 18.2 s.
 * 23 s entra en los 26 s de la función y deja margen para responder.
 * Un timeout no encadena Groq (6 s): no alcanzaría antes del corte.
 * Un 503, un DNS o una conexión caída sí lo intentan, porque fallan enseguida.
 */
export const IA_PRIVADA_TIMEOUT_MS = 23_000
export const RESPALDO_TIMEOUT_MS = 6_000
export const RESPALDO_MODELO = 'openai/gpt-oss-20b'
export const MAX_PREGUNTA_CHARS = 600
export const MAX_PREGUNTAS_POR_MINUTO = 8

export const MAPA_RUTAS_CONTACNEED = `Mapa real de ContacNeed (solo estas rutas y secciones; no inventes otras):
- / Pizarra
- /vida-diaria Vida Diaria / Copiloto Vida (entrada fija del menú; /copiloto redirige aquí)
- /escuela Escuela de principios
- /circulo-cms-plus Círculo CMS-Plus
- /avisos Avisos
- /mensajes Mensajes
- /grupos Grupos (PRO)
- /mi-proyecto Mi Proyecto (PRO)
- /expediente-clinico Expediente clínico
- /tu-contador-privado Tu Contador Privado (ahí vive el dinero; Vida Diaria no lo duplica)
- /profile Mi Perfil
- /radio Radio IA VIAM
- /registro Registro
- /login Iniciar sesión
- /privacidad Privacidad
- /terminos Términos
- /admin Panel Admin (solo administrador)
- /u/$userId Perfil público
Nexus Presencia abre fuera de ContacNeed: https://centromultidisciplinarioags.com/nexus#organo-piloto
Copiloto Vida externo, cuenta aparte: https://copiloto-vida.apps.grok.bot
No existe una sección llamada «Apps». No la menciones ni la inventes.`

/** IA_PRIVADA_CHAT_URL si está puesta; si no, el default permanente de Estudio. */
export function baseChatIaPrivada(env: Record<string, string | undefined> = process.env) {
  const propia = String(env.IA_PRIVADA_CHAT_URL ?? '').trim()
  return propia || IA_PRIVADA_CHAT_DEFAULT
}

export function endpointChatIaPrivada(baseUrl?: string | null) {
  const base = String(baseUrl || IA_PRIVADA_CHAT_DEFAULT)
    .trim()
    .replace(/\/$/, '')
  return `${base}/v1/chat`
}

/** Timeout de la espera propia. El resto (503, DNS, conexión) es un error y sí usa Groq. */
export function motivoFalloRed(err: unknown): 'timeout' | 'error' {
  const name =
    err && typeof err === 'object' && 'name' in err ? String((err as { name?: unknown }).name || '') : ''
  if (name === 'TimeoutError' || name === 'AbortError') return 'timeout'
  return 'error'
}

export function cuerpoChatIaPrivada(system: string, content: string) {
  return {
    system,
    messages: [{ role: 'user' as const, content }],
    max_tokens: 450,
    temperature: 0.3,
  }
}

export type MotivoIa = 'ok' | 'sin_clave' | 'timeout' | 'error'

export async function preguntarIaPrivada(opts: {
  system: string
  content: string
  clave?: string | null
  baseUrl?: string | null
  fetchImpl?: typeof fetch
  timeoutMs?: number
}): Promise<{ respuesta: string | null; motivo: MotivoIa }> {
  const clave = String(opts.clave ?? process.env.IA_PRIVADA_CLAVE ?? '').trim()
  if (!clave) return { respuesta: null, motivo: 'sin_clave' }
  const base = opts.baseUrl != null ? String(opts.baseUrl) : baseChatIaPrivada()
  const fetchImpl = opts.fetchImpl ?? fetch
  try {
    const response = await fetchImpl(endpointChatIaPrivada(base), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${clave}`,
      },
      body: JSON.stringify(cuerpoChatIaPrivada(opts.system, opts.content)),
      signal: AbortSignal.timeout(opts.timeoutMs ?? IA_PRIVADA_TIMEOUT_MS),
    })
    if (!response.ok) return { respuesta: null, motivo: 'error' }
    const payload = (await response.json().catch(() => null)) as { respuesta?: unknown } | null
    const text = payload?.respuesta
    if (!text || !String(text).trim()) return { respuesta: null, motivo: 'error' }
    return { respuesta: limpiarMarkdownVisible(String(text)), motivo: 'ok' }
  } catch (err) {
    return { respuesta: null, motivo: motivoFalloRed(err) }
  }
}

/** Un solo modelo de respaldo, timeout corto. No encadena Groq + Gemini. */
export async function preguntarModeloRespaldo(opts: {
  system: string
  content: string
  apiKey?: string | null
  fetchImpl?: typeof fetch
  timeoutMs?: number
}): Promise<string | null> {
  const key = String(opts.apiKey ?? process.env.GROQ_API_KEY ?? '').trim()
  if (!key) return null
  const fetchImpl = opts.fetchImpl ?? fetch
  try {
    const response = await fetchImpl('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: RESPALDO_MODELO,
        temperature: 0.3,
        max_tokens: 450,
        messages: [
          { role: 'system', content: opts.system },
          { role: 'user', content: opts.content },
        ],
      }),
      signal: AbortSignal.timeout(opts.timeoutMs ?? RESPALDO_TIMEOUT_MS),
    })
    if (!response.ok) return null
    const payload = (await response.json().catch(() => null)) as {
      choices?: Array<{ message?: { content?: unknown } }>
    } | null
    const text = payload?.choices?.[0]?.message?.content
    return text ? limpiarMarkdownVisible(String(text)) : null
  } catch {
    return null
  }
}

export async function responderSoporteIa(opts: {
  question: string
  system: string
  ritmoKey: string
  faq: (question: string) => string
  preguntarIa?: typeof preguntarIaPrivada
  preguntarRespaldo?: typeof preguntarModeloRespaldo
}) {
  const question = opts.question.trim()
  if (!question) return { answer: 'Escribe tu pregunta y te ayudo con ContacNeed.' }
  if (question.length > MAX_PREGUNTA_CHARS) {
    return {
      answer: `La pregunta es muy larga. Resúmela en ${MAX_PREGUNTA_CHARS} caracteres o menos.`,
    }
  }
  if (!consumirRitmo(`soporte:${opts.ritmoKey}`, MAX_PREGUNTAS_POR_MINUTO, 60_000)) {
    return { answer: 'Vas muy rápido. Espera un momento y vuelve a preguntar.' }
  }

  const ia = await (opts.preguntarIa ?? preguntarIaPrivada)({
    system: opts.system,
    content: question,
  })
  if (ia.motivo === 'ok' && ia.respuesta) return { answer: ia.respuesta }

  // Arranque en frío o timeout: no encadenar otro modelo; el FAQ responde al momento.
  if (ia.motivo === 'timeout') {
    return { answer: limpiarMarkdownVisible(opts.faq(question)) }
  }

  const respaldo = await (opts.preguntarRespaldo ?? preguntarModeloRespaldo)({
    system: opts.system,
    content: question,
  })
  if (respaldo) return { answer: limpiarMarkdownVisible(respaldo) }
  return { answer: limpiarMarkdownVisible(opts.faq(question)) }
}

export function reiniciarRitmoSoporte() {
  reiniciarRitmoBusqueda()
}
