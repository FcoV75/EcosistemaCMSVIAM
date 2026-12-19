import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const envSnap = { ...process.env };
process.env.IA_PRIVADA_CLAVE = 'CLAVE!SECRETA!NO!LOG';
process.env.IA_PRIVADA_MUSICA_URL = 'https://musica.example/propia';
process.env.GEMINI_API_KEY = 'gemini-no-debe-ganar';
delete process.env.REPLICATE_API_TOKEN;
delete process.env.FAL_KEY;
delete process.env.FAL_API_KEY;

const originalFetch = globalThis.fetch;
const imagenB64 = Buffer.alloc(5000, 9).toString('base64');
const urls = [];
let promptEnviado = '';

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

try {
  const {
    ordenProveedoresImagen,
    promptParaIaPrivada,
    generarImagenEstudio,
    generarImagenIaPrivada,
    iaPrivadaImagenDisponible,
  } = await import('../netlify/functions/lib/estudio-imagen-gen.mjs');

  assert.equal(iaPrivadaImagenDisponible(), true);
  assert.deepEqual(
    ordenProveedoresImagen({ tieneIaPrivada: true }),
    ['ia-privada', 'gemini', 'imagen4', 'replicate', 'pollinations', 'fal'],
  );
  assert.equal(ordenProveedoresImagen({ tieneIaPrivada: true })[0], 'ia-privada');
  assert.equal(ordenProveedoresImagen({ tieneIaPrivada: true }).at(-1), 'fal');
  assert.deepEqual(
    ordenProveedoresImagen({ tieneIaPrivada: true, rapido: true }),
    ['gemini', 'imagen4', 'replicate', 'pollinations', 'fal'],
  );
  assert.deepEqual(
    ordenProveedoresImagen({ tieneIaPrivada: false }),
    ['gemini', 'imagen4', 'replicate', 'pollinations', 'fal'],
  );

  const pirata = 'un barco pirata en un acantilado de una bella isla varado en pleno atardecer y dentro del barco un marinero asomándose al acantilado por el lado del barco observando a una muy hermosa sirena en una roca posada que lo esta observando a él sonriéndole.';
  const promptMotor = promptParaIaPrivada('pirate ship on cliff with sailor and mermaid', { original: pirata });
  assert.match(promptMotor, /barco pirata/);
  assert.match(promptMotor, /marinero/);
  assert.match(promptMotor, /sirena/);
  assert.match(promptMotor, /acantilado/);
  assert.ok(promptMotor.length <= 2000);
  assert.ok(promptMotor.length > pirata.length);

  globalThis.fetch = async (url, opts = {}) => {
    const href = String(url);
    urls.push(href);
    if (href.includes('generativelanguage.googleapis.com') || href.includes('pollinations') || href.includes('fal.run') || href.includes('replicate.com')) {
      throw new Error(`No debía llamar respaldo antes que IA Privada: ${href}`);
    }
    if (href.endsWith('/v1/imagen') && opts.method === 'POST') {
      const body = JSON.parse(opts.body);
      promptEnviado = body.prompt;
      assert.equal(body.width, 1024);
      assert.equal(body.height, 576);
      assert.match(body.prompt, /barco pirata|marinero|sirena/);
      assert.equal(String(opts.headers?.Authorization || '').includes('CLAVE!SECRETA'), true);
      return json({ ok: true, trabajo_id: 'imgpirata1', estado: 'en_proceso' });
    }
    if (href.includes('/v1/imagen/imgpirata1')) {
      return json({
        estado: 'listo',
        mime: 'image/png',
        imagen_base64: imagenB64,
        modelo: 'FLUX.2-klein-4B',
      });
    }
    throw new Error(`URL inesperada: ${href}`);
  };

  const privada = await generarImagenIaPrivada('pirate ship stranded', {
    original: pirata,
    pollMs: 5,
    iaPrivadaWaitMs: 2000,
  });
  assert.equal(privada?.fuente, 'ia-privada');
  assert.equal(privada?.imagen_base64, imagenB64);
  assert.equal(privada?.modelo, 'FLUX.2-klein-4B');
  assert.match(promptEnviado, /marinero/);
  assert.match(promptEnviado, /sirena/);
  assert.equal(urls.some((u) => u.includes('generativelanguage.googleapis.com')), false);

  urls.length = 0;
  const estudio = await generarImagenEstudio('pirate ship stranded on cliff', {
    original: pirata,
    pollMs: 5,
    iaPrivadaWaitMs: 2000,
    timeoutMs: 18000,
  });
  assert.equal(estudio?.fuente, 'ia-privada');
  assert.equal(estudio?.imagen_base64, imagenB64);
  assert.equal(urls.some((u) => /gemini|pollinations|fal\.run|replicate/.test(u)), false);
  assert.ok(urls.some((u) => u.includes('/v1/imagen')));

  globalThis.fetch = async (url) => {
    urls.push(String(url));
    if (String(url).includes('/v1/imagen')) {
      return json({ ok: false, estado: 'fallo', error: 'ocupado' }, 503);
    }
    if (String(url).includes('generativelanguage.googleapis.com')) {
      return json({
        candidates: [{
          content: { parts: [{ inlineData: { mimeType: 'image/png', data: imagenB64 } }] },
        }],
      });
    }
    throw new Error(`respaldo inesperado ${url}`);
  };
  urls.length = 0;
  const respaldo = await generarImagenEstudio('a red apple on a table', {
    original: 'una manzana roja sobre la mesa',
    pollMs: 5,
    iaPrivadaWaitMs: 500,
    timeoutMs: 18000,
  });
  assert.equal(respaldo?.fuente, 'gemini-3.1-flash-image');
  assert.ok(urls.some((u) => u.includes('/v1/imagen')));
  assert.ok(urls.some((u) => u.includes('generativelanguage.googleapis.com')));

  const html = readFileSync(new URL('../video_diamante.html', import.meta.url), 'utf8');
  assert.match(html, /\.preview-estudio img \{[^}]*object-fit:\s*contain/);
  assert.doesNotMatch(html, /\.preview-estudio img \{[^}]*object-fit:\s*cover/);

  const clip = readFileSync(new URL('../netlify/functions/estudio-clip.mjs', import.meta.url), 'utf8');
  const ia = clip.indexOf("pasos.push('ia-privada')");
  const fal = clip.indexOf("pasos.push('fal-i2v', 'fal-t2v')");
  assert.equal(ia > 0 && fal > ia, true);

  console.log('test_estudio_imagen_ia_privada: ok');
} finally {
  globalThis.fetch = originalFetch;
  for (const key of Object.keys(process.env)) {
    if (!(key in envSnap)) delete process.env[key];
  }
  Object.assign(process.env, envSnap);
}
