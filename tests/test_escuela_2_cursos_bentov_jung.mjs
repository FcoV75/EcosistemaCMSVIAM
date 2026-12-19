import assert from 'node:assert/strict'
import fs from 'node:fs'

const catalog = fs.readFileSync('contacneed/src/lib/cursos-educativos.ts', 'utf8')
for (const slug of ['la-sintonizacion-que-permite', 'el-mensaje-que-no-se-repite']) {
  assert.match(catalog, new RegExp(`slug: '${slug}'`))
}
assert.match(catalog, /La sintonización que permite/)
assert.match(catalog, /El mensaje que no se repite/)
assert.match(catalog, /Itzhak Bentov/)
assert.match(catalog, /Carl Jung/)

const bundled = fs.readFileSync('contacneed/src/server/cursos-bundled.ts', 'utf8')
assert.match(bundled, /la-sintonizacion-que-permite/)
assert.match(bundled, /el-mensaje-que-no-se-repite/)
assert.match(bundled, /paquete-recuperacion-sintoniza-b7n4k2w8/)
assert.match(bundled, /paquete-recuperacion-mensaje-j3p8t5q1/)

for (const [slug, zip, needles] of [
  [
    'la-sintonizacion-que-permite',
    'paquete-recuperacion-sintoniza-b7n4k2w8.zip',
    ['Itzhak Bentov', 'sintonización silenciosa', 'permiso resonante', 'acción sin resistencia', 'Etapa 8'],
  ],
  [
    'el-mensaje-que-no-se-repite',
    'paquete-recuperacion-mensaje-j3p8t5q1.zip',
    ['Carl Jung', 'sincronicidad', 'Unus Mundus', 'libre albedrío', 'Etapa 8'],
  ],
]) {
  const base = 'contacneed'
  assert.ok(fs.existsSync(`${base}/content/cursos/${slug}/index.html`))
  assert.ok(fs.existsSync(`${base}/content/cursos/${slug}/slides.js`))
  assert.ok(fs.existsSync(`${base}/content/cursos/${slug}/diapositivas.html`))
  assert.ok(fs.existsSync(`${base}/content/cursos/${slug}/guia-docente.md`))
  assert.ok(fs.existsSync(`${base}/public/cursos-assets/${slug}/${zip}`))
  const lecciones = fs.readFileSync(`${base}/content/cursos/${slug}/index.html`, 'utf8')
  const slides = fs.readFileSync(`${base}/content/cursos/${slug}/slides.js`, 'utf8')
  assert.match(slides, /window\.CURSO_SLIDES/)
  assert.match(slides, /Etapa 8/)
  assert.match(lecciones, /al lado/)
  assert.doesNotMatch(lecciones, /transcripción literal/)
  assert.doesNotMatch(lecciones, /Zac Bentov|Isaac Bentov|Bentof|Bentop|Kentov/)
  for (const needle of needles) {
    assert.match(lecciones, new RegExp(needle))
  }
}

const sintoniza = fs.readFileSync(
  'contacneed/content/cursos/la-sintonizacion-que-permite/index.html',
  'utf8',
)
assert.match(sintoniza, /youtu\.be\/QqxO49z6L40/)
assert.match(sintoniza, /dos minutos/)
assert.match(sintoniza, /tres saboteadores|Los tres saboteadores/)

const mensaje = fs.readFileSync(
  'contacneed/content/cursos/el-mensaje-que-no-se-repite/index.html',
  'utf8',
)
assert.match(mensaje, /youtu\.be\/Tu-wcbVvT5Q/)
assert.match(mensaje, /cuatro señales|Cuatro señales/)
assert.match(mensaje, /inconsciente colectivo/)

const support = fs.readFileSync('contacneed/src/server/support.functions.ts', 'utf8')
assert.match(support, /La sintonización que permite/)
assert.match(support, /El mensaje que no se repite/)

const informes = fs.readFileSync('contacneed/src/lib/informes-escuela.ts', 'utf8')
assert.match(informes, /bentov/)
assert.match(informes, /sincronicidad/)

const escuelaRoute = fs.readFileSync('contacneed/src/routes/escuela.tsx', 'utf8')
assert.match(escuelaRoute, /Outlet/)
assert.match(escuelaRoute, /isChildRoute/)
assert.match(escuelaRoute, /pathname\.startsWith\('\/escuela\/'\)/)

console.log('test_escuela_2_cursos_bentov_jung: ok')
