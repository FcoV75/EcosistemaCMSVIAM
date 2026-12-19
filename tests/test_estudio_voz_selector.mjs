import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const {
  VOCES_IA,
  EMOCIONES_IA,
  VOZ_IA_DEFECTO,
  EMOCION_IA_DEFECTO,
  resolverVozIa,
  resolverEmocionIa,
  clampVelocidadIa,
  opcionesVocesIaAgrupadas,
  estiloRespaldoVoz,
} = await import('../netlify/functions/lib/estudio-voz-catalogo.mjs');
const { cuerpoPuerta } = await import('../netlify/functions/lib/estudio-ia-puerta.mjs');
const { htmlPanel, CAPACIDADES_IA, cuerpoCliente } = await import('../estudio_viam_registro.mjs');

assert.equal(VOCES_IA.length, 8);
assert.equal(VOCES_IA.filter((v) => v.genero === 'hombre').length, 4);
assert.equal(VOCES_IA.filter((v) => v.genero === 'mujer').length, 4);
assert.deepEqual(VOCES_IA.map((v) => v.id), [
  'hombre-grave',
  'hombre-calido',
  'hombre-joven',
  'hombre-narrador',
  'mujer-calida',
  'mujer-clara',
  'mujer-serena',
  'mujer-joven',
]);
assert.equal(new Set(VOCES_IA.map((v) => v.tesitura)).size, 8);
assert.equal(EMOCIONES_IA.length, 7);
assert.deepEqual(EMOCIONES_IA.map((e) => e.id), [
  'neutral',
  'inspirador',
  'calido',
  'sereno',
  'entusiasta',
  'serio',
  'emotivo',
]);
assert.equal(VOZ_IA_DEFECTO, 'mujer-calida');
assert.equal(EMOCION_IA_DEFECTO, 'neutral');

assert.equal(resolverVozIa('es-mx'), 'mujer-calida');
assert.equal(resolverVozIa('mujer'), 'mujer-calida');
assert.equal(resolverVozIa('femenina'), 'mujer-calida');
assert.equal(resolverVozIa('calida'), 'mujer-calida');
assert.equal(resolverVozIa('hombre'), 'hombre-grave');
assert.equal(resolverVozIa('masculina'), 'hombre-grave');
assert.equal(resolverVozIa('firme'), 'hombre-grave');
assert.equal(resolverVozIa('hombre-narrador'), 'hombre-narrador');
assert.equal(resolverVozIa(''), 'mujer-calida');
assert.equal(resolverEmocionIa('cálido'), 'calido');
assert.equal(resolverEmocionIa('relajado'), 'sereno');
assert.equal(resolverEmocionIa('profesional'), 'serio');
assert.equal(resolverEmocionIa(''), 'neutral');
assert.equal(clampVelocidadIa(undefined), undefined);
assert.equal(clampVelocidadIa(0.5), 0.75);
assert.equal(clampVelocidadIa(2), 1.35);
assert.equal(clampVelocidadIa(1), 1);
assert.equal(estiloRespaldoVoz('hombre-grave'), 'firme');
assert.equal(estiloRespaldoVoz('hombre-joven'), 'masculina');
assert.equal(estiloRespaldoVoz('mujer-calida'), 'calida');
assert.equal(estiloRespaldoVoz('mujer-clara'), 'femenina');

const grupos = opcionesVocesIaAgrupadas();
assert.equal(grupos[0].grupo, 'Hombre');
assert.equal(grupos[1].grupo, 'Mujer');
assert.equal(grupos[0].opciones.length, 4);
assert.equal(grupos[1].opciones.length, 4);
assert.match(grupos[0].opciones[0][1], /barítono grave/);

const pagina = readFileSync(new URL('../video_diamante.html', import.meta.url), 'utf8');
assert.match(pagina, /id="estudio-voz-estilo"/);
assert.match(pagina, /Voz y tesitura/);
assert.match(pagina, /id="estudio-voz-emocion"/);
assert.match(pagina, /Emoción \/ tono vocal/);
assert.match(pagina, /id="estudio-voz-velocidad"/);
assert.match(pagina, /optgroup label="Hombre"/);
assert.match(pagina, /optgroup label="Mujer"/);
for (const voz of VOCES_IA) {
  assert.match(pagina, new RegExp(`value="${voz.id}"`));
  assert.match(pagina, new RegExp(voz.tesitura.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
}
for (const emocion of EMOCIONES_IA) {
  assert.match(pagina, new RegExp(`value="${emocion.id}"`));
}
assert.match(pagina, /id="btn-descargar-voz-estudio"[^>]*>⬇️ Descargar voz/);
assert.equal(pagina.includes('value="femenina">Femenina'), false);
assert.equal(pagina.includes('IA_PRIVADA_CLAVE'), false);

const nativo = readFileSync(new URL('../video_diamante.js', import.meta.url), 'utf8');
assert.match(nativo, /estudio-ia-voz/);
assert.match(nativo, /voz: pedido\.voz/);
assert.match(nativo, /emocion: pedido\.emocion/);
assert.match(nativo, /velocidad: pedido\.velocidad/);
assert.match(nativo, /createObjectURL\(vozEstudioAudioFile\)/);
assert.match(nativo, /descargarBlobEstudio\(vozEstudioAudioFile, "voz-viam"\)/);
assert.equal(nativo.includes('voz: \'es-mx\''), false);

const ia = readFileSync(new URL('../video_diamante_ia.js', import.meta.url), 'utf8');
assert.match(ia, /alldiamante-voz-estilo/);
assert.match(ia, /body\.voz = /);
assert.match(ia, /body\.emocion = /);

const panelAvatar = htmlPanel(CAPACIDADES_IA.avatar);
assert.match(panelAvatar, /data-campo="voz"/);
assert.match(panelAvatar, /data-campo="emocion"/);
assert.match(panelAvatar, /optgroup label="Hombre"/);
assert.match(panelAvatar, /mujer-joven/);
assert.match(panelAvatar, /Entusiasta \/ alegre/);

const avatar = cuerpoCliente('avatar', {
  medio_base64: 'QQ',
  medio_base64_tipo: 'image/jpeg',
  texto: 'hola',
  voz: 'hombre-calido',
  emocion: 'calido',
  velocidad: 0.8,
});
assert.equal(avatar.voz, 'hombre-calido');
assert.equal(avatar.emocion, 'calido');
assert.equal(avatar.velocidad, 0.8);

const puerta = cuerpoPuerta('voz', {
  texto: 'Locución de prueba',
  voz: 'mujer-clara',
  emocion: 'serio',
  velocidad: 1.05,
});
assert.equal(puerta.voz, 'mujer-clara');
assert.equal(puerta.emocion, 'serio');
assert.equal(puerta.velocidad, 1.05);

const registro = readFileSync(new URL('../estudio_viam_registro.mjs', import.meta.url), 'utf8');
assert.equal(registro.includes('modal.run'), false);
assert.equal(registro.includes('Bearer '), false);

console.log('test_estudio_voz_selector: ok');
