import { createServerFn } from '@tanstack/react-start'
import { MAPA_RUTAS_CONTACNEED, responderSoporteIa } from '../lib/ia-privada-soporte'
import { askLlm } from '../lib/llm'
import { limpiarMarkdownVisible } from '../lib/texto-limpio'
import { getServerProfile, getServerUser } from '../lib/auth'
import { createSupabaseAdminClient } from '../lib/supabase.server'
import { type SesionViva } from '../lib/cursos-educativos'
import { esPreguntaEscuela, hechosDesdeCatalogo, redactarInformeEscuela } from '../lib/informes-escuela'

async function cargarHechosEscuela() {
  try {
    const supabase = createSupabaseAdminClient()
    const { data } = await supabase
      .from('ecosistema_entitlements')
      .select('metadata')
      .eq('producto', 'escuela_agenda')
      .eq('status', 'active')
      .limit(1)
      .maybeSingle()
    const sesiones = ((data?.metadata as { sesiones?: SesionViva[] } | null)?.sesiones || []).filter(Boolean)
    return hechosDesdeCatalogo(sesiones)
  } catch {
    return hechosDesdeCatalogo([])
  }
}

const SYSTEM_CONTEXT = `ContacNeed es la red social mexicana del Ecosistema CMS VIAM: conecta oficios, profesiones y especialidades por estado, y se refuerza con Nexus, Video Diamante, Vida Diaria y el Círculo CMS-Plus.
Funciones clave ContacNeed: Pizarra (formato N/S/U negrita/tachado/subrayado, enlaces clicables, compartir multi-red), filtro por 32 estados, buscador, Mis Favoritos (corazón privado en perfiles), Radio IA VIAM, tienda/perfil, membresía PRO (Stripe o PayPal: $300 MXN/mes, $3,000 MXN/año), chat en vivo, Maps GPS, Grupos PRO, Mi Proyecto (obras), Tu Contador Privado (ingresos/egresos), expediente clínico NOM-004 con justificantes y referencias (salud; cuota según CMS-Plus), registro con oficio/profesión/especialidad, perfil verificado, panel admin (incl. cortesías Vida Diaria), órgano de encuentro (voz con faro; nunca presenta personas sin veto humano).
Vida Diaria: app hermana de hábitos y calma del ecosistema. Desde ContacNeed Admin se pueden otorgar cortesías PRO estratégicas (sin cobro) a personas clave. No inventes precios de Vida Diaria si no están publicados.
Escuela de principios vitalicios (/escuela): educación contínua de vida y salud física y mental. Cursos ya impartidos: «El cuerpo escucha», «Léete y lee», «La pausa que decide», «La palabra que no obliga», «Círculo CMS-Plus Membresías», «No es dinero, es energía», «El salto que despierta», «La mente que endurece», «Lo que decide sin ti», «La mente que crea fortuna», «La multiplicación silenciosa», «El código de la realidad», «La sintonización que permite» y «El mensaje que no se repite». Recuperación: 200 MXN por curso (no es ContacNeed PRO). En /escuela hay un muro «¿Qué curso necesitas?» para solicitar temas nuevos. Las sesiones en vivo tienen su propia cuota y Zoom solo si el docente los publicó. NUNCA inventes precios, fechas, cupos ni ligas de Zoom. Si no están en los hechos, di que no están publicados. No sustituye médico ni psicoterapia.
Círculo CMS-Plus (/circulo-cms-plus): Plata $499, Oro $899, Platino $1,499, Diamante $2,499 MXN/mes. Incluye Plus (Nexus+ContacNeed PRO+IA VIAM+Video Diamante; puente a Vida Diaria según operación del CMS), créditos de salud, círculo de beneficiarios y citas en https://calendly.com/multidisciplinarioags. Orientación de venta: PRO si el dolor es clientes/cierre; CMS-Plus si quiere salud + Plus digital completo. Curso «Círculo CMS-Plus Membresías» en /escuela.
Cloudinary sube fotos/videos con preset contacneed_uploads. Soporte técnico: pedir correo, navegador y captura del error.`  // pragma: allowlist secret

const PIZARRA_SKILL = `Cuando pidan qué publicar, ideas de contenido o cómo usar la pizarra, da sugerencias PRÁCTICAS según su oficio/profesión/especialidad:
- Foto propia: antes/después, producto en uso, herramienta, resultado, local o equipo.
- YouTube: tutorial corto, testimonio, recorrido del taller, demo de 1 minuto; pegar el enlace en la publicación.
- Material propio: cotización de ejemplo (sin datos privados), catálogo, certificado, ficha técnica, horario.
Cada idea debe incluir: qué mostrar, un texto corto listo para copiar, y por qué convence en su zona. No hables solo de colores.`

const FAQ_ENTRIES: Record<string, string> = {
  registro:
    'Regístrate en /registro: nombre, email, contraseña, dirección, CP, celular, estado, municipio y tu oficio/profesión/especialidad. La cédula solo aplica a profesionales o especialistas.',
  pro: 'ContacNeed PRO ($300 MXN/mes o $3,000 MXN/año) desbloquea tienda personalizada y mayor visibilidad. Paga con Stripe en "Subir de nivel" o PayPal: paypal.me/JValdezOsorio/300.00MXN (mensual) y /3000.00MXN (anual).',
  publicar:
    'En la Pizarra escribe tu mensaje, adjunta foto/video desde la galería o pega enlace de YouTube. Publica lo de tu oficio: un trabajo reciente, un demo en YouTube o material propio (catálogo, certificado). El botón "Qué publicar" te da ideas concretas.',
  estados:
    'Al entrar ves publicaciones de todos los estados. Usa el selector lateral "Filtrar por estado" para ver solo tu entidad.',
  cloudinary:
    'Si falla la subida de imagen, verifica conexión y vuelve a intentar. El preset correcto es contacneed_uploads en Cloudinary dgkruw6n7.',  // pragma: allowlist secret
  soporte:
    'Para ayuda humana, envía tu correo de cuenta, descripción del problema y captura de pantalla al equipo de ContacNeed.',
  escuela:
    'La Escuela de principios vitalicios está en /escuela. Cursos ya dados incluyen El cuerpo escucha, Léete y lee, La pausa que decide, La palabra que no obliga, Círculo CMS-Plus Membresías, No es dinero es energía, El salto que despierta, La mente que endurece, Lo que decide sin ti, La mente que crea fortuna, La multiplicación silenciosa, El código de la realidad, La sintonización que permite y El mensaje que no se repite (200 MXN de recuperación por curso). En la escuela también hay un muro «¿Qué curso necesitas?» para pedir temas nuevos. Pulsa «Pedir informes» o «Quiero inscribirme» para orientación concreta. Nada de esto sustituye al médico ni al psicoterapeuta.',
  cmsPlus:
    'El Círculo CMS-Plus une salud + ContacNeed PRO + Nexus + IA VIAM + Video Diamante (y puente operativo a Vida Diaria). Niveles: Plata $499, Oro $899, Platino $1,499, Diamante $2,499 MXN/mes (créditos de consulta, beneficiarios con descuento y Plus digital). Actívalo en /circulo-cms-plus. Si solo te faltan clientes, ContacNeed PRO ($300/mes) puede bastar; si quieres salud + club completo, CMS-Plus. Curso «Círculo CMS-Plus Membresías» en /escuela.',
  contacneed:
    'ContacNeed es la red de oficios por estado del ecosistema CMS VIAM: pizarra con formato N/S/U y enlaces, favoritos privados, tienda, chat PRO, Grupos, Mi Proyecto, Contador Privado, expediente (justificantes/referencias), Escuela y puente a Vida Diaria. Regístrate gratis en /registro. PRO $300 MXN/mes o $3,000/año. Salud + Plus completo: /circulo-cms-plus o curso «Círculo CMS-Plus Membresías» en /escuela.',
  vidaDiaria:
    'Vida Diaria es la app de hábitos y calma del ecosistema CMS VIAM. Complementa ContacNeed/Nexus. Las cortesías PRO estratégicas se gestionan desde ContacNeed Admin. Si preguntas por precio público y no está publicado, dilo con claridad y ofrece ContacNeed gratis o CMS-Plus según el dolor del usuario.',
}

function matchFaq(question: string) {
  const normalized = question.toLowerCase()

  if (esPreguntaEscuela(question)) {
    return redactarInformeEscuela(hechosDesdeCatalogo([]), question)
  }
  if (
    normalized.includes('cms-plus') ||
    normalized.includes('cms plus') ||
    normalized.includes('círculo cms') ||
    normalized.includes('circulo cms') ||
    normalized.includes('membresía') ||
    normalized.includes('membresia') ||
    normalized.includes('nivel plata') ||
    normalized.includes('nivel oro') ||
    normalized.includes('nivel platino') ||
    normalized.includes('nivel diamante')
  ) {
    return FAQ_ENTRIES.cmsPlus
  }
  if (
    normalized.includes('vida diaria') ||
    normalized.includes('vidadiaria') ||
    normalized.includes('cortesía') ||
    normalized.includes('cortesia')
  ) {
    return FAQ_ENTRIES.vidaDiaria
  }
  if (
    normalized.includes('contacneed') ||
    normalized.includes('contador privado') ||
    normalized.includes('expediente') ||
    normalized.includes('favoritos') ||
    normalized.includes('qué es esta red') ||
    normalized.includes('que es esta red')
  ) {
    return FAQ_ENTRIES.contacneed
  }
  if (normalized.includes('cloudinary') || normalized.includes('upload') || normalized.includes('subir')) {
    return FAQ_ENTRIES.cloudinary
  }
  if (
    normalized.includes('pro') ||
    normalized.includes('pago') ||
    normalized.includes('stripe') ||
    normalized.includes('paypal')
  ) {
    return FAQ_ENTRIES.pro
  }
  if (normalized.includes('estado') || normalized.includes('ubicacion') || normalized.includes('ubicación')) {
    return FAQ_ENTRIES.estados
  }
  if (
    normalized.includes('public') ||
    normalized.includes('video') ||
    normalized.includes('youtube') ||
    normalized.includes('pizarra') ||
    normalized.includes('foto') ||
    normalized.includes('contenido')
  ) {
    return FAQ_ENTRIES.publicar
  }
  if (normalized.includes('registr') || normalized.includes('cuenta') || normalized.includes('login')) {
    return FAQ_ENTRIES.registro
  }

  return FAQ_ENTRIES.soporte
}

function profileLines(profile: Awaited<ReturnType<typeof getServerProfile>>, user: Awaited<ReturnType<typeof getServerUser>>) {
  if (!user) return 'Visitante sin cuenta (puede explorar la pizarra y registrarse gratis).'
  return [
    `Nombre: ${profile?.nombre ?? 'Sin nombre'}`,
    `Estado: ${profile?.estado ?? 'Sin definir'}`,
    `Municipio: ${profile?.municipio ?? 'Sin definir'}`,
    `Oficio/profesión/especialidad: ${profile?.habilidad_empirica ?? 'Sin definir'}`,
    `Descripción: ${profile?.descripcion_profesion ?? 'Sin definir'}`,
    `PRO: ${profile?.es_pro ? 'sí' : 'no'}`,
    `Verificado: ${profile?.verificado ? 'sí' : 'no'}`,
  ].join('\n')
}

function fallbackPostIdeas(oficio: string, estado: string) {
  const rubro = oficio.trim() || 'tu oficio'
  const zona = estado.trim() || 'tu estado'
  return [
    `Foto de un trabajo reciente de ${rubro} en ${zona}: muestra el resultado y escribe «¿Alguien necesita esto esta semana? Cotización sin compromiso».`,
    `Video corto de YouTube (1–3 min) haciendo el proceso de ${rubro}. Pega el enlace y en el texto explica qué van a ver y para quién es.`,
    `Material propio: sube una imagen de tu catálogo, certificado o herramienta y cuenta un caso real (sin datos privados) para generar confianza local.`,
  ]
}

export const getPersonalizedGuideFn = createServerFn({ method: 'GET' }).handler(async () => {
  const user = await getServerUser()
  const profile = user ? await getServerProfile(user.id) : null

  const context = profileLines(profile, user)

  const answer = await askLlm({
    system: `${SYSTEM_CONTEXT}

Eres la guía de bienvenida del Ecosistema CMS VIAM / ContacNeed. Da UN consejo personalizado y accionable (máximo 3 oraciones) según su situación. Menciona funciones concretas según aplique: pizarra (formato N/S/U, enlaces, multi-red), favoritos, filtro por estado, tienda, Contador Privado (oficios), expediente/justificantes (salud), Grupos/Mi Proyecto, PRO vs CMS-Plus, Vida Diaria, Escuela o registro. Si no es PRO, sugiere PRO para clientes o CMS-Plus si busca salud+Plus. Tono cercano en español mexicano.`,
    user: `Perfil del usuario:\n${context}\n\n¿Qué debería hacer primero en el ecosistema ContacNeed / CMS VIAM?`,
    maxSentences: 3,
  })

  if (answer) return { tip: limpiarMarkdownVisible(answer) }

  if (!user) {
    return {
      tip: 'Explora la pizarra con "Todos los estados", filtra por tu entidad en el menú lateral y regístrate para publicar tu oficio.',
    }
  }

  if (!profile?.estado) {
    return {
      tip: 'Completa tu estado y oficio en Mi Perfil para que te encuentren al filtrar por tu región. Luego publica una foto de tu trabajo en la Pizarra.',
    }
  }

  if (!profile?.es_pro) {
    return {
      tip: `Ya estás en ${profile.estado}. Publica una foto de tu ${profile.habilidad_empirica || 'oficio'} en la Pizarra (usa formato N/S/U), arma tu tienda y guarda Favoritos. Si te faltan clientes activa PRO; si quieres salud + Plus completo, mira CMS-Plus.`,
    }
  }

  return {
    tip: 'Publica tu anuncio PRO, mantén tienda y Contador al día, usa Favoritos para no perder contactos clave y revisa CMS-Plus o Vida Diaria si quieres salud o constancia diaria además de la red.',
  }
})

export const askSupportBotFn = createServerFn({ method: 'POST' })
  .inputValidator((d: { question: string }) => d)
  .handler(async ({ data }) => {
    const question = data.question.trim()
    if (!question) return { answer: 'Escribe tu pregunta y te ayudo con ContacNeed.' }

    const user = await getServerUser()
    const profile = user ? await getServerProfile(user.id) : null
    const context = profileLines(profile, user)

    if (esPreguntaEscuela(question)) {
      try {
        const hechos = await cargarHechosEscuela()
        return { answer: redactarInformeEscuela(hechos, question) }
      } catch {
        return { answer: redactarInformeEscuela(hechosDesdeCatalogo([]), question) }
      }
    }

    const system = `${SYSTEM_CONTEXT}

${MAPA_RUTAS_CONTACNEED}

${PIZARRA_SKILL}

Eres el asistente de la pizarra y soporte de ContacNeed. Responde en español mexicano, máximo 6 oraciones, tono cercano y profesional.
Si piden ideas de publicación, da 2 o 3 sugerencias concretas (foto, YouTube o material propio) según el oficio del perfil.
Nunca inventes precios de la Escuela, cuotas en vivo ni ligas de Zoom.
No uses Markdown ni asteriscos. No inventes secciones: no existe «Apps».
Si no sabes algo técnico, indica cómo contactar soporte.
Perfil actual:
${context}`

    return responderSoporteIa({
      question,
      system,
      ritmoKey: user?.id || 'anon',
      faq: matchFaq,
    })
  })

export const sugerirPublicacionPizarraFn = createServerFn({ method: 'POST' })
  .inputValidator((d: { pista?: string }) => d)
  .handler(async ({ data }) => {
    const user = await getServerUser()
    const profile = user ? await getServerProfile(user.id) : null
    const oficio = profile?.habilidad_empirica?.trim() || ''
    const estado = profile?.estado?.trim() || ''
    const descripcion = profile?.descripcion_profesion?.trim() || ''
    const pista = (data.pista || '').trim()

    const answer = await askLlm({
      system: `Eres editor de contenido para la pizarra de ContacNeed. Devuelve SOLO JSON:
{"ideas":["...","...","..."]}
Tres ideas prácticas y distintas: 1) foto propia, 2) YouTube o video, 3) material propio del oficio.
Cada idea es 1 o 2 oraciones en español mexicano, listas para copiar o adaptar. Nada de paletas de color.`,
      user: `Oficio: ${oficio || 'sin oficio en perfil'}
Estado: ${estado || 'México'}
Descripción: ${descripcion || 'sin descripción'}
Pista del usuario: ${pista || 'quiere ideas para publicar hoy'}
¿Tiene cuenta?: ${user ? 'sí' : 'no'}`,
      maxSentences: 8,
      maxTokens: 700,
    })

    const fallback = fallbackPostIdeas(oficio, estado)
    if (!answer) return { ideas: fallback }

    const match = answer.match(/\{[\s\S]*\}/)
    if (!match) return { ideas: fallback }
    try {
      const parsed = JSON.parse(match[0]) as { ideas?: unknown }
      const ideas = Array.isArray(parsed.ideas)
        ? parsed.ideas.map((item) => String(item).trim()).filter(Boolean).slice(0, 3)
        : []
      return { ideas: ideas.length ? ideas : fallback }
    } catch {
      return { ideas: fallback }
    }
  })
