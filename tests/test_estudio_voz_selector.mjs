import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const {
  VOCES_IA,
  EMOCIONES_IA,
  VOZ_IA_DEFECTO,
  EMOCION_IA_DEFECTO,
  EXPRESIVIDAD_AVATAR_DEFECTO,
  MOVIMIENTO_CABEZA_DEFECTO,
  resolverVozIa,
  resolverEmocionIa,
  clampVelocidadIa,
  clampUnidadIa,
  opcionesVocesIaAgrupadas,
  estiloRespaldoVoz,
  cuerpoAvatarCatalogo,
} = await import('../netlify/functions/lib/estudio-voz-catalogo.mjs');
const { cuerpoPuerta } = await import('../netlify/functions/lib/estudio-ia-puerta.mjs');
const { htmlPanel, CAPACIDADES_IA, cuerpoCliente } = await import('../estudio_viam_registro.mjs');

assert.equal(VOCES_IA.length, 12);
assert.equal(VOCES_IA.filter((v) => v.genero === 'hombre').length, 4);
assert.equal(VOCES_IA.filter((v) => v.genero === 'mujer').length, 4);
assert.equal(VOCES_IA.filter((v) => v.genero === 'nino' || v.genero === 'nina').length, 2);
assert.equal(VOCES_IA.filter((v) => v.genero === 'anciano' || v.genero === 'anciana').length, 2);
assert.deepEqual(VOCES_IA.map((v) => v.id), [
  'hombre-grave',
  'hombre-calido',
  'hombre-joven',
  'hombre-narrador',
  'mujer-calida',
  'mujer-clara',
  'mujer-serena',
  'mujer-joven',
  'nino',
  'nina',
  'anciano',
  'anciana',
]);
assert.equal(new Set(VOCES_IA.map((v) => v.tesitura)).size, 12);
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
assert.equal(EXPRESIVIDAD_AVATAR_DEFECTO, 0.85);
assert.equal(MOVIMIENTO_CABEZA_DEFECTO, 0.7);

assert.equal(resolverVozIa('es-mx'), 'mujer-calida');
assert.equal(resolverVozIa('mujer'), 'mujer-calida');
assert.equal(resolverVozIa('femenina'), 'mujer-calida');
assert.equal(resolverVozIa('calida'), 'mujer-calida');
assert.equal(resolverVozIa('hombre'), 'hombre-grave');
assert.equal(resolverVozIa('masculina'), 'hombre-grave');
assert.equal(resolverVozIa('firme'), 'hombre-grave');
assert.equal(resolverVozIa('hombre-narrador'), 'hombre-narrador');
assert.equal(resolverVozIa('niño'), 'nino');
assert.equal(resolverVozIa('niña'), 'nina');
assert.equal(resolverVozIa('abuelo'), 'anciano');
assert.equal(resolverVozIa('mayor-hombre'), 'anciano');
assert.equal(resolverVozIa('abuela'), 'anciana');
assert.equal(resolverVozIa('mayor-mujer'), 'anciana');
assert.equal(resolverVozIa(''), 'mujer-calida');
assert.equal(resolverEmocionIa('cálido'), 'calido');
assert.equal(resolverEmocionIa('relajado'), 'sereno');
assert.equal(resolverEmocionIa('profesional'), 'serio');
assert.equal(resolverEmocionIa(''), 'neutral');
assert.equal(clampVelocidadIa(undefined), undefined);
assert.equal(clampVelocidadIa(0.5), 0.75);
assert.equal(clampVelocidadIa(2), 1.35);
assert.equal(clampVelocidadIa(1), 1);
assert.equal(clampUnidadIa(undefined, 0.85), 0.85);
assert.equal(clampUnidadIa(-1, 0.85), 0);
assert.equal(clampUnidadIa(1.4, 0.7), 1);
assert.equal(clampUnidadIa(0.7, 0.7), 0.7);
assert.equal(estiloRespaldoVoz('hombre-grave'), 'firme');
assert.equal(estiloRespaldoVoz('hombre-joven'), 'masculina');
assert.equal(estiloRespaldoVoz('nino'), 'masculina');
assert.equal(estiloRespaldoVoz('anciano'), 'firme');
assert.equal(estiloRespaldoVoz('mujer-calida'), 'calida');
assert.equal(estiloRespaldoVoz('mujer-clara'), 'femenina');
assert.equal(estiloRespaldoVoz('nina'), 'femenina');
assert.equal(estiloRespaldoVoz('anciana'), 'calida');

const grupos = opcionesVocesIaAgrupadas();
assert.equal(grupos.length, 4);
assert.equal(grupos[0].grupo, 'Hombre');
assert.equal(grupos[1].grupo, 'Mujer');
assert.equal(grupos[2].grupo, 'Infantil');
assert.equal(grupos[3].grupo, 'Adulto mayor');
assert.equal(grupos[0].opciones.length, 4);
assert.equal(grupos[1].opciones.length, 4);
assert.equal(grupos[2].opciones.length, 2);
assert.equal(grupos[3].opciones.length, 2);
assert.match(grupos[0].opciones[0][1], /barítono grave/);
assert.match(grupos[2].opciones[0][1], /Niño/);

const gruposAvatar = opcionesVocesIaAgrupadas('avatar');
assert.deepEqual(gruposAvatar.map((g) => g.grupo), ['Hombre', 'Mujer', 'Niño', 'Niña', 'Anciano', 'Anciana']);

const pagina = readFileSync(new URL('../video_diamante.html', import.meta.url), 'utf8');
assert.match(pagina, /id="estudio-voz-estilo"/);
assert.match(pagina, /Voz y tesitura/);
assert.match(pagina, /id="estudio-voz-emocion"/);
assert.match(pagina, /Emoción \/ tono vocal/);
assert.match(pagina, /id="estudio-voz-velocidad"/);
assert.match(pagina, /optgroup label="Hombre"/);
assert.match(pagina, /optgroup label="Mujer"/);
assert.match(pagina, /optgroup label="Infantil"/);
assert.match(pagina, /optgroup label="Adulto mayor"/);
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
assert.match(ia, /body\.expresividad = /);
assert.match(ia, /body\.movimiento_cabeza = /);
assert.match(ia, /Se usará tu audio original/);

const panelAvatar = htmlPanel(CAPACIDADES_IA.avatar);
assert.match(panelAvatar, /Avatares \/ Lip-sync|Lip-sync con una foto/);
assert.match(panelAvatar, /data-campo="voz"/);
assert.match(panelAvatar, /data-campo="emocion"/);
assert.match(panelAvatar, /data-campo="velocidad"/);
assert.match(panelAvatar, /data-campo="expresividad"/);
assert.match(panelAvatar, /data-campo="movimiento_cabeza"/);
assert.match(panelAvatar, /Voz y tipo/);
assert.match(panelAvatar, /Expresividad facial/);
assert.match(panelAvatar, /Movimiento de cabeza/);
assert.match(panelAvatar, /optgroup label="Hombre"/);
assert.match(panelAvatar, /optgroup label="Niño"/);
assert.match(panelAvatar, /optgroup label="Anciana"/);
assert.match(panelAvatar, /mujer-joven/);
assert.match(panelAvatar, /nino/);
assert.match(panelAvatar, /anciano/);
assert.match(panelAvatar, /Entusiasta \/ alegre/);
assert.match(panelAvatar, /value="0.85"/);
assert.match(panelAvatar, /value="0.7"/);
assert.match(panelAvatar, /se usa el original/);

const avatar = cuerpoCliente('avatar', {
  medio_base64: 'QQ',
  medio_base64_tipo: 'image/jpeg',
  texto: 'hola',
  voz: 'hombre-calido',
  emocion: 'calido',
  velocidad: 0.8,
  expresividad: 0.9,
  movimiento_cabeza: 0.4,
});
assert.equal(avatar.voz, 'hombre-calido');
assert.equal(avatar.emocion, 'calido');
assert.equal(avatar.velocidad, 0.8);
assert.equal(avatar.expresividad, 0.9);
assert.equal(avatar.movimiento_cabeza, 0.4);

const avatarAudio = cuerpoCliente('avatar', {
  medio_base64: 'QQ',
  medio_base64_tipo: 'image/jpeg',
  audio_base64: 'QQ',
  voz: 'nino',
  emocion: 'entusiasta',
  velocidad: 1.2,
  expresividad: 1.4,
  movimiento_cabeza: -0.2,
});
assert.equal(avatarAudio.audio_base64, 'QQ');
assert.equal(avatarAudio.voz, undefined);
assert.equal(avatarAudio.emocion, undefined);
assert.equal(avatarAudio.velocidad, undefined);
assert.equal(avatarAudio.expresividad, 1);
assert.equal(avatarAudio.movimiento_cabeza, 0);

const puerta = cuerpoPuerta('voz', {
  texto: 'Locución de prueba',
  voz: 'mujer-clara',
  emocion: 'serio',
  velocidad: 1.05,
});
assert.equal(puerta.voz, 'mujer-clara');
assert.equal(puerta.emocion, 'serio');
assert.equal(puerta.velocidad, 1.05);

const puertaNino = cuerpoPuerta('voz', { texto: 'Hola', voz: 'niño', emocion: 'calido' });
assert.equal(puertaNino.voz, 'nino');

const avatarPuerta = cuerpoPuerta('avatar', {
  texto: 'Hola',
  imagen_base64: 'C'.repeat(80),
  voz: 'anciana',
  emocion: 'sereno',
});
assert.equal(avatarPuerta.voz, 'anciana');
assert.equal(avatarPuerta.velocidad, 1);
assert.equal(avatarPuerta.expresividad, 0.85);
assert.equal(avatarPuerta.movimiento_cabeza, 0.7);

const avatarAudioPuerta = cuerpoAvatarCatalogo({
  voz: 'nino',
  expresividad: 0.2,
  movimiento_cabeza: 0.9,
}, { audioPropio: true });
assert.equal(avatarAudioPuerta.voz, undefined);
assert.equal(avatarAudioPuerta.expresividad, 0.2);
assert.equal(avatarAudioPuerta.movimiento_cabeza, 0.9);

const registro = readFileSync(new URL('../estudio_viam_registro.mjs', import.meta.url), 'utf8');
assert.equal(registro.includes('modal.run'), false);
assert.equal(registro.includes('Bearer '), false);
assert.match(registro, /createObjectURL/);

console.log('test_estudio_voz_selector: ok');
