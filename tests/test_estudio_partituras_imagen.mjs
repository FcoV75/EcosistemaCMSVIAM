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
  GENEROS_CANCION,
  cuerpoCliente,
  htmlPanel,
  htmlEntrega,
  enlacePartituras,
  aplicarEnlacePartituras,
} = await import('../estudio_viam_registro.mjs');
const {
  cuerpoPuerta,
  iniciarTrabajoIa,
  consultarTrabajoIa,
} = await import('../netlify/functions/lib/estudio-ia-puerta.mjs');
const { default: musicaHandler } = await import('../netlify/functions/estudio-ia-musica.mjs');
const { default: vozHandler } = await import('../netlify/functions/estudio-ia-voz.mjs');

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
  assert.equal(GENEROS_CANCION.length, 13);
  const panelLetra = htmlPanel(CAPACIDADES_IA.letra);
  for (const [genero] of GENEROS_CANCION) {
    assert.equal(panelLetra.includes(genero), true, genero);
  }
  assert.match(panelLetra, /data-campo="genero"/);
  assert.match(panelLetra, /data-campo="duracion_s"/);
  assert.match(panelLetra, /data-campo="tono"/);
  assert.match(panelLetra, /data-accion="pasar-musica"/);

  const panelMusica = htmlPanel(CAPACIDADES_IA.musica);
  assert.match(panelMusica, /data-campo="genero"/);
  assert.match(panelMusica, /data-campo="voz_tipo"/);
  assert.match(panelMusica, /Opciones avanzadas/);
  assert.match(panelMusica, /data-campo="registro_vocal"/);
  assert.match(panelMusica, /data-campo="estilo_vocal"/);
  assert.match(panelMusica, /data-campo="instrumentacion"/);
  assert.match(panelMusica, /data-valor="piano de cola"/);
  assert.match(panelMusica, /data-campo="bpm"/);
  assert.match(panelMusica, /data-campo="tonalidad"/);
  assert.match(panelMusica, /data-campo="energia"/);
  assert.match(panelMusica, /data-campo="animo"/);
  assert.match(panelMusica, /Sacar partituras de esta canción/);
  assert.match(panelMusica, /data-campo="instrumental"/);
  assert.equal(panelMusica.includes(CLAVE), false);

  const panelPartituras = htmlPanel(CAPACIDADES_IA.partituras);
  assert.match(panelPartituras, /Partituras \/ Orquesta|panel-estudio-ia-partituras/);
  assert.match(panelPartituras, /value="VIAM \/ Francisco Valdez"/);
  assert.match(panelPartituras, /value="4\/4"/);
  assert.match(panelPartituras, /value="orquesta"/);
  assert.match(panelPartituras, /audio\/wav/);
  for (const compas of ['3/4', '6/8', '2/4']) {
    assert.equal(panelPartituras.includes(compas), true);
  }
  for (const plantilla of ['salon', 'mariachi', 'jazz', 'rock', 'camara', 'banda']) {
    assert.equal(panelPartituras.includes(`value="${plantilla}"`), true);
  }

  const panelImagen = htmlPanel(CAPACIDADES_IA.imagen_flux);
  assert.match(panelImagen, /FLUX\.2-klein-4B/);
  assert.match(panelImagen, /data-campo="prompt"/);
  assert.match(panelImagen, /data-campo="width"/);
  assert.match(panelImagen, /data-campo="height"/);
  assert.equal(CAPACIDADES_IA.imagen_flux.clase, 'musica');
  assert.equal(CAPACIDADES_IA.imagen_flux.ruta, 'imagen');
  assert.equal(CAPACIDADES_IA.partituras.clase, 'musica');

  const letraVieja = cuerpoCliente('letra', { tema: 'un anillo', estilo: 'balada', tono: 'cercano', duracion_s: 30 });
  assert.equal(letraVieja.genero, undefined);
  assert.equal(letraVieja.estilo, 'balada');
  const letraNueva = cuerpoCliente('letra', {
    tema: 'un anillo',
    genero: 'Bachata',
    tono: 'festivo',
    duracion_s: 45,
  });
  assert.equal(letraNueva.genero, 'Bachata');
  assert.equal(letraNueva.estilo, 'Bachata');
  assert.equal(letraNueva.tono, 'festivo');
  assert.equal(letraNueva.duracion_s, 45);

  const simple = cuerpoCliente('musica', { tema: 'sol', estilo: 'pop latino', duracion_s: 30 });
  assert.equal(simple.genero, undefined);
  assert.equal(simple.voz_tipo, undefined);
  assert.equal(simple.bpm, undefined);
  assert.equal(simple.instrumentacion, undefined);
  assert.equal(simple.variante_vocal, undefined);
  assert.equal(simple.estilo, 'pop latino');
  const rico = cuerpoCliente('musica', {
    tema: 'sol',
    genero: 'Kizomba',
    voz_tipo: 'femenina',
    registro_vocal: 'soprano',
    estilo_vocal: 'melódica',
    instrumentacion: ['piano de cola', 'bajo', 'batería'],
    bpm: 96,
    tonalidad: 'La menor',
    energia: 'baja',
    animo: 'romántico',
    duracion_s: 30,
  });
  assert.equal(rico.genero, 'Kizomba');
  assert.equal(rico.voz_tipo, 'femenina');
  assert.equal(rico.variante_vocal, 'soprano, melódica');
  assert.deepEqual(rico.instrumentacion, ['piano de cola', 'bajo', 'batería']);
  assert.equal(rico.bpm, 96);
  assert.equal(rico.tonalidad, 'La menor');
  assert.equal(rico.energia, 'baja');
  assert.equal(rico.animo, 'romántico');
  assert.equal(rico.instrumental, false);
  const soloVoz = cuerpoCliente('musica', {
    tema: 'sol',
    voz_tipo: 'instrumental',
    letra: 'la la',
    registro_vocal: 'tenor',
    duracion_s: 30,
  });
  assert.equal(soloVoz.instrumental, true);
  assert.equal(soloVoz.letra, undefined);
  assert.equal(soloVoz.variante_vocal, undefined);
  assert.match(cuerpoCliente('musica', { tema: 'sol', bpm: 10, duracion_s: 30 }).error, /40 a 220/);

  const porCancion = cuerpoCliente('partituras', {
    trabajo_musica: 'cancion12',
    compas: '6/8',
    plantilla: 'mariachi',
  });
  assert.equal(porCancion.ruta, 'partituras');
  assert.equal(porCancion.trabajo_musica, 'cancion12');
  assert.equal(porCancion.audio_base64, undefined);
  assert.equal(porCancion.compas, '6/8');
  assert.equal(porCancion.plantilla, 'mariachi');
  assert.equal(porCancion.compositor, 'VIAM / Francisco Valdez');
  const conAudio = cuerpoCliente('partituras', {
    audio_base64: 'QQ',
    audio_base64_tipo: 'audio/wav',
    trabajo_musica: 'cancion12',
    bpm: 96,
  });
  assert.equal(conAudio.audio_base64, 'QQ');
  assert.equal(conAudio.trabajo_musica, undefined);
  assert.equal(conAudio.bpm, 96);
  assert.match(cuerpoCliente('partituras', { audio_base64: 'QQ', audio_base64_tipo: 'audio/ogg' }).error, /WAV o MP3/);
  assert.match(cuerpoCliente('partituras', {}).error, /WAV o MP3|canción/);
  assert.match(cuerpoCliente('partituras', { trabajo_musica: 'cancion12', compas: '5/4' }).error, /compás/);

  const imagen = cuerpoCliente('imagen-flux', { prompt: 'un anillo sobre la mesa', width: 1024, height: 768 });
  assert.equal(imagen.ruta, 'imagen');
  assert.equal(imagen.width, 1024);
  assert.equal(imagen.height, 768);
  assert.match(cuerpoCliente('imagen-flux', {}).error, /Describe la imagen/);
  assert.equal(JSON.stringify(imagen).includes('Authorization'), false);

  const entrega = htmlEntrega({
    estado: 'listo',
    duracion_s: 5.024,
    paquete_base64: 'UEsDBA==',
    partitura_general: {
      pdf: '00-Partitura-General.pdf',
      pdf_base64: 'JVBERi0=',
      musicxml: '00-Partitura-General.musicxml',
      musicxml_base64: 'PD94bWw=',
      mid: '00-Partitura-General.mid',
      mid_base64: 'TVRoZA==',
    },
    particellas: [{
      instrumento: 'Violin I',
      pdf: '01-Violin-I.pdf',
      pdf_base64: 'JVBERi0=',
      musicxml: '01-Violin-I.musicxml',
      musicxml_base64: 'PD94bWw=',
      mid: '01-Violin-I.mid',
      mid_base64: 'TVRoZA==',
    }],
    modelo_separacion: 'Open-Unmix-umxhq',
    licencia_separacion: 'MIT',
    modelo_transcripcion: 'Basic-Pitch',
    licencia_transcripcion: 'Apache-2.0',
    modelo_partitura: 'music21',
    licencia_partitura: 'BSD-3-Clause',
  });
  assert.match(entrega, /5\.024 s/);
  assert.equal(entrega.includes('30 s'), false);
  assert.match(entrega, /Partitura General \(Director\)/);
  assert.match(entrega, /Violin I/);
  assert.match(entrega, /Descargar PDF/);
  assert.match(entrega, /Descargar MusicXML/);
  assert.match(entrega, /Descargar MIDI/);
  assert.match(entrega, /Descargar partituras/);
  assert.match(entrega, /data-descarga="paquete"/);
  assert.equal(entrega.includes('data:application'), false);
  assert.equal(/href="data:/.test(entrega), false);
  assert.match(entrega, /Open-Unmix-umxhq/);
  assert.match(entrega, /MIT/);
  assert.match(entrega, /Basic-Pitch/);
  assert.match(entrega, /Apache-2\.0/);
  assert.match(entrega, /music21/);
  assert.match(entrega, /BSD-3-Clause/);
  assert.equal(entrega.includes(CLAVE), false);

  const foto = htmlEntrega({
    imagen_base64: 'iVBORw0K',
    mime: 'image/png',
    modelo: 'FLUX.2-klein-4B',
    licencia: 'Apache-2.0',
    duracion_s: 30,
  });
  assert.match(foto, /<img /);
  assert.match(foto, /FLUX\.2-klein-4B/);
  assert.match(foto, /Descargar imagen/);
  assert.match(foto, /data-descarga="imagen"/);
  assert.match(foto, /data-mime="image\/png"/);
  assert.equal(/href="data:/.test(foto), false);
  assert.equal(foto.includes('Duración real'), false);

  const enlace = enlacePartituras({
    trabajo_id: 'cancion12',
    tema: 'El anillo',
    genero: 'Kizomba',
    bpm: 96,
    tonalidad: 'La menor',
  });
  assert.equal(enlace.tab, 'ia-partituras');
  assert.equal(enlace.trabajo_musica, 'cancion12');
  assert.match(enlacePartituras({}).error, /Genera la canción/);
  const doc = {
    querySelector() { return null; },
    nodos: {
      'panel-estudio-ia-partituras': { dataset: {} },
      'ia-partituras-titulo': { value: '' },
      'ia-partituras-genero': { value: 'balada' },
      'ia-partituras-bpm': { value: '' },
      'ia-partituras-tonalidad': { value: '' },
      'status-ia-partituras': { textContent: '' },
    },
    getElementById(id) { return this.nodos[id] || null; },
  };
  assert.equal(aplicarEnlacePartituras(doc, enlace), true);
  assert.equal(doc.nodos['panel-estudio-ia-partituras'].dataset.trabajoMusica, 'cancion12');
  assert.equal(doc.nodos['ia-partituras-titulo'].value, 'El anillo');
  assert.equal(doc.nodos['ia-partituras-genero'].value, 'balada');
  assert.equal(doc.nodos['ia-partituras-bpm'].value, '96');
  assert.equal(doc.nodos['ia-partituras-tonalidad'].value, 'La menor');
  assert.match(doc.nodos['status-ia-partituras'].textContent, /Canción enlazada/);

  const letraServidor = cuerpoPuerta('letra', { tema: 'un anillo', estilo: 'balada', duracion_s: 30 });
  assert.equal(letraServidor.genero, undefined);
  assert.equal(letraServidor.estilo, 'balada');
  assert.equal(cuerpoPuerta('letra', { tema: 'un anillo', genero: 'Bachata', duracion_s: 30 }).genero, 'Bachata');
  const musicaSimple = cuerpoPuerta('musica', { tema: 'sol', estilo: 'pop latino', duracion_s: 30 });
  assert.equal(musicaSimple.voz_tipo, undefined);
  assert.equal(musicaSimple.bpm, undefined);
  assert.equal(musicaSimple.instrumentacion, undefined);
  const musicaRica = cuerpoPuerta('musica', {
    tema: 'sol',
    genero: 'Kizomba',
    voz_tipo: 'femenina',
    variante_vocal: 'soprano, melódica',
    instrumentacion: ['piano de cola', 'bajo'],
    bpm: 96,
    tonalidad: 'La menor',
    energia: 'baja',
    animo: 'romántico',
    duracion_s: 30,
    instrumental: false,
  });
  assert.equal(musicaRica.genero, 'Kizomba');
  assert.equal(musicaRica.variante_vocal, 'soprano, melódica');
  assert.deepEqual(musicaRica.instrumentacion, ['piano de cola', 'bajo']);
  assert.equal(musicaRica.bpm, 96);
  assert.equal(cuerpoPuerta('musica', { tema: 'sol', voz_tipo: 'instrumental', letra: 'la', duracion_s: 30 }).letra, undefined);
  const partituraServidor = cuerpoPuerta('partituras', { trabajo_musica: 'cancion12', plantilla: 'orquesta', compas: '3/4' });
  assert.equal(partituraServidor.trabajo_musica, 'cancion12');
  assert.equal(partituraServidor.compositor, 'VIAM / Francisco Valdez');
  assert.equal(partituraServidor.audio_base64, undefined);
  assert.equal(cuerpoPuerta('imagen', { prompt: 'un anillo', width: 1000, height: 1000 }).width, 992);
  assert.equal(cuerpoPuerta('imagen', { prompt: 'un anillo', width: 1024, height: 1024 }).height, 1024);
  assert.match(cuerpoPuerta('imagen', { prompt: '' }).error, /Describe la imagen/);

  process.env.IA_PRIVADA_CLAVE = CLAVE;
  process.env.IA_PRIVADA_MUSICA_URL = 'https://musica.example/propia';
  let visto = null;
  globalThis.fetch = async (url, opts = {}) => {
    visto = {
      url: String(url),
      auth: opts.headers?.Authorization || '',
      body: opts.body ? JSON.parse(opts.body) : null,
    };
    return json({ ok: true, trabajo_id: 'part1234', estado: 'en_proceso' });
  };
  const arranque = await iniciarTrabajoIa('partituras', {
    trabajo_musica: 'cancion12',
    plantilla: 'orquesta',
    compas: '4/4',
    compositor: 'VIAM / Francisco Valdez',
  });
  assert.equal(visto.url, 'https://musica.example/propia/v1/partituras');
  assert.equal(visto.auth, `Bearer ${CLAVE}`);
  assert.equal(visto.body.trabajo_musica, 'cancion12');
  assert.equal(visto.url.includes(CLAVE), false);
  assert.equal(JSON.stringify(arranque).includes(CLAVE), false);

  globalThis.fetch = async (url, opts = {}) => {
    visto = { url: String(url), auth: opts.headers?.Authorization || '' };
    return json({
      estado: 'listo',
      duracion_s: 5.024,
      mime: 'application/zip',
      paquete_base64: 'UEsDBA==',
      partitura_general: {
        pdf: '00-Partitura-General.pdf',
        pdf_base64: 'JVBERi0=',
        musicxml: '00-Partitura-General.musicxml',
        musicxml_base64: 'PD94bWw=',
        mid: '00-Partitura-General.mid',
        mid_base64: 'TVRoZA==',
      },
      particellas: [{
        instrumento: 'Violin I',
        pdf: '01-Violin-I.pdf',
        pdf_base64: 'JVBERi0=',
        musicxml: '01-Violin-I.musicxml',
        musicxml_base64: 'PD94bWw=',
        mid: '01-Violin-I.mid',
        mid_base64: 'TVRoZA==',
      }],
      modelo_separacion: 'Open-Unmix-umxhq',
      licencia_separacion: 'MIT',
      modelo_transcripcion: 'Basic-Pitch',
      licencia_transcripcion: 'Apache-2.0',
      modelo_partitura: 'music21',
      licencia_partitura: 'BSD-3-Clause',
    });
  };
  const listo = await consultarTrabajoIa({
    clase: 'musica',
    ruta: 'partituras',
    trabajoId: arranque.trabajo_id,
    iniciadoEn: arranque.iniciado_en,
    sello: arranque.sello,
  });
  assert.equal(listo.estado, 'listo');
  assert.equal(listo.duracion_s, 5.024);
  assert.equal(listo.paquete_base64, 'UEsDBA==');
  assert.equal(listo.particellas[0].instrumento, 'Violin I');
  assert.equal(listo.particellas[0].pdf_base64, 'JVBERi0=');
  assert.equal(listo.partitura_general.pdf, '00-Partitura-General.pdf');
  assert.equal(listo.modelo_separacion, 'Open-Unmix-umxhq');
  assert.equal(JSON.stringify(listo).includes(CLAVE), false);

  globalThis.fetch = async (url, opts = {}) => {
    visto = { url: String(url), body: opts.body ? JSON.parse(opts.body) : null, auth: opts.headers?.Authorization || '' };
    return json({ ok: true, trabajo_id: 'img12345', estado: 'en_proceso' });
  };
  const imagenArranque = await iniciarTrabajoIa('imagen', { prompt: 'un anillo', width: 1024, height: 1024 });
  assert.equal(visto.url, 'https://musica.example/propia/v1/imagen');
  assert.equal(visto.body.prompt, 'un anillo');
  assert.equal(visto.body.width, 1024);
  assert.equal(visto.auth, `Bearer ${CLAVE}`);
  globalThis.fetch = async () => json({
    estado: 'listo',
    mime: 'image/png',
    imagen_base64: 'iVBORw0K',
    modelo: 'FLUX.2-klein-4B',
    licencia: 'Apache-2.0',
    width: 1024,
    height: 1024,
  });
  const imagenLista = await consultarTrabajoIa({
    clase: 'musica',
    ruta: 'imagen',
    trabajoId: imagenArranque.trabajo_id,
    iniciadoEn: imagenArranque.iniciado_en,
    sello: imagenArranque.sello,
  });
  assert.equal(imagenLista.estado, 'listo');
  assert.equal(imagenLista.mime, 'image/png');
  assert.equal(imagenLista.imagen_base64, 'iVBORw0K');
  assert.equal(imagenLista.modelo, 'FLUX.2-klein-4B');
  assert.equal(JSON.stringify(imagenLista).includes(CLAVE), false);

  globalThis.fetch = async () => json({
    estado: 'listo',
    mime: 'image/png',
    imagen_base64: 'A'.repeat(4_000_001),
  });
  const enorme = await consultarTrabajoIa({
    clase: 'musica',
    ruta: 'imagen',
    trabajoId: imagenArranque.trabajo_id,
    iniciadoEn: imagenArranque.iniciado_en,
    sello: imagenArranque.sello,
  });
  assert.equal(enorme.estado, 'fallo');
  assert.match(enorme.error, /demasiado grande|no se pudo guardar/);
  assert.equal(JSON.stringify(enorme).includes('A'.repeat(100)), false);

  globalThis.fetch = async () => {
    throw new Error('no debía salir a Modal');
  };
  const cruzado = await vozHandler(pedido('estudio-ia-voz', { ruta: 'partituras', trabajo_musica: 'cancion12' }));
  assert.equal(cruzado.status, 400);
  const cruzadoImagen = await vozHandler(pedido('estudio-ia-voz', { ruta: 'imagen', prompt: 'x' }));
  assert.equal(cruzadoImagen.status, 400);

  globalThis.fetch = async (url, opts = {}) => {
    visto = { url: String(url), body: JSON.parse(opts.body), auth: opts.headers?.Authorization || '' };
    return json({ ok: true, trabajo_id: 'mus12345', estado: 'en_proceso' });
  };
  const respuesta = await musicaHandler(pedido('estudio-ia-musica', {
    ruta: 'partituras',
    trabajo_musica: 'cancion12',
    plantilla: 'orquesta',
  }));
  const payload = await respuesta.json();
  assert.equal(respuesta.status, 200);
  assert.equal(payload.pendiente, true);
  assert.equal(visto.url, 'https://musica.example/propia/v1/partituras');
  assert.equal(JSON.stringify(payload).includes(CLAVE), false);
  const respuestaImagen = await musicaHandler(pedido('estudio-ia-musica', {
    ruta: 'imagen',
    prompt: 'un anillo',
    width: 768,
    height: 768,
  }));
  assert.equal(respuestaImagen.status, 200);
  assert.equal(visto.url, 'https://musica.example/propia/v1/imagen');
  assert.equal(visto.body.width, 768);

  const registro = readFileSync(new URL('../estudio_viam_registro.mjs', import.meta.url), 'utf8');
  const pagina = readFileSync(new URL('../video_diamante.html', import.meta.url), 'utf8');
  assert.equal(registro.includes('Bearer '), false);
  assert.equal(registro.includes('modal.run'), false);
  assert.equal(pagina.includes('IA_PRIVADA_CLAVE'), false);
  const clip = readFileSync(new URL('../netlify/functions/estudio-clip.mjs', import.meta.url), 'utf8');
  const ia = clip.indexOf("pasos.push('ia-privada')");
  const fal = clip.indexOf("pasos.push('fal-i2v', 'fal-t2v')");
  assert.equal(ia > 0 && fal > ia, true);

  console.log('test_estudio_partituras_imagen: ok');
} finally {
  globalThis.fetch = originalFetch;
  for (const key of Object.keys(process.env)) {
    if (!(key in envSnap)) delete process.env[key];
  }
  Object.assign(process.env, envSnap);
}
