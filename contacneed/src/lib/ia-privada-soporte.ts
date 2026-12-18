import { consumirRitmo, reiniciarRitmoBusqueda } from './busqueda-perfiles'
import { limpiarMarkdownVisible } from './texto-limpio'

export const IA_PRIVADA_MUSICA_DEFAULT =
  'https://fcov75--ia-privada-estudio-musica-servir.us-east.modal.run'
export const IA_PRIVADA_TIMEOUT_MS = 11_000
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

export function endpointChatIaPrivada(baseUrl?: string | null) {
  const base = String(baseUrl || IA_PRIVADA_MUSICA_DEFAULT)
    .trim()
    .replace(/\/$/, '')
  return `${base}/v1/chat`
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
  const base = String(opts.baseUrl ?? process.env.IA_PRIVADA_MUSICA_URL ?? '').trim()
  const fetchImpl = opts.fetchImpl ?? fetch
  try {
    const response = await fetchImpl(endpointChatIaPrivada(base || IA_PRIVADA_MUSICA_DEFAULT), {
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
    const name = err instanceof Error ? err.name : ''
    if (name === 'TimeoutError' || name === 'AbortError') {
      return { respuesta: null, motivo: 'timeout' }
    }
    return { respuesta: null, motivo: 'timeout' }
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
