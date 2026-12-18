import assert from 'node:assert/strict'
import fs from 'node:fs'
import { decisionLecturaPerfilServidor, puedeVerCelularPublico } from '../contacneed/src/lib/perfil-acceso.ts'
import { enlacePublicoSeguro } from '../contacneed/src/lib/enlace-publico.ts'
import { escapeHtml } from '../contacneed/src/lib/html-escape.ts'
import { htmlResumenContador } from '../contacneed/src/lib/contador-impresion.ts'
import { sesionPerteneceAlUsuario } from '../contacneed/src/lib/stripe-owner.ts'
import {
  construirFilaOAuth,
  elegirFuenteMismoCorreo,
} from '../contacneed/src/lib/oauth-profile-link.ts'
import {
  clausulaIlikePerfiles,
  reiniciarRitmoBusqueda,
  terminoBusquedaSeguro,
  tokensEncuentro,
} from '../contacneed/src/lib/busqueda-perfiles.ts'
import {
  IA_PRIVADA_CHAT_DEFAULT,
  IA_PRIVADA_TIMEOUT_MS,
  MAPA_RUTAS_CONTACNEED,
  RESPALDO_TIMEOUT_MS,
  TOPE_SSR_CONTACNEED_MS,
  baseChatIaPrivada,
  cuerpoChatIaPrivada,
  endpointChatIaPrivada,
  motivoFalloRed,
  preguntarIaPrivada,
  reiniciarRitmoSoporte,
  responderSoporteIa,
} from '../contacneed/src/lib/ia-privada-soporte.ts'
import { limpiarMarkdownVisible } from '../contacneed/src/lib/texto-limpio.ts'
import {
  puedeFirmarMedio,
  refPrivada,
  refPrivadaAutorizada,
  rutaMedioPrivado,
} from '../contacneed/src/lib/private-media.ts'
import { perfilNecesitaOnboarding } from '../contacneed/src/lib/signup-validation.ts'

const read = (path) => fs.readFileSync(path, 'utf8')
const cn = 'contacneed'

// Perfil de servidor: solo el dueño o un admin verificado en servidor.
assert.equal(
  decisionLecturaPerfilServidor({
    sessionUserId: 'user-a',
    requestedUserId: 'user-b',
    sessionEsAdminVerificado: false,
  }),
  'denegado',
)
assert.equal(
  decisionLecturaPerfilServidor({
    sessionUserId: 'user-a',
    requestedUserId: 'user-a',
    sessionEsAdminVerificado: false,
  }),
  'propio',
)
assert.equal(
  decisionLecturaPerfilServidor({
    sessionUserId: null,
    requestedUserId: 'user-b',
    sessionEsAdminVerificado: true,
  }),
  'denegado',
)
assert.equal(
  decisionLecturaPerfilServidor({
    sessionUserId: 'admin-1',
    requestedUserId: 'user-b',
    sessionEsAdminVerificado: true,
  }),
  'admin',
)

const authFn = read(`${cn}/src/server/auth.functions.ts`)
assert.match(authFn, /decisionLecturaPerfilServidor/)
assert.match(authFn, /sessionEsAdminVerificado: Boolean\(admin && admin\.user\.id === session\?\.id\)/)
assert.match(authFn, /No autorizado para ver este perfil/)

// Celular público solo con contacto aceptado o siendo el dueño.
assert.equal(puedeVerCelularPublico({ esDueno: false, esContacto: false }), false)
assert.equal(puedeVerCelularPublico({ esDueno: false, esContacto: true }), true)
assert.equal(puedeVerCelularPublico({ esDueno: true, esContacto: false }), true)
assert.match(read(`${cn}/src/server/social.functions.ts`), /puedeVerCelularPublico/)

// Enlaces de anuncios.
assert.equal(enlacePublicoSeguro('javascript:alert(1)'), null)
assert.equal(enlacePublicoSeguro('http://contacneed.com/x'), null)
assert.equal(enlacePublicoSeguro('//evil.test'), null)
assert.equal(enlacePublicoSeguro('https://contacneed.com/aviso'), 'https://contacneed.com/aviso')
assert.equal(enlacePublicoSeguro('/tu-contador-privado'), '/tu-contador-privado')
assert.match(read(`${cn}/src/server/ads.functions.ts`), /enlacePublicoSeguro|enlaceAnuncio/)
assert.match(read(`${cn}/src/components/TopBannerBar.tsx`), /enlacePublicoSeguro/)
assert.match(read(`${cn}/src/components/ProAdPanel.tsx`), /enlacePublicoSeguro/)

// Impresión del contador: el concepto no se inyecta como HTML.
const html = htmlResumenContador({
  tituloPeriodo: 'marzo 2026',
  ingresos: '$1',
  egresos: '$2',
  saldo: '$3',
  saldoAnio: '$4',
  categorias: [],
  movimientos: [
    {
      fecha: '2026-03-01',
      tipo: 'ingreso',
      categoria: 'ventas',
      concepto: '<script>alert(1)</script>',
      monto: '$9',
    },
  ],
  nota: 'nota',
})
assert.equal(html.includes('<script>alert(1)</script>'), false)
assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/)
assert.match(escapeHtml(`"onclick='x'`), /&quot;/)
assert.match(read(`${cn}/src/components/contador/ContadorPrivadoApp.tsx`), /htmlResumenContador/)

// Stripe: userId obligatorio y exacto. Un correo compartido no basta.
assert.equal(sesionPerteneceAlUsuario(undefined, 'user-a'), false)
assert.equal(sesionPerteneceAlUsuario('', 'user-a'), false)
assert.equal(sesionPerteneceAlUsuario('user-b', 'user-a'), false)
assert.equal(sesionPerteneceAlUsuario('user-a', 'user-a'), true)
const stripe = read(`${cn}/src/server/stripe.functions.ts`)
assert.match(stripe, /sesionPerteneceAlUsuario\(session\.metadata\?\.userId, user\.id\)/)
assert.equal(stripe.includes('!s.metadata?.userId'), false)

// Google sobre un correo que ya tenía oficio: la sesión hereda datos y no reabre el formulario.
const fuente = {
  id: 'viejo',
  correo: 'dueno@example.com',
  nombre: 'Ana',
  tipo_miembro: 'Oficio',
  habilidad_empirica: 'Carpintería',
  fecha_registro: '2024-01-01T00:00:00.000Z',
}
assert.equal(elegirFuenteMismoCorreo([fuente])?.id, 'viejo')
const heredada = construirFilaOAuth({
  userId: 'nuevo-google',
  email: 'dueno@example.com',
  nombreGoogle: 'Ana Google',
  avatarGoogle: null,
  fuente,
  ahoraIso: '2026-12-18T00:00:00.000Z',
  codigoReferido: 'ABC',
})
assert.equal(heredada.fila.habilidad_empirica, 'Carpintería')
assert.equal(heredada.fila.tipo_miembro, 'Oficio')
assert.equal(heredada.fila.nombre, 'Ana')
assert.equal(heredada.needs_onboarding, false)
assert.equal(
  perfilNecesitaOnboarding(
    { tipo_miembro: 'Oficio', fecha_registro: '2024-01-01T00:00:00.000Z' },
    { otrasCuentasMismoCorreo: [fuente] },
  ),
  false,
)
assert.match(read(`${cn}/src/components/MemberOnboardingModal.tsx`), /Más tarde/)
assert.equal(read(`${cn}/src/components/MemberOnboardingModal.tsx`).includes('Más tarde (1–2 veces)'), false)

// Búsqueda en base, no 400 filas en memoria.
assert.equal(terminoBusquedaSeguro('a'), null)
assert.equal(terminoBusquedaSeguro('carpintero,or(id.eq.1)'), 'carpintero or id eq 1')
assert.match(clausulaIlikePerfiles('fisioterapeuta'), /habilidad_empirica\.ilike\.%fisioterapeuta%/)
assert.deepEqual(tokensEncuentro('un fisioterapeuta'), ['fisioterapeuta'])
const social = read(`${cn}/src/server/social.functions.ts`)
assert.equal(social.includes('.limit(400)'), false)
assert.match(social, /clausulaIlikePerfiles/)
const organo = read(`${cn}/src/server/organo.functions.ts`)
assert.equal(organo.includes('.limit(400)'), false)
assert.match(organo, /clausulaEncuentro/)
reiniciarRitmoBusqueda()

// IA Privada (Estudio) primero, un respaldo si el fallo es rápido, FAQ si hay timeout.
assert.equal(IA_PRIVADA_CHAT_DEFAULT, 'https://fcov75--ia-privada-estudio-estudio-servir.us-east.modal.run')
assert.equal(endpointChatIaPrivada(''), `${IA_PRIVADA_CHAT_DEFAULT}/v1/chat`)
assert.equal(endpointChatIaPrivada('https://ia.example/'), 'https://ia.example/v1/chat')
assert.equal(baseChatIaPrivada({}), IA_PRIVADA_CHAT_DEFAULT)
assert.equal(
  baseChatIaPrivada({ IA_PRIVADA_CHAT_URL: 'https://override.example/estudio' }),
  'https://override.example/estudio',
)
assert.equal(
  baseChatIaPrivada({ IA_PRIVADA_MUSICA_URL: 'https://musica.example/no-usar' }),
  IA_PRIVADA_CHAT_DEFAULT,
)
assert.deepEqual(cuerpoChatIaPrivada('sistema', 'hola'), {
  system: 'sistema',
  messages: [{ role: 'user', content: 'hola' }],
  max_tokens: 450,
  temperature: 0.3,
})
assert.ok(IA_PRIVADA_TIMEOUT_MS >= 22_000 && IA_PRIVADA_TIMEOUT_MS <= 24_000)
assert.equal(TOPE_SSR_CONTACNEED_MS, 26_000)
assert.ok(IA_PRIVADA_TIMEOUT_MS + 1_500 < TOPE_SSR_CONTACNEED_MS)
assert.ok(IA_PRIVADA_TIMEOUT_MS + RESPALDO_TIMEOUT_MS > TOPE_SSR_CONTACNEED_MS)
assert.match(read(`${cn}/netlify.toml`), /\[functions\.server\][\s\S]*?timeout\s*=\s*26/)
assert.equal(motivoFalloRed(Object.assign(new Error('corte'), { name: 'TimeoutError' })), 'timeout')
assert.equal(motivoFalloRed(Object.assign(new Error('corte'), { name: 'AbortError' })), 'timeout')
assert.equal(motivoFalloRed(new TypeError('fetch failed')), 'error')
assert.equal(motivoFalloRed(Object.assign(new Error('dns'), { code: 'ENOTFOUND' })), 'error')
assert.match(MAPA_RUTAS_CONTACNEED, /\/vida-diaria/)
assert.match(MAPA_RUTAS_CONTACNEED, /No existe una sección llamada «Apps»/)
assert.equal(limpiarMarkdownVisible('Hola **Vida Diaria**'), 'Hola Vida Diaria')

const llamadas = []
const iaOk = await preguntarIaPrivada({
  system: 'sys',
  content: 'pregunta',
  clave: 'clave-de-prueba',
  baseUrl: 'https://ia.example',
  fetchImpl: async (url, init) => {
    llamadas.push({ url, init })
    return {
      ok: true,
      json: async () => ({ respuesta: 'Ve a **Vida Diaria** en /vida-diaria' }),
    }
  },
})
assert.equal(iaOk.motivo, 'ok')
assert.equal(iaOk.respuesta.includes('**'), false)
assert.match(iaOk.respuesta, /Vida Diaria/)
assert.equal(llamadas[0].url, 'https://ia.example/v1/chat')
const headers = llamadas[0].init.headers
assert.equal(headers.Authorization, 'Bearer clave-de-prueba')
assert.equal(JSON.parse(llamadas[0].init.body).temperature, 0.3)

const sinClave = await preguntarIaPrivada({ system: 's', content: 'c', clave: '' })
assert.equal(sinClave.motivo, 'sin_clave')

reiniciarRitmoSoporte()
let respaldoVeces = 0
const porTimeout = await responderSoporteIa({
  question: '¿Dónde está Vida Diaria?',
  system: 'sys',
  ritmoKey: 'test-timeout',
  faq: () => 'FAQ **vida** en /vida-diaria',
  preguntarIa: async () => ({ respuesta: null, motivo: 'timeout' }),
  preguntarRespaldo: async () => {
    respaldoVeces += 1
    return 'no debería usarse'
  },
})
assert.equal(respaldoVeces, 0)
assert.equal(porTimeout.answer.includes('**'), false)
assert.match(porTimeout.answer, /vida/)

reiniciarRitmoSoporte()
let modelos = 0
const porRespaldo = await responderSoporteIa({
  question: 'ayuda con la pizarra',
  system: 'sys',
  ritmoKey: 'test-respaldo',
  faq: () => 'faq',
  preguntarIa: async () => ({ respuesta: null, motivo: 'sin_clave' }),
  preguntarRespaldo: async () => {
    modelos += 1
    return 'Respuesta **limpia** del respaldo'
  },
})
assert.equal(modelos, 1)
assert.equal(porRespaldo.answer, 'Respuesta limpia del respaldo')

reiniciarRitmoSoporte()
const larga = await responderSoporteIa({
  question: 'x'.repeat(601),
  system: 'sys',
  ritmoKey: 'test-larga',
  faq: () => 'faq',
  preguntarIa: async () => {
    throw new Error('no debía llamar a la IA')
  },
})
assert.match(larga.answer, /muy larga/i)

reiniciarRitmoSoporte()
let groqPorError = 0
const porError = await responderSoporteIa({
  question: 'falló la conexión del chat',
  system: 'sys',
  ritmoKey: 'test-error-red',
  faq: () => 'faq de red',
  preguntarIa: async () => ({ respuesta: null, motivo: 'error' }),
  preguntarRespaldo: async () => {
    groqPorError += 1
    return 'Respuesta del respaldo'
  },
})
assert.equal(groqPorError, 1)
assert.equal(porError.answer, 'Respuesta del respaldo')

const chatPrevio = process.env.IA_PRIVADA_CHAT_URL
const musicaPrevia = process.env.IA_PRIVADA_MUSICA_URL
try {
  delete process.env.IA_PRIVADA_CHAT_URL
  process.env.IA_PRIVADA_MUSICA_URL = 'https://musica.example/no-usar'
  let urlVisto = ''
  const porDefecto = await preguntarIaPrivada({
    system: 's',
    content: 'c',
    clave: 'clave-de-prueba',
    fetchImpl: async (url) => {
      urlVisto = String(url)
      return { ok: true, json: async () => ({ respuesta: 'desde estudio' }) }
    },
  })
  assert.equal(porDefecto.motivo, 'ok')
  assert.equal(urlVisto, `${IA_PRIVADA_CHAT_DEFAULT}/v1/chat`)
  assert.equal(urlVisto.includes('musica'), false)

  process.env.IA_PRIVADA_CHAT_URL = 'https://override.example/estudio/'
  const porOverride = await preguntarIaPrivada({
    system: 's',
    content: 'c',
    clave: 'clave-de-prueba',
    fetchImpl: async (url) => {
      urlVisto = String(url)
      return { ok: false, status: 503, json: async () => ({}) }
    },
  })
  assert.equal(porOverride.motivo, 'error')
  assert.equal(urlVisto, 'https://override.example/estudio/v1/chat')

  const porTimeoutReal = await preguntarIaPrivada({
    system: 's',
    content: 'c',
    clave: 'clave-de-prueba',
    baseUrl: 'https://ia.example',
    fetchImpl: async () => {
      throw Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' })
    },
  })
  assert.equal(porTimeoutReal.motivo, 'timeout')

  const porDns = await preguntarIaPrivada({
    system: 's',
    content: 'c',
    clave: 'clave-de-prueba',
    baseUrl: 'https://ia.example',
    fetchImpl: async () => {
      throw new TypeError('fetch failed')
    },
  })
  assert.equal(porDns.motivo, 'error')
} finally {
  if (chatPrevio === undefined) delete process.env.IA_PRIVADA_CHAT_URL
  else process.env.IA_PRIVADA_CHAT_URL = chatPrevio
  if (musicaPrevia === undefined) delete process.env.IA_PRIVADA_MUSICA_URL
  else process.env.IA_PRIVADA_MUSICA_URL = musicaPrevia
}

const timeoutOriginal = AbortSignal.timeout.bind(AbortSignal)
let esperaChat = 0
AbortSignal.timeout = (ms) => {
  esperaChat = ms
  return timeoutOriginal(60_000)
}
try {
  await preguntarIaPrivada({
    system: 's',
    content: 'c',
    clave: 'clave-de-prueba',
    baseUrl: 'https://ia.example',
    fetchImpl: async (_url, init) => {
      assert.ok(init.signal)
      return { ok: true, json: async () => ({ respuesta: 'ok' }) }
    },
  })
  assert.equal(esperaChat, IA_PRIVADA_TIMEOUT_MS)
} finally {
  AbortSignal.timeout = timeoutOriginal
}

const soporte = read(`${cn}/src/server/support.functions.ts`)
assert.match(soporte, /responderSoporteIa/)
assert.match(soporte, /MAPA_RUTAS_CONTACNEED/)
for (const file of [
  `${cn}/src/components/SupportBot.tsx`,
  `${cn}/src/components/SidebarNav.tsx`,
  `${cn}/src/routes/vida-diaria.tsx`,
]) {
  assert.equal(read(file).includes('IA_PRIVADA_CLAVE'), false)
}

// Medios clínicos y de chat: ruta privada, dueño o el otro participante.
const owner = '11111111-1111-4111-8111-111111111111'
const peer = '22222222-2222-4222-8222-222222222222'
const ajeno = '33333333-3333-4333-8333-333333333333'
const rutaChat = rutaMedioPrivado(owner, 'chat', 'nota.pdf', peer)
const refChat = refPrivada(rutaChat)
assert.equal(refPrivadaAutorizada(refChat, owner, 'chat', peer), true)
assert.equal(puedeFirmarMedio(rutaChat, peer), true)
assert.equal(puedeFirmarMedio(rutaChat, ajeno), false)
assert.equal(refPrivadaAutorizada('https://res.cloudinary.com/demo/audio.webm', owner, 'expediente'), false)
const rutaExp = rutaMedioPrivado(owner, 'expediente', 'consulta.webm')
assert.equal(refPrivadaAutorizada(refPrivada(rutaExp), owner, 'expediente'), true)
assert.equal(refPrivadaAutorizada(refPrivada(rutaExp), peer, 'expediente'), false)
const expedienteUi = read(`${cn}/src/components/expediente/ExpedienteClinicoApp.tsx`)
assert.match(expedienteUi, /uploadArchivoPrivado\(file, 'expediente'\)/)
assert.match(expedienteUi, /AvisoNoUrgencia/)
assert.match(read(`${cn}/src/server/expediente.functions.ts`), /almacenamiento privado/)
assert.match(read(`${cn}/src/components/RealtimeChat.tsx`), /uploadArchivoPrivado\(file, 'chat', peerId\)/)
assert.equal(read(`${cn}/src/server/upload.functions.ts`).includes('contacneed_uploads'), false)
assert.match(read(`${cn}/src/server/social.functions.ts`), /almacenamiento privado de esta conversación/)

// Ruta nativa, menú y aviso.
const vida = read(`${cn}/src/routes/vida-diaria.tsx`)
assert.match(vida, /createFileRoute\('\/vida-diaria'\)/)
assert.match(vida, /Hoy/)
assert.match(vida, /https:\/\/copiloto-vida\.apps\.grok\.bot|COPILOTO_VIDA_URL/)
assert.match(vida, /AvisoNoUrgencia/)
assert.match(vida, /tu-contador-privado/)
assert.match(read(`${cn}/src/routes/copiloto.tsx`), /redirect\(\{ to: '\/vida-diaria' \}\)/)
assert.match(read(`${cn}/src/components/SidebarNav.tsx`), /to="\/vida-diaria"/)
assert.match(read(`${cn}/src/components/MobileTabBar.tsx`), /Vida/)
assert.match(read(`${cn}/src/components/MobileTabBar.tsx`), /Expediente/)
assert.match(read(`${cn}/src/routeTree.gen.ts`), /VidaDiariaRoute/)
assert.match(read(`${cn}/src/routeTree.gen.ts`), /CopilotoRoute/)
assert.match(read(`${cn}/src/components/NewUserGuide.tsx`), /max-h-\[85dvh\]/)
assert.match(read(`${cn}/src/components/NewUserGuide.tsx`), /Escape/)
assert.match(read(`${cn}/src/components/NewUserGuide.tsx`), /limpiarMarkdownVisible/)
assert.equal(read(`${cn}/src/components/SidebarNav.tsx`).includes('from-amber-600/25 to-purple-600/25'), false)

const privacidad = read(`${cn}/src/routes/privacidad.tsx`)
assert.match(privacidad, /CURP/)
assert.match(privacidad, /expediente clínico/i)
assert.match(privacidad, /audios/i)
assert.match(privacidad, /Contador Privado/)
assert.match(privacidad, /Vida Diaria/)
assert.match(privacidad, /jfcovaoso@gmail.com/)
assert.equal(privacidad.includes('noreply@contacneed.com'), false)
assert.match(read(`${cn}/src/components/NotFoundEs.tsx`), /Página no encontrada/)
assert.match(read(`${cn}/src/components/NotFoundEs.tsx`), /Volver a la pizarra/)
assert.match(read(`${cn}/src/routes/__root.tsx`), /notFoundComponent: NotFoundEs/)
assert.ok(fs.existsSync(`${cn}/public/favicon.ico`))
assert.match(read(`${cn}/src/routes/__root.tsx`), /favicon\.ico/)

console.log('test_auditoria_copiloto_vida: ok')
