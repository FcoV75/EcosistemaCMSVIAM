import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const envSnap = { ...process.env };
delete process.env.IA_PRIVADA_CLAVE;
delete process.env.IA_PRIVADA_URL;
delete process.env.IA_PRIVADA_VOZ_URL;
delete process.env.IA_PRIVADA_MUSICA_URL;
delete process.env.IA_PRIVADA_DIRECTOR_URL;
delete process.env.ECOSISTEMA_SESSION_SECRET;
delete process.env.RAILWAY_INTERNAL_SECRET;

const {
  CAPACIDADES_IA,
  PESTANAS_NATIVAS,
  conCapacidad,
  pestanasVisibles,
  navegar,
  cuerpoCliente,
  describirEtapas,
  htmlBarra,
  htmlPanel,
  sondearTrabajo,
  topeSondeoMs,
  textoEstadoSondeo,
  normalizarConsultaIa,
  textoNotaEstudio,
  mensajeErrorEstudio,
  TOPE_SONDEO_DIRECTOR_MS,
} = await import('../estudio_viam_registro.mjs');

const {
  URLS_MODAL_DEFECTO,
  diagnosticoIa,
  iniciarTrabajoIa,
  consultarTrabajoIa,
  mensajeIaClaro,
} = await import('../netlify/functions/lib/estudio-ia-puerta.mjs');
const { RUTAS_IA } = await import('../netlify/functions/lib/estudio-ia-puerta.mjs');
const { default: vozHandler } = await import('../netlify/functions/estudio-ia-voz.mjs');
const { default: musicaHandler } = await import('../netlify/functions/estudio-ia-musica.mjs');
const { default: directorHandler } = await import('../netlify/functions/estudio-ia-director.mjs');
const { default: estadoHandler } = await import('../netlify/functions/estudio-ia-estado.mjs');

const originalFetch = globalThis.fetch;
const CLAVE = 'CLAVE!SECRETA!NO!LOG';

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function pedido(ruta, body) {
  return new Request(`http://localhost/.netlify/functions/${ruta}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

try {
  const ids = pestanasVisibles().map((p) => p.id);
  assert.deepEqual(ids, [
    'imagen',
    'letra',
    'voz',
    'movimiento',
    'clip',
    'midi',
    'ia-letra',
    'ia-musica',
    'ia-partituras',
    'ia-imagen',
    'ia-avatar',
    'ia-director',
    'alldiamante',
  ]);
  for (const nativa of PESTANAS_NATIVAS) {
    assert.equal(ids.includes(nativa.id), true);
  }
  for (const oculta of ['chat', 'busqueda', 'transcribir', 'mezcla']) {
    assert.equal(CAPACIDADES_IA[oculta].pestana, false);
    assert.equal(ids.includes(CAPACIDADES_IA[oculta].tabId || CAPACIDADES_IA[oculta].id), false);
  }
  assert.equal(CAPACIDADES_IA.imagen_flux.pestana, true);
  assert.equal(CAPACIDADES_IA.partituras.pestana, true);

  const conChat = conCapacidad({
    id: 'chat',
    tabId: 'ia-chat',
    pestana: true,
    etiqueta: '💬 Chat',
    clase: 'estudio',
    ruta: 'chat',
    funcion: 'estudio-ia-estudio',
    campos: [{ name: 'mensaje', tipo: 'text', label: 'Mensaje' }],
  });
  assert.equal(pestanasVisibles(conChat).some((p) => p.id === 'ia-chat'), true);
  assert.equal(pestanasVisibles().some((p) => p.id === 'ia-chat'), false);
  assert.equal(htmlPanel(conChat.chat).includes('data-campo="mensaje"'), true);

  let estado = { pestanas: pestanasVisibles(), activa: 'imagen', error: '' };
  for (const id of ['letra', 'voz', 'movimiento', 'clip', 'midi', 'ia-letra', 'ia-musica', 'ia-partituras', 'ia-imagen', 'ia-avatar', 'ia-director', 'alldiamante']) {
    estado = navegar(estado, id);
    assert.equal(estado.activa, id);
    assert.equal(estado.error, '');
    const html = htmlBarra(estado.pestanas, estado.activa);
    assert.equal((html.match(/class="tab-estudio activo"/g) || []).length, 1);
    assert.match(html, new RegExp(`data-tab="${id}" role="tab" aria-selected="true"`));
  }
  assert.match(navegar(estado, 'ia-chat').error, /desconocida/);

  const sucio = htmlBarra([{ id: 'x', etiqueta: '<script>alert(1)</script>' }], 'x');
  assert.equal(sucio.includes('<script>'), false);
  assert.match(sucio, /&lt;script&gt;/);

  const panelLetra = htmlPanel(CAPACIDADES_IA.letra);
  assert.match(panelLetra, /id="panel-estudio-ia-letra"/);
  assert.match(panelLetra, /data-campo="tema"/);
  assert.match(panelLetra, /data-accion="pasar-musica"/);
  const panelMusica = htmlPanel(CAPACIDADES_IA.musica);
  assert.match(panelMusica, /data-campo="instrumental"/);
  assert.match(panelMusica, /data-campo="voz_base64"/);
  assert.match(panelMusica, /data-accion="riel-fondo"/);
  const panelDirector = htmlPanel(CAPACIDADES_IA.director);
  assert.match(panelDirector, /min="30"/);
  assert.match(panelDirector, /max="60"/);
  assert.match(panelDirector, /data-accion="reanudar"/);
  assert.equal(htmlPanel(CAPACIDADES_IA.chat), '');
  assert.match(htmlPanel(CAPACIDADES_IA.imagen_flux), /FLUX\.2-klein-4B/);
  assert.match(htmlPanel(CAPACIDADES_IA.imagen_flux), /data-campo="prompt"/);
  assert.equal(`${panelLetra}${panelMusica}${panelDirector}`.includes(CLAVE), false);

  const pagina = readFileSync(new URL('../video_diamante.html', import.meta.url), 'utf8');
  for (const id of ['imagen', 'letra', 'voz', 'movimiento', 'clip', 'midi', 'alldiamante']) {
    assert.match(pagina, new RegExp(`id="panel-estudio-${id}"`));
  }
  assert.match(pagina, /id="estudio-paneles-ia"/);
  assert.match(pagina, /estudio_viam_registro\.mjs/);
  assert.equal(pagina.includes('IA_PRIVADA_CLAVE'), false);
  const registro = readFileSync(new URL('../estudio_viam_registro.mjs', import.meta.url), 'utf8');
  assert.equal(registro.includes('modal.run'), false);
  assert.equal(registro.includes('Bearer '), false);

  const letra = cuerpoCliente('letra', { tema: 'un anillo', estilo: 'balada', tono: 'cercano', duracion_s: 30 });
  assert.equal(letra.ruta, 'letra');
  assert.equal(letra.tema, 'un anillo');
  assert.match(cuerpoCliente('letra', {}).error, /tema/);
  assert.match(cuerpoCliente('director', {
    tema: 'pieza',
    tipo: 'anuncio',
    formato: '9:16',
    duracion_s: 12,
  }).error, /30 a 60/);
  const director = cuerpoCliente('director', {
    tema: 'un anillo',
    tipo: 'anuncio',
    formato: '9:16',
    duracion_s: 45,
    personaje: 'Ana',
  });
  assert.equal(director.duracion_s, 45);
  assert.equal(director.personajes[0].nombre, 'Ana');
  const instrumental = cuerpoCliente('musica', {
    tema: 'sol',
    letra: 'la la',
    instrumental: true,
    duracion_s: 30,
  });
  assert.equal(instrumental.instrumental, true);
  assert.equal(instrumental.letra, undefined);
  assert.equal(cuerpoCliente('musica', { letra: 'solo la letra', duracion_s: 30 }).tema, 'solo la letra');
  const avatar = cuerpoCliente('avatar', {
    medio_base64: 'QQ',
    medio_base64_tipo: 'video/mp4',
    texto: 'hola',
  });
  assert.equal(avatar.ruta, 'avatar');
  assert.equal(avatar.video_base64, 'QQ');
  assert.equal(avatar.imagen_base64, undefined);
  assert.equal(avatar.voz, 'mujer-calida');
  assert.equal(avatar.emocion, 'neutral');
  assert.equal(avatar.velocidad, 1);
  assert.equal(avatar.expresividad, 0.85);
  assert.equal(avatar.movimiento_cabeza, 0.7);
  const avatarConAudio = cuerpoCliente('avatar', {
    medio_base64: 'QQ',
    medio_base64_tipo: 'image/jpeg',
    audio_base64: 'QQ',
    voz: 'nina',
    expresividad: 0.5,
    movimiento_cabeza: 0.3,
  });
  assert.equal(avatarConAudio.audio_base64, 'QQ');
  assert.equal(avatarConAudio.voz, undefined);
  assert.equal(avatarConAudio.expresividad, 0.5);
  assert.equal(avatarConAudio.movimiento_cabeza, 0.3);
  assert.match(cuerpoCliente('avatar', { medio_base64: 'QQ' }).error, /texto o sube el audio/);
  assert.match(htmlPanel(CAPACIDADES_IA.avatar), /Expresividad facial/);
  assert.match(htmlPanel(CAPACIDADES_IA.avatar), /data-campo="movimiento_cabeza"/);
  assert.equal(JSON.stringify(instrumental).includes('Authorization'), false);
  assert.match(cuerpoCliente('chat', {}).error, /no está conectada|no está en el Estudio/);

  const etapas = describirEtapas({
    hechas: 1,
    total: 3,
    etapas: [
      { id: 'guion', estado: 'listo' },
      { id: 'voz', estado: 'en_proceso' },
      { id: 'montaje', estado: 'pendiente' },
    ],
  });
  assert.equal(etapas[0].texto, '1 de 3 etapas que reporta el director');
  assert.equal(etapas[1].texto, 'guion: lista');
  assert.equal(etapas[2].texto, 'voz: en curso');
  assert.equal(etapas.some((e) => /100%|simula|8 s/.test(e.texto)), false);
  const rara = describirEtapas({ etapas: [{ id: 'color', estado: 'afinando' }] });
  assert.equal(rara[0].texto, 'color: afinando');
  const despertando = describirEtapas({ etapa: 'guion', despertando: true });
  assert.match(despertando.map((e) => e.texto).join(' '), /Etapa actual: guion/);
  assert.match(despertando.map((e) => e.texto).join(' '), /despertando/);
  const conDetalle = describirEtapas({
    hechas: 5,
    total: 12,
    etapa: 'clips',
    detalle: 'clip 2 de 4 en Wan2.2',
    etapas: [
      { id: 'guion', estado: 'listo' },
      { id: 'clips', estado: 'en_proceso', detalle: 'H100', hechas: 1, total: 4 },
    ],
  });
  assert.equal(conDetalle[0].texto, '5 de 12 etapas que reporta el director');
  assert.match(conDetalle.map((e) => e.texto).join(' '), /clips: en curso \(1\/4\) · H100/);
  assert.match(conDetalle.map((e) => e.texto).join(' '), /clip 2 de 4 en Wan2.2/);
  assert.equal(topeSondeoMs({ ruta: 'director' }), TOPE_SONDEO_DIRECTOR_MS);
  assert.equal(topeSondeoMs({ ruta: 'director', tope_ms: 25 * 60 * 1000 }), TOPE_SONDEO_DIRECTOR_MS);
  assert.equal(topeSondeoMs({ ruta: 'director', tope_ms: 5000 }), 5000);
  assert.match(textoEstadoSondeo({ etapa: 'clips', detalle: 'clip 2 de 4' }, 312, { id: 'director' }), /clips/);
  assert.match(textoEstadoSondeo({ etapa: 'clips' }, 312, { id: 'director' }), /312 s/);
  const transitorio = normalizarConsultaIa({ status: 504, ok: false }, {});
  assert.equal(transitorio.transitorio, true);
  assert.equal(transitorio.estado, 'en_proceso');
  assert.throws(() => normalizarConsultaIa({ status: 404, ok: false }, {}), /No está la función/);

  let reloj = 1000;
  const vistos = [];
  const listo = await sondearTrabajo({
    clase: 'musica',
    ruta: 'letra',
    trabajo_id: 'letra123',
    iniciado_en: 1000,
    tope_ms: 20000,
    sello: 'sello',
  }, {
    ahora: () => reloj,
    esperar: async (ms) => { reloj += ms; },
    intervaloMs: 4000,
    pedir: async (body) => {
      vistos.push(body);
      if (vistos.length < 2) return { estado: 'en_proceso', etapa: 'verso' };
      return { estado: 'listo', letra: 'verso\ncoro' };
    },
  });
  assert.equal(listo.letra, 'verso\ncoro');
  assert.equal(vistos[0].trabajo_id, 'letra123');
  assert.equal(vistos[0].ruta, 'letra');
  assert.equal(vistos[0].sello, 'sello');
  reloj = 0;
  await assert.rejects(() => sondearTrabajo({
    clase: 'director',
    ruta: 'director',
    trabajo_id: 'dir1',
    iniciado_en: 0,
    tope_ms: 5000,
    sello: 's',
  }, {
    ahora: () => reloj,
    esperar: async (ms) => { reloj += ms; },
    intervaloMs: 4000,
    pedir: async () => ({ estado: 'en_proceso' }),
  }), /tardó demasiado/);

  reloj = 0;
  let consultasLargas = 0;
  const sigueTrasCincoMin = await sondearTrabajo({
    clase: 'director',
    ruta: 'director',
    trabajo_id: 'dirlargo',
    iniciado_en: 0,
    sello: 's',
  }, {
    ahora: () => reloj,
    esperar: async (ms) => { reloj += ms; },
    intervaloMs: 60_000,
    pedir: async () => {
      consultasLargas += 1;
      if (reloj < 6 * 60 * 1000) {
        return {
          estado: 'en_proceso',
          etapa: 'clips',
          hechas: 5,
          total: 12,
          etapas: [{ id: 'clips', estado: 'en_proceso' }],
        };
      }
      return { estado: 'listo', video_url: 'https://example.test/pieza.mp4' };
    },
  });
  assert.equal(sigueTrasCincoMin.estado, 'listo');
  assert.ok(consultasLargas > 5);
  assert.ok(reloj >= 6 * 60 * 1000);

  reloj = 0;
  let cortes = 0;
  const trasCorte = await sondearTrabajo({
    clase: 'director',
    ruta: 'director',
    trabajo_id: 'dir502',
    iniciado_en: 0,
    tope_ms: 20000,
    sello: 's',
  }, {
    ahora: () => reloj,
    esperar: async (ms) => { reloj += ms; },
    intervaloMs: 4000,
    pedir: async () => {
      cortes += 1;
      if (cortes === 1) {
        const err = new Error('La función del Estudio no respondió con un resultado. Vuelve a intentar en un momento.');
        err.status = 502;
        throw err;
      }
      return { estado: 'listo', video_url: 'https://example.test/pieza.mp4' };
    },
  });
  assert.equal(trasCorte.estado, 'listo');
  assert.equal(cortes, 2);

  reloj = 50 * 60 * 1000;
  const recuperado = await sondearTrabajo({
    clase: 'director',
    ruta: 'director',
    trabajo_id: 'dirviejo',
    iniciado_en: 0,
    tope_ms: TOPE_SONDEO_DIRECTOR_MS,
    sello: 's',
  }, {
    ahora: () => reloj,
    esperar: async (ms) => { reloj += ms; },
    intervaloMs: 4000,
    pedir: async () => ({ estado: 'listo', video_url: 'https://example.test/tarde.mp4' }),
  });
  assert.equal(recuperado.video_url, 'https://example.test/tarde.mp4');

  for (const id of ['letra', 'musica', 'partituras', 'avatar', 'director']) {
    const cap = CAPACIDADES_IA[id];
    assert.equal(RUTAS_IA[cap.ruta].clase, cap.clase);
    assert.equal(RUTAS_IA[cap.ruta].ruta, cap.ruta);
    assert.equal(typeof cap.funcion, 'string');
  }
  assert.equal(CAPACIDADES_IA.avatar.funcion, 'estudio-ia-voz');
  assert.equal(CAPACIDADES_IA.letra.funcion, 'estudio-ia-musica');
  assert.equal(CAPACIDADES_IA.musica.funcion, 'estudio-ia-musica');
  assert.equal(CAPACIDADES_IA.mezcla.funcion, 'estudio-ia-musica');
  assert.equal(RUTAS_IA.mezcla.clase, 'musica');
  assert.equal(CAPACIDADES_IA.director.funcion, 'estudio-ia-director');

  assert.match(mensajeIaClaro(0, {}, 'musica'), /no puede usar la IA|inténtalo más tarde/i);
  process.env.IA_PRIVADA_CLAVE = CLAVE;
  assert.match(mensajeIaClaro(503, {}, 'musica'), /despertando/);
  assert.match(mensajeIaClaro(404, {}, 'director'), /no está disponible/);
  assert.equal(mensajeIaClaro(503, { motivo: CLAVE }, 'voz').includes(CLAVE), false);
  const ruidoPytorch = 'UserWarning: TypedStorage is deprecated. UntypedStorage will be the only storage class. 0%|          | 0/12 [00:00<?, ?it/s]';
  const ruidoFormato = 'unknown format: 65534';
  assert.match(mensajeIaClaro(200, { motivo: ruidoPytorch }, 'voz', 'avatar'), /foto frontal clara/);
  assert.equal(mensajeIaClaro(200, { motivo: ruidoPytorch }, 'voz', 'avatar').includes('UntypedStorage'), false);
  assert.match(mensajeIaClaro(200, { motivo: ruidoFormato }, 'musica', 'partituras'), /WAV estándar o un MP3/);
  assert.equal(mensajeIaClaro(200, { motivo: ruidoFormato }, 'musica', 'partituras').includes('65534'), false);
  assert.match(mensajeErrorEstudio(ruidoPytorch, CAPACIDADES_IA.avatar), /foto frontal clara/);
  assert.match(mensajeErrorEstudio(ruidoFormato, CAPACIDADES_IA.partituras), /WAV estándar o un MP3/);
  assert.equal(mensajeErrorEstudio('modelo apagado', CAPACIDADES_IA.avatar), 'modelo apagado');

  const sinClave = diagnosticoIa({ IA_PRIVADA_CLAVE: '' });
  assert.equal(sinClave.clave, false);
  assert.match(sinClave.mensaje, /no puede usar la IA|inténtalo más tarde/i);
  assert.equal(sinClave.mensaje.includes('IA_PRIVADA_'), false);
  assert.equal(/Netlify/i.test(sinClave.mensaje), false);
  process.env.IA_PRIVADA_MUSICA_URL = `https://musica.example/privada?token=${CLAVE}`;
  const diag = diagnosticoIa();
  const diagJson = JSON.stringify(diag);
  assert.equal(diagJson.includes(CLAVE), false);
  assert.equal(diagJson.includes('musica.example'), false);
  assert.equal(diag.clases.musica.origen, 'invalida');
  assert.match(diag.clases.musica.mensaje, /no está disponible/);
  assert.equal(diag.clases.musica.mensaje.includes('IA_PRIVADA_'), false);
  assert.equal(/Netlify/i.test(diag.clases.musica.mensaje), false);
  delete process.env.IA_PRIVADA_MUSICA_URL;
  const porDefecto = diagnosticoIa({ IA_PRIVADA_CLAVE: CLAVE });
  assert.equal(porDefecto.clases.voz.origen, 'defecto');
  assert.equal(porDefecto.clases.voz.lista, true);
  assert.equal(porDefecto.clases.voz.mensaje, '');
  assert.equal(porDefecto.clases.musica.mensaje, '');
  assert.equal(porDefecto.clases.director.mensaje, '');
  assert.equal(textoNotaEstudio(porDefecto, 'voz'), '');
  assert.equal(textoNotaEstudio({
    clave: true,
    clases: { voz: { lista: true, origen: 'defecto', mensaje: 'Aún no está IA_PRIVADA_VOZ_URL en Netlify. Se usa el servicio publicado de voz.' } },
  }, 'voz'), '');
  const conEstudio = diagnosticoIa({
    IA_PRIVADA_CLAVE: CLAVE,
    IA_PRIVADA_URL: 'https://estudio.example/base',
  });
  assert.equal(conEstudio.clases.director.origen, 'defecto');
  assert.equal(conEstudio.clases.musica.origen, 'defecto');
  assert.equal(conEstudio.clases.voz.origen, 'defecto');
  assert.equal(conEstudio.clases.director.mensaje, '');
  assert.equal(JSON.stringify(conEstudio).includes('IA_PRIVADA_'), false);
  assert.equal(/Netlify/i.test(JSON.stringify(conEstudio)), false);
  assert.equal(JSON.stringify(conEstudio).includes('estudio.example'), false);

  let visto = null;
  globalThis.fetch = async (url, opts = {}) => {
    visto = {
      url: String(url),
      auth: opts.headers?.Authorization || '',
      body: opts.body ? JSON.parse(opts.body) : null,
    };
    return json({ ok: true, trabajo_id: 'trab1234', estado: 'en_proceso' });
  };

  delete process.env.IA_PRIVADA_URL;
  delete process.env.IA_PRIVADA_VOZ_URL;
  delete process.env.IA_PRIVADA_MUSICA_URL;
  delete process.env.IA_PRIVADA_DIRECTOR_URL;
  const directorNet = await iniciarTrabajoIa('director', {
    tema: 'un anillo',
    tipo: 'anuncio',
    duracion_s: 30,
    formato: '9:16',
  });
  assert.equal(visto.url, `${URLS_MODAL_DEFECTO.director}/v1/director`);
  assert.equal(visto.auth, `Bearer ${CLAVE}`);
  assert.equal(visto.url.includes(CLAVE), false);
  assert.equal(JSON.stringify(directorNet).includes(CLAVE), false);

  process.env.IA_PRIVADA_URL = 'https://estudio.example/base';
  await iniciarTrabajoIa('musica', { tema: 'sol', duracion_s: 30 });
  assert.equal(visto.url, `${URLS_MODAL_DEFECTO.musica}/v1/musica`);
  assert.equal(visto.url.includes('estudio.example'), false);
  process.env.IA_PRIVADA_MUSICA_URL = 'https://musica.example/propia';
  await iniciarTrabajoIa('letra', { tema: 'sol', duracion_s: 30 });
  assert.equal(visto.url, 'https://musica.example/propia/v1/letra');
  await iniciarTrabajoIa('mezcla', { voz_base64: 'Q'.repeat(40), musica_base64: 'U'.repeat(40), volumen_musica: 0.25 });
  assert.equal(visto.url, 'https://musica.example/propia/v1/mezcla');
  process.env.IA_PRIVADA_VOZ_URL = 'https://voz.example/propia';
  await iniciarTrabajoIa('avatar', { texto: 'hola', imagen_base64: 'Q'.repeat(40) });
  assert.equal(visto.url, 'https://voz.example/propia/v1/avatar');

  globalThis.fetch = async () => json({ estado: 'en_proceso' }, 503);
  const frio = await consultarTrabajoIa({
    clase: 'director',
    ruta: 'director',
    trabajoId: directorNet.trabajo_id,
    iniciadoEn: directorNet.iniciado_en,
    sello: directorNet.sello,
  });
  assert.equal(frio.estado, 'en_proceso');
  assert.equal(frio.despertando, true);
  assert.match(frio.aviso, /despertando/);
  assert.equal(JSON.stringify(frio).includes(CLAVE), false);

  globalThis.fetch = async () => {
    throw new Error('no debía salir a Modal');
  };
  const cruzadoMusica = await musicaHandler(pedido('estudio-ia-musica', { ruta: 'avatar', texto: 'hola' }));
  assert.equal(cruzadoMusica.status, 400);
  const cruzadoVoz = await vozHandler(pedido('estudio-ia-voz', { ruta: 'director', tema: 'x' }));
  assert.equal(cruzadoVoz.status, 400);
  const cruzadoDirector = await directorHandler(pedido('estudio-ia-director', { ruta: 'musica', tema: 'x' }));
  assert.equal(cruzadoDirector.status, 400);

  globalThis.fetch = async (url, opts = {}) => {
    visto = { url: String(url), auth: opts.headers?.Authorization || '' };
    return json({ ok: true, trabajo_id: 'voz9988', estado: 'en_proceso' });
  };
  const respuestaVoz = await vozHandler(pedido('estudio-ia-voz', {
    ruta: 'avatar',
    texto: 'hola',
    imagen_base64: 'Q'.repeat(40),
  }));
  const payloadVoz = await respuestaVoz.json();
  assert.equal(payloadVoz.pendiente, true);
  assert.equal(visto.url, 'https://voz.example/propia/v1/avatar');
  assert.equal(JSON.stringify(payloadVoz).includes(CLAVE), false);

  const diagHttp = await estadoHandler(new Request('http://localhost/.netlify/functions/estudio-ia-estado?diagnostico=1'));
  const diagPayload = await diagHttp.json();
  assert.equal(diagHttp.status, 200);
  assert.equal(diagPayload.clave, true);
  assert.equal(JSON.stringify(diagPayload).includes(CLAVE), false);
  assert.equal(JSON.stringify(diagPayload).includes('musica.example'), false);
  assert.equal(JSON.stringify(diagPayload).includes('voz.example'), false);

  console.log('test_estudio_viam_registro: ok');
} finally {
  globalThis.fetch = originalFetch;
  for (const key of Object.keys(process.env)) {
    if (!(key in envSnap)) delete process.env[key];
  }
  Object.assign(process.env, envSnap);
}
