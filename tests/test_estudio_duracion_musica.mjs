import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const envSnap = { ...process.env };
delete process.env.IA_PRIVADA_CLAVE;
delete process.env.IA_PRIVADA_URL;
delete process.env.IA_PRIVADA_VOZ_URL;
delete process.env.IA_PRIVADA_MUSICA_URL;
delete process.env.IA_PRIVADA_DIRECTOR_URL;

const {
  CAPACIDADES_IA,
  DURACION_MUSICA_MIN_S,
  DURACION_MUSICA_CANTADA_MAX_S,
  DURACION_MUSICA_INSTRUMENTAL_MAX_S,
  TOPE_SONDEO_MUSICA_MS,
  formatoDuracionMusica,
  ajustarDuracionMusica,
  textoLecturaDuracionMusica,
  cuerpoCliente,
  htmlPanel,
  sincronizarDuracionMusica,
} = await import('../estudio_viam_registro.mjs');
const {
  RUTAS_IA,
  cuerpoPuerta,
  iniciarTrabajoIa,
} = await import('../netlify/functions/lib/estudio-ia-puerta.mjs');

assert.equal(DURACION_MUSICA_MIN_S, 30);
assert.equal(DURACION_MUSICA_CANTADA_MAX_S, 360);
assert.equal(DURACION_MUSICA_INSTRUMENTAL_MAX_S, 480);
assert.equal(formatoDuracionMusica(30), '0:30');
assert.equal(formatoDuracionMusica(180), '3:00');
assert.equal(formatoDuracionMusica(360), '6:00');
assert.equal(formatoDuracionMusica(480), '8:00');
assert.match(textoLecturaDuracionMusica(30, false), /0:30/);
assert.match(textoLecturaDuracionMusica(30, false), /máximo 6:00/);
assert.match(textoLecturaDuracionMusica(480, true), /8:00/);
assert.match(textoLecturaDuracionMusica(480, true), /máximo 8:00/);

assert.equal(ajustarDuracionMusica(30, false).valor, 30);
assert.equal(ajustarDuracionMusica(360, false).valor, 360);
assert.equal(ajustarDuracionMusica(480, true).valor, 480);
assert.equal(ajustarDuracionMusica(480, false).valor, 360);
assert.equal(ajustarDuracionMusica(480, false).recortado, true);
assert.equal(ajustarDuracionMusica(20, false).valor, 30);
assert.equal(ajustarDuracionMusica(20, false).bajoMinimo, true);

const panelMusica = htmlPanel(CAPACIDADES_IA.musica);
assert.match(panelMusica, /type="range"/);
assert.match(panelMusica, /data-campo="duracion_s"/);
assert.match(panelMusica, /min="30"/);
assert.match(panelMusica, /max="360"/);
assert.match(panelMusica, /0:30/);
assert.match(panelMusica, /máximo 6:00/);
assert.match(panelMusica, /30 segundos a 6 minutos/);
assert.match(panelMusica, /hasta 8 minutos/);
assert.match(panelMusica, /Indicaciones del compositor \(opcional\)/);
assert.match(panelMusica, /data-campo="indicaciones_compositor"/);
assert.match(panelMusica, /Inicio instrumental corto de piano/);
assert.equal(panelMusica.includes('10–120'), false);
assert.equal(panelMusica.includes('10 a 120'), false);

assert.equal(cuerpoCliente('musica', { tema: 'sol', duracion_s: 30 }).duracion_s, 30);
assert.equal(cuerpoCliente('musica', { tema: 'sol', duracion_s: 360 }).duracion_s, 360);
assert.equal(cuerpoCliente('musica', { tema: 'sol', instrumental: true, duracion_s: 480 }).duracion_s, 480);
assert.equal(cuerpoCliente('musica', { tema: 'sol', voz_tipo: 'instrumental', duracion_s: 480 }).duracion_s, 480);
assert.match(cuerpoCliente('musica', { tema: 'sol', duracion_s: 29 }).error, /30 segundos a 6 minutos/);
assert.match(cuerpoCliente('musica', { tema: 'sol', duracion_s: 361 }).error, /30 segundos a 6 minutos/);
assert.match(cuerpoCliente('musica', { tema: 'sol', instrumental: true, duracion_s: 29 }).error, /30 segundos a 8 minutos/);
assert.match(cuerpoCliente('musica', { tema: 'sol', instrumental: true, duracion_s: 481 }).error, /30 segundos a 8 minutos/);
assert.equal(cuerpoCliente('musica', { tema: 'sol', duracion_s: 360, instrumental: false }).duracion_s, 360);
assert.match(cuerpoCliente('musica', { tema: 'sol', duracion_s: 400 }).error, /6 minutos/);

const conIndicaciones = cuerpoCliente('musica', {
  tema: 'sol',
  duracion_s: 90,
  indicaciones_compositor: '  Inicio de piano, coro fuerte y final con violín.  ',
});
assert.equal(conIndicaciones.indicaciones_compositor, 'Inicio de piano, coro fuerte y final con violín.');
assert.equal(cuerpoCliente('musica', { tema: 'sol', duracion_s: 30, indicaciones_compositor: '   ' }).indicaciones_compositor, undefined);
const largas = 'a'.repeat(2100);
assert.equal(cuerpoCliente('musica', { tema: 'sol', duracion_s: 30, indicaciones_compositor: largas }).indicaciones_compositor.length, 2000);

assert.equal(cuerpoCliente('letra', { tema: 'un anillo', duracion_s: 30 }).duracion_s, 30);
assert.equal(cuerpoCliente('letra', { tema: 'un anillo', duracion_s: 360 }).duracion_s, 360);
assert.match(cuerpoCliente('letra', { tema: 'un anillo', duracion_s: 20 }).error, /30 segundos a 6 minutos/);

assert.equal(cuerpoPuerta('musica', { tema: 'sol', duracion_s: 30 }).duracion_s, 30);
assert.equal(cuerpoPuerta('musica', { tema: 'sol', duracion_s: 360 }).duracion_s, 360);
assert.equal(cuerpoPuerta('musica', { tema: 'sol', instrumental: true, duracion_s: 480 }).duracion_s, 480);
assert.equal(cuerpoPuerta('musica', { tema: 'sol', voz_tipo: 'instrumental', duracion_s: 480 }).duracion_s, 480);
assert.equal(cuerpoPuerta('musica', { tema: 'sol', duracion_s: 20 }).duracion_s, 30);
assert.equal(cuerpoPuerta('musica', { tema: 'sol', duracion_s: 400 }).duracion_s, 360);
assert.equal(cuerpoPuerta('musica', { tema: 'sol', instrumental: true, duracion_s: 500 }).duracion_s, 480);
assert.equal(cuerpoPuerta('letra', { tema: 'un anillo', duracion_s: 360 }).duracion_s, 360);
assert.equal(cuerpoPuerta('letra', { tema: 'un anillo', duracion_s: 10 }).duracion_s, 30);

const puertaIndicaciones = cuerpoPuerta('musica', {
  tema: 'sol',
  duracion_s: 120,
  indicaciones_compositor: '  Solo de guitarra a la mitad.  ',
});
assert.equal(puertaIndicaciones.indicaciones_compositor, 'Solo de guitarra a la mitad.');
assert.equal(cuerpoPuerta('musica', { tema: 'sol', duracion_s: 30 }).indicaciones_compositor, undefined);
assert.equal(
  cuerpoPuerta('musica', { tema: 'sol', duracion_s: 30, indicaciones_compositor: 'x'.repeat(2500) }).indicaciones_compositor.length,
  2000,
);

assert.equal(RUTAS_IA.musica.topeMs, 20 * 60 * 1000);
assert.ok(RUTAS_IA.musica.topeMs > 8 * 60 * 1000);
assert.equal(TOPE_SONDEO_MUSICA_MS, RUTAS_IA.musica.topeMs);

function panelFalso({ duracion, instrumental = false, voz = 'femenina' }) {
  const rango = { value: String(duracion), min: '30', max: '360', dataset: { campo: 'duracion_s' } };
  const chk = { checked: instrumental, dataset: { campo: 'instrumental' } };
  const vozSel = { value: voz, dataset: { campo: 'voz_tipo' } };
  const lectura = { textContent: '' };
  return {
    rango,
    lectura,
    querySelector(sel) {
      if (sel === '[data-campo="duracion_s"]') return rango;
      if (sel === '[data-campo="instrumental"]') return chk;
      if (sel === '[data-campo="voz_tipo"]') return vozSel;
      if (sel === '.estudio-ia-duracion-lectura') return lectura;
      return null;
    },
  };
}

const instrumentalLargo = panelFalso({ duracion: 450, instrumental: true });
const enInstrumental = sincronizarDuracionMusica(instrumentalLargo);
assert.equal(enInstrumental.valor, 450);
assert.equal(instrumentalLargo.rango.max, '480');
assert.match(instrumentalLargo.lectura.textContent, /7:30/);
assert.match(instrumentalLargo.lectura.textContent, /máximo 8:00/);

instrumentalLargo.querySelector('[data-campo="instrumental"]').checked = false;
let aviso = '';
const aCantada = sincronizarDuracionMusica(instrumentalLargo, { avisar: (texto) => { aviso = texto; } });
assert.equal(aCantada.valor, 360);
assert.equal(aCantada.recortado, true);
assert.equal(instrumentalLargo.rango.max, '360');
assert.equal(instrumentalLargo.rango.value, '360');
assert.match(instrumentalLargo.lectura.textContent, /6:00/);
assert.match(instrumentalLargo.lectura.textContent, /máximo 6:00/);
assert.match(aviso, /6:00/);

const originalFetch = globalThis.fetch;
try {
  process.env.IA_PRIVADA_CLAVE = 'CLAVE!SECRETA!NO!LOG';
  process.env.IA_PRIVADA_MUSICA_URL = 'https://musica.example/propia';
  let visto = null;
  globalThis.fetch = async (url, opts = {}) => {
    visto = { url: String(url), body: opts.body ? JSON.parse(opts.body) : null };
    return new Response(JSON.stringify({ ok: true, trabajo_id: 'mus48000', estado: 'en_proceso' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  const arranque = await iniciarTrabajoIa('musica', {
    tema: 'sol',
    duracion_s: 480,
    instrumental: true,
    indicaciones_compositor: 'Final instrumental largo con violín.',
  });
  assert.equal(arranque.pendiente, true);
  assert.equal(arranque.tope_ms, 20 * 60 * 1000);
  assert.equal(visto.url, 'https://musica.example/propia/v1/musica');
  assert.equal(visto.body.duracion_s, 480);
  assert.equal(visto.body.instrumental, true);
  assert.equal(visto.body.indicaciones_compositor, 'Final instrumental largo con violín.');
  assert.equal(JSON.stringify(arranque).includes('CLAVE!SECRETA'), false);

  const cantada = await iniciarTrabajoIa('musica', {
    tema: 'sol',
    duracion_s: 360,
    indicaciones_compositor: 'Coro cantado con fuerza.',
  });
  assert.equal(visto.body.duracion_s, 360);
  assert.equal(visto.body.instrumental, false);
  assert.equal(visto.body.indicaciones_compositor, 'Coro cantado con fuerza.');
  assert.equal(cantada.tope_ms, 20 * 60 * 1000);
} finally {
  globalThis.fetch = originalFetch;
  for (const key of Object.keys(process.env)) {
    if (!(key in envSnap)) delete process.env[key];
  }
  Object.assign(process.env, envSnap);
}

const pagina = readFileSync(new URL('../video_diamante.html', import.meta.url), 'utf8');
assert.match(pagina, /id="alldiamante-duracion"/);
assert.match(pagina, /min="30"/);
assert.match(pagina, /Indicaciones del compositor \(opcional\)/);
assert.equal(pagina.includes('10–120 s'), false);
assert.equal(pagina.includes('duran 10–120'), false);

const registro = readFileSync(new URL('../estudio_viam_registro.mjs', import.meta.url), 'utf8');
assert.equal(registro.includes('10 a 120'), false);
assert.match(registro, /indicaciones_compositor/);

console.log('test_estudio_duracion_musica: ok');
