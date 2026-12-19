import { getStore } from '@netlify/blobs';
import {
  esCodigoPropietarioVideoDiamante,
  esMembresiaPermanente,
  estadoMembresia,
  miembroTieneProducto,
} from './lib/member-helpers.mjs';
import { obtenerMiembro } from './lib/comprobante-helpers.mjs';
import { getUserFromBearer } from './lib/supabase-admin.mjs';

const SYSTEM_PROMPT = `Eres el Asistente IA VIAM de Video Diamante, experto en producción de videoclips y contenido multimedia del Ecosistema CMS VIAM.

Ayudas a miembros Premium a crear videos con:
- Audio MP3 (desde 5 segundos hasta 1 hora en plan Premium; gratuito de 5 a 8 segundos, misma calidad de render)
- Portada y cierre con leyendas personalizables
- Pizarra multimedia (imágenes y videos MP4 alternados): gratis 10 imágenes; Premium 30 imágenes
- Subtítulos karaoke sincronizados con transcripción IA (Groq Whisper)
- Tipografía configurable (S a XXL)
- Estudio VIAM Creativo (Director Semántico + imágenes HD, discurso/texto hablado —no letra de canción—, creador MIDI, voz IA, movimiento cinematográfico Ken Burns y clip corto 8–12 s)
- Render en la nube vía Railway

Instrucciones:
- Responde en español, claro, amable y profesional.
- Da pasos concretos y numerados cuando expliques un flujo.
- El Director Semántico lee la orden como un cuadro completo (sujetos, acciones, objetos, secuencia e inferencias lógicas). Ejemplo: un camaleón sobre superficies distintas implica cambio de color aunque no se diga.
- Si preguntan por límites Premium: 10 renders/día; Estudio 20 imágenes+discurso/día; voz IA hasta 4 min por toma y 20/día; movimiento Ken Burns 30 imágenes/día; clips IA 5–12 s y 5/día; videos 5 s–1 h; 30 imágenes en pizarra; pueden quitar marca de agua. Gratuito: 3 imgs, 1 video, 5–8 s de alta calidad, 5 imágenes+discurso/día, voz 8 s y 3/día, movimiento 5/día, 1 clip de 5–8 s/día.
- Recomienda MP3 para audio, MIDI o voz IA del Estudio para musicalizar/narrar si no tienen pista, re-transcribir antes de render para karaoke sincronizado, y escala XXL para móvil/TV.
- El botón de discurso genera un speech de producto o tema según la duración pedida, no una canción. Luego se puede pasar a Voz IA.
- La voz IA no narra una hora: el video largo se arma con audio propio, MIDI o la toma de voz (máx. 4 min Premium).
- El clip IA es corto, tipo anuncio, y es distinto de Imagen IA (foto fija). Orden de video: IA privada, Gemini (gemini-omni-1.1-flash), placa, Vidu y Fal al final. Si el pedido es solo texto, primero se crea la imagen y se le manda a la IA privada (Wan no filma sin foto). Esa IA entrega unos 5 s (121 cuadros a 24 fps); no se alarga para fingir 8 o 12 s. Si no está configurada o no responde, Gemini se encola y el navegador espera hasta 4.5 min (la función de Netlify no aguanta el rodaje). Luego placa, Vidu y Fal. El aviso debe decir qué pasó con cada proveedor. Si ninguno entrega video, placa honesta sin inventar actuación. No debe mezclarse con la pestaña de Imagen.
- La IA de prompts debe obedecer la escena del usuario sin inventar ríos, flores o montañas que no pidió.
- No inventes funciones que no existen (lip sync 3D, voz de 1 hora, clips IA de 3 minutos).
- Sé breve salvo que pidan detalle.`;

const GROQ_MODELS = ['openai/gpt-oss-120b', 'qwen/qwen3.6-27b', 'openai/gpt-oss-20b'];

function groqKey() {
  try {
    if (typeof Netlify !== 'undefined' && Netlify.env?.get) {
      return Netlify.env.get('GROQ_API_KEY') || '';
    }
  } catch {
    /* ignore */
  }
  return process.env.GROQ_API_KEY || '';
}

async function consultarGroq(apiKey, message) {
  for (const model of GROQ_MODELS) {
    const groqResponse = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: message.trim() },
        ],
        temperature: 0.4,
      }),
    });

    let aiData = null;
    try {
      aiData = await groqResponse.json();
    } catch {
      continue;
    }

    if (!groqResponse.ok) {
      console.error('Groq Video Diamante:', model, aiData);
      continue;
    }

    const reply = aiData?.choices?.[0]?.message?.content?.trim();
    if (reply) return reply;
  }

  return null;
}

export default async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  try {
    const { code, message } = await req.json();
    if (!message?.trim()) {
      return Response.json({ error: 'Faltan datos (mensaje).' }, { status: 400 });
    }

    const user = await getUserFromBearer(req);
    const normalized = code ? String(code).trim().toUpperCase() : null;

    if ((!normalized || normalized.length < 5) && !user) {
      return Response.json(
        { error: 'Ingresa tu código CMS-XXXXXX o inicia sesión en Mi Ecosistema.' },
        { status: 400 },
      );
    }

    let memberData = null;
    let clave = normalized;

    if (normalized && esCodigoPropietarioVideoDiamante(normalized)) {
      memberData = { producto: 'video_diamante_premium', plan: 'propietario', usage: {} };
    } else {
      const resuelto = await obtenerMiembro(normalized, user?.id);
      memberData = resuelto.memberData;
      clave = resuelto.normalized || normalized || (user?.id ? `USER-${user.id}` : null);

      if (!memberData && normalized) {
        const membersStore = getStore('nexus-members');
        memberData = await membersStore.get(normalized, { type: 'json' });
      }
    }

    if (!memberData) {
      return Response.json({ error: 'Membresía no encontrada.' }, { status: 404 });
    }

    if (
      memberData.producto &&
      memberData.producto !== 'video_diamante_premium' &&
      !miembroTieneProducto(memberData, 'video_diamante_premium')
    ) {
      return Response.json({ error: 'Este código no es de Video Diamante Premium.' }, { status: 403 });
    }

    const estado = estadoMembresia(clave, { ...memberData, producto: 'video_diamante_premium' });
    if (estado.status === 'expired') {
      return Response.json({ error: 'Tu membresía Premium expiró. Renueva tu plan.' }, { status: 403 });
    }

    const esPermanente = esMembresiaPermanente(clave, memberData);
    const membersStore = getStore('nexus-members');
    const today = new Date().toISOString().split('T')[0];
    const usageKey = clave || normalized;

    let datosUso = { ...memberData };
    if (usageKey) {
      const blobExistente = await membersStore.get(usageKey, { type: 'json' });
      if (blobExistente?.usage) {
        datosUso = { ...datosUso, usage: { ...blobExistente.usage } };
      }
    }
    if (!datosUso.usage) datosUso.usage = {};

    const chatKey = `vd_chat_${today}`;
    const usageToday = datosUso.usage[chatKey] || 0;
    if (!esPermanente && usageToday >= 15) {
      return Response.json({
        error: 'Límite diario del asistente alcanzado (15 consultas). Vuelve mañana o revisa la guía instructiva.',
      }, { status: 429 });
    }

    const apiKey = groqKey();
    if (!apiKey) {
      return Response.json({ error: 'Asistente IA no configurado (GROQ_API_KEY).' }, { status: 503 });
    }

    const reply = await consultarGroq(apiKey, message);
    if (!reply) {
      return Response.json({ error: 'Error al contactar al asistente IA.' }, { status: 502 });
    }

    if (!esPermanente && usageKey) {
      datosUso.usage[chatKey] = usageToday + 1;
      await membersStore.setJSON(usageKey, {
        ...datosUso,
        producto: memberData.producto || 'video_diamante_premium',
        startDate: memberData.startDate || Date.now(),
        durationDays: memberData.durationDays || 30,
      });
    }

    return Response.json({
      reply,
      consultasRestantes: esPermanente ? null : Math.max(0, 15 - (usageToday + 1)),
    });
  } catch (err) {
    console.error('video-diamante-guia:', err);
    return Response.json({ error: 'Error interno del asistente.' }, { status: 500 });
  }
};
