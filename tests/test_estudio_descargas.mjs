import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const {
  entregasDescargables,
  htmlEntrega,
  pintarResultado,
  descargarBlobEstudio,
  descargarEntregaEstudio,
  blobDesdeEntrega,
  nombreArchivoEstudio,
  extensionDesdeMime,
  sanitizarNombreArchivo,
  fechaArchivoEstudio,
} = await import('../estudio_viam_registro.mjs');

const FECHA = new Date('2026-12-19T12:00:00');
const META_FECHA = { fecha: FECHA };

function wavMinimo() {
  return Buffer.from('RIFF....WAVEfmt ').toString('base64');
}

function pngMinimo() {
  return 'iVBORw0KGgo=';
}

class Nodo {
  constructor(tag) {
    this.tagName = String(tag || 'div').toUpperCase();
    this.children = [];
    this.attributes = {};
    this.dataset = {};
    this.style = {};
    this.className = '';
    this.parentNode = null;
    this.listeners = {};
    this._html = '';
    this._text = '';
    this.disabled = false;
    this.controls = false;
    this.playsInline = false;
    this.src = '';
    this.href = '';
    this.download = '';
    this.rel = '';
    this.type = '';
  }
  set innerHTML(valor) {
    this._html = String(valor ?? '');
    this.children = [];
  }
  get innerHTML() {
    return this._html;
  }
  set textContent(valor) {
    this._text = String(valor ?? '');
  }
  get textContent() {
    if (this._text) return this._text;
    return this.children.map((n) => n.textContent).join('');
  }
  appendChild(nodo) {
    nodo.parentNode = this;
    this.children.push(nodo);
    return nodo;
  }
  remove() {
    if (!this.parentNode) return;
    this.parentNode.children = this.parentNode.children.filter((n) => n !== this);
    this.parentNode = null;
  }
  setAttribute(clave, valor) {
    this.attributes[clave] = String(valor);
    if (clave.startsWith('data-')) {
      const camel = clave.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      this.dataset[camel] = String(valor);
    }
  }
  addEventListener(tipo, fn) {
    (this.listeners[tipo] ||= []).push(fn);
  }
  click() {
    for (const fn of this.listeners.click || []) fn({ target: this, currentTarget: this, preventDefault() {} });
  }
  closest(sel) {
    if (sel === '[data-descarga]' && this.dataset.descarga) return this;
    return this.parentNode?.closest?.(sel) || null;
  }
  querySelector() {
    return null;
  }
}

function instalarDom() {
  const body = new Nodo('body');
  const creados = [];
  globalThis.document = {
    body,
    readyState: 'complete',
    createElement(tag) {
      const nodo = new Nodo(tag);
      creados.push(nodo);
      return nodo;
    },
    getElementById() { return null; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    addEventListener() {},
  };
  return { body, creados };
}

function htmlCaja(caja) {
  const partes = [caja.innerHTML || ''];
  for (const hijo of caja.children) partes.push(htmlCaja(hijo), hijo.textContent || '', hijo.className || '');
  return partes.join('\n');
}

function botonesCaja(caja) {
  const salida = [];
  const visitar = (nodo) => {
    if (nodo.tagName === 'BUTTON' && (nodo.dataset.descarga || /data-descarga=/.test(nodo.outerHTML || ''))) {
      salida.push(nodo);
    }
    const html = nodo.innerHTML || '';
    const re = /data-descarga="([^"]+)"[^>]*data-nombre="([^"]+)"[^>]*data-mime="([^"]+)"[^>]*>([^<]+)/g;
    let m;
    while ((m = re.exec(html))) {
      salida.push({ dataset: { descarga: m[1], nombre: m[2], mime: m[3] }, textContent: m[4] });
    }
    for (const hijo of nodo.children) visitar(hijo);
  };
  visitar(caja);
  return salida;
}

assert.equal(fechaArchivoEstudio(FECHA), '20261219');
assert.equal(extensionDesdeMime('audio/mpeg'), 'mp3');
assert.equal(extensionDesdeMime('audio/wav'), 'wav');
assert.equal(extensionDesdeMime('video/mp4'), 'mp4');
assert.equal(extensionDesdeMime('image/png'), 'png');
assert.equal(extensionDesdeMime('image/jpeg'), 'jpg');
assert.equal(extensionDesdeMime('image/webp'), 'webp');
assert.equal(extensionDesdeMime('application/zip'), 'zip');
assert.equal(extensionDesdeMime('application/pdf'), 'pdf');
assert.equal(extensionDesdeMime('application/vnd.recordare.musicxml+xml'), 'musicxml');
assert.equal(extensionDesdeMime('audio/midi'), 'mid');
assert.equal(extensionDesdeMime('text/plain'), 'txt');
assert.equal(sanitizarNombreArchivo('Canción / rara?.mp3'), 'Cancion-rara-.mp3');
assert.equal(nombreArchivoEstudio('cancion-viam', 'audio/mpeg', META_FECHA), 'cancion-viam-20261219.mp3');
assert.equal(nombreArchivoEstudio('avatar-viam', 'video/mp4', META_FECHA), 'avatar-viam-20261219.mp4');
assert.equal(nombreArchivoEstudio('imagen-viam', 'image/png', META_FECHA), 'imagen-viam-20261219.png');

const cancion = entregasDescargables({
  audio_base64: wavMinimo(),
  mime: 'audio/wav',
  letra: 'verso\ncoro',
}, { capacidad: 'musica', fecha: FECHA });
assert.equal(cancion[0].etiqueta, 'Descargar canción');
assert.equal(cancion[0].nombre, 'cancion-viam-20261219.wav');
assert.equal(cancion[0].mime, 'audio/wav');
assert.equal(cancion[1].etiqueta, 'Descargar letra');
assert.equal(cancion[1].nombre, 'letra-viam-20261219.txt');

const mezcla = entregasDescargables({
  audio_base64: wavMinimo(),
  mime: 'audio/mpeg',
  mezclada: true,
}, { capacidad: 'mezcla', fecha: FECHA });
assert.equal(mezcla[0].etiqueta, 'Descargar mezcla');
assert.equal(mezcla[0].nombre, 'mezcla-viam-20261219.mp3');

const voz = entregasDescargables({
  audio_base64: wavMinimo(),
  mime: 'audio/mpeg',
}, { capacidad: 'voz', fecha: FECHA });
assert.equal(voz[0].etiqueta, 'Descargar voz');
assert.equal(voz[0].nombre, 'voz-viam-20261219.mp3');

const letra = entregasDescargables({ letra: 'verso y coro' }, { capacidad: 'letra', fecha: FECHA });
assert.equal(letra[0].etiqueta, 'Descargar letra');
assert.equal(letra[0].nombre, 'letra-viam-20261219.txt');

const transcripcion = entregasDescargables({
  texto: 'hola mundo',
  segmentos: [{ inicio: 0, fin: 1.2, texto: 'hola mundo' }],
}, { capacidad: 'transcribir', fecha: FECHA });
assert.equal(transcripcion[0].etiqueta, 'Descargar transcripción');
assert.equal(transcripcion[0].nombre, 'transcripcion-viam-20261219.txt');
assert.match(transcripcion[0].texto, /hola mundo/);

const imagen = entregasDescargables({
  imagen_base64: pngMinimo(),
  mime: 'image/png',
}, { capacidad: 'imagen-flux', fecha: FECHA });
assert.equal(imagen[0].etiqueta, 'Descargar imagen');
assert.equal(imagen[0].nombre, 'imagen-viam-20261219.png');

const avatar = entregasDescargables({
  video_base64: wavMinimo(),
  mime: 'video/mp4',
}, { capacidad: 'avatar', fecha: FECHA });
assert.equal(avatar[0].etiqueta, 'Descargar avatar');
assert.equal(avatar[0].nombre, 'avatar-viam-20261219.mp4');

const director = entregasDescargables({
  video_base64: wavMinimo(),
  mime: 'video/mp4',
}, { capacidad: 'director', fecha: FECHA });
assert.equal(director[0].etiqueta, 'Descargar video');
assert.equal(director[0].nombre, 'director-viam-20261219.mp4');

const partituras = entregasDescargables({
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
    musicxml_base64: 'PD94bWw=',
    mid_base64: 'TVRoZA==',
  }],
}, { capacidad: 'partituras', fecha: FECHA });
assert.equal(partituras[0].etiqueta, 'Descargar partituras');
assert.equal(partituras[0].nombre, 'partituras-viam-20261219.zip');
assert.equal(partituras.some((e) => e.nombre === '00-Partitura-General.pdf' && e.mime === 'application/pdf'), true);
assert.equal(partituras.some((e) => e.etiqueta === 'Descargar MusicXML'), true);
assert.equal(partituras.some((e) => e.etiqueta === 'Descargar MIDI'), true);

const htmlCancion = htmlEntrega({ audio_base64: wavMinimo(), mime: 'audio/wav' }, { capacidad: 'musica', fecha: FECHA });
assert.equal(htmlCancion, '');

const htmlFoto = htmlEntrega({ imagen_base64: pngMinimo(), mime: 'image/png' }, META_FECHA);
assert.match(htmlFoto, /Descargar imagen/);
assert.match(htmlFoto, /imagen-viam-20261219\.png/);
assert.match(htmlFoto, /data-mime="image\/png"/);
assert.equal(/href="data:/.test(htmlFoto), false);
assert.equal(htmlFoto.includes('download='), false);

const htmlScore = htmlEntrega({
  paquete_base64: 'UEsDBA==',
  partitura_general: { pdf_base64: 'JVBERi0=', pdf: '00-Partitura-General.pdf' },
}, META_FECHA);
assert.match(htmlScore, /Descargar partituras/);
assert.match(htmlScore, /partituras-viam-20261219\.zip/);
assert.equal(/href="data:/.test(htmlScore), false);

const blobTexto = await blobDesdeEntrega(letra[0]);
assert.equal(blobTexto.type.startsWith('text/plain'), true);
assert.equal(await blobTexto.text(), 'verso y coro');

const { body, creados } = instalarDom();
const urls = [];
const revocadas = [];
const originalCreate = URL.createObjectURL.bind(URL);
const originalRevoke = URL.revokeObjectURL.bind(URL);
URL.createObjectURL = (blob) => {
  const href = originalCreate(blob);
  urls.push(href);
  return href;
};
URL.revokeObjectURL = (href) => {
  revocadas.push(href);
  return originalRevoke(href);
};

try {
  const cajaMusica = new Nodo('div');
  cajaMusica.addEventListener = Nodo.prototype.addEventListener;
  pintarResultado(cajaMusica, {
    audio_base64: wavMinimo(),
    mime: 'audio/wav',
    letra: 'verso\ncoro',
  }, { capacidad: 'musica', fecha: FECHA });
  const htmlMusica = htmlCaja(cajaMusica);
  assert.match(htmlMusica, /Descargar canción/);
  assert.match(htmlMusica, /cancion-viam-20261219\.wav/);
  assert.match(htmlMusica, /Descargar letra/);
  assert.equal(cajaMusica.children.some((n) => n.tagName === 'AUDIO'), true);
  assert.equal(cajaMusica._descargas.audio.nombre, 'cancion-viam-20261219.wav');
  assert.equal(cajaMusica._descargas.letra.mime, 'text/plain');

  const cajaAvatar = new Nodo('div');
  pintarResultado(cajaAvatar, { video_base64: wavMinimo(), mime: 'video/mp4' }, { capacidad: 'avatar', fecha: FECHA });
  assert.match(htmlCaja(cajaAvatar), /Descargar avatar/);
  assert.match(htmlCaja(cajaAvatar), /avatar-viam-20261219\.mp4/);
  assert.equal(cajaAvatar.children.some((n) => n.tagName === 'VIDEO'), true);

  const cajaDirector = new Nodo('div');
  pintarResultado(cajaDirector, { video_base64: wavMinimo(), mime: 'video/mp4' }, { capacidad: 'director', fecha: FECHA });
  assert.match(htmlCaja(cajaDirector), /Descargar video/);
  assert.match(htmlCaja(cajaDirector), /director-viam-20261219\.mp4/);

  const cajaImagen = new Nodo('div');
  pintarResultado(cajaImagen, { imagen_base64: pngMinimo(), mime: 'image/png', modelo: 'FLUX.2-klein-4B' }, { capacidad: 'imagen-flux', fecha: FECHA });
  assert.match(htmlCaja(cajaImagen), /Descargar imagen/);
  assert.match(htmlCaja(cajaImagen), /imagen-viam-20261219\.png/);

  const cajaVoz = new Nodo('div');
  pintarResultado(cajaVoz, { audio_base64: wavMinimo(), mime: 'audio/mpeg' }, { capacidad: 'voz', fecha: FECHA });
  assert.match(htmlCaja(cajaVoz), /Descargar voz/);
  assert.match(htmlCaja(cajaVoz), /voz-viam-20261219\.mp3/);

  const cajaMezcla = new Nodo('div');
  pintarResultado(cajaMezcla, { audio_base64: wavMinimo(), mime: 'audio/wav', mezclada: true }, { capacidad: 'mezcla', fecha: FECHA });
  assert.match(htmlCaja(cajaMezcla), /Descargar mezcla/);

  const cajaLetra = new Nodo('div');
  pintarResultado(cajaLetra, { letra: 'verso y coro' }, { capacidad: 'letra', fecha: FECHA });
  assert.match(htmlCaja(cajaLetra), /Descargar letra/);
  assert.equal(cajaLetra.children.some((n) => n.tagName === 'PRE'), true);

  const cajaTx = new Nodo('div');
  pintarResultado(cajaTx, { texto: 'hola', segmentos: [{ inicio: 0, fin: 1, texto: 'hola' }] }, { capacidad: 'transcribir', fecha: FECHA });
  assert.match(htmlCaja(cajaTx), /Descargar transcripción/);

  const cajaScore = new Nodo('div');
  pintarResultado(cajaScore, {
    paquete_base64: 'UEsDBA==',
    partitura_general: { pdf_base64: 'JVBERi0=', musicxml_base64: 'PD94bWw=', mid_base64: 'TVRoZA==' },
  }, { capacidad: 'partituras', fecha: FECHA });
  assert.match(htmlCaja(cajaScore), /Descargar partituras/);
  assert.match(htmlCaja(cajaScore), /Descargar PDF/);

  const blob = new Blob(['abc'], { type: 'audio/mpeg' });
  const ok = descargarBlobEstudio(blob, 'cancion-viam-20261219.mp3');
  assert.equal(ok, true);
  const enlace = creados.find((n) => n.tagName === 'A' && n.download === 'cancion-viam-20261219.mp3');
  assert.ok(enlace);
  assert.equal(enlace.href.startsWith('blob:'), true);
  assert.equal(body.children.length, 0);

  await descargarEntregaEstudio(cancion[0]);
  const enlaceCancion = creados.find((n) => n.tagName === 'A' && n.download === 'cancion-viam-20261219.wav');
  assert.ok(enlaceCancion);

  await new Promise((resolver) => setTimeout(resolver, 20));
} finally {
  URL.createObjectURL = originalCreate;
  URL.revokeObjectURL = originalRevoke;
}

const pagina = readFileSync(new URL('../video_diamante.html', import.meta.url), 'utf8');
assert.match(pagina, /id="btn-descargar-imagen-estudio"[^>]*>⬇️ Descargar imagen/);
assert.match(pagina, /id="btn-descargar-discurso-estudio"[^>]*>⬇️ Descargar discurso/);
assert.match(pagina, /id="btn-descargar-voz-estudio"[^>]*>⬇️ Descargar voz/);
assert.match(pagina, /id="btn-descargar-clip-estudio"[^>]*>⬇️ Descargar video/);
assert.match(pagina, /id="btn-descargar-midi"[^>]*>⬇️ Descargar MIDI/);
assert.match(pagina, /id="btn-descargar-midi-audio"[^>]*>⬇️ Descargar audio MIDI/);
assert.match(pagina, /button\.estudio-ia-descarga/);

const registro = readFileSync(new URL('../estudio_viam_registro.mjs', import.meta.url), 'utf8');
assert.equal(registro.includes('data:${mime};base64'), false);
assert.match(registro, /URL\.createObjectURL\(blob\)/);
assert.match(registro, /Descargar canción/);
assert.match(registro, /a\.download = sanitizarNombreArchivo/);

const ia = readFileSync(new URL('../video_diamante_ia.js', import.meta.url), 'utf8');
assert.match(ia, /pintarResultado/);
assert.match(ia, /mostrarResultado\(final, cual\)/);

const nativo = readFileSync(new URL('../video_diamante.js', import.meta.url), 'utf8');
assert.match(nativo, /descargarDiscursoEstudio/);
assert.match(nativo, /imagen-viam/);
assert.match(nativo, /voz-viam/);
assert.equal(nativo.includes('estudio-viam-foto'), false);

console.log('test_estudio_descargas: ok');
