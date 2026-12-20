export const LIBROS = {
  'memorias-peligrosas': {
    archivo: 'Memorias_Peligrosas.pdf',
    titulo: 'Memorias Peligrosas',
  },
  'programacion-fatal': {
    archivo: 'Programacion_Fatal.pdf',
    titulo: 'Programación Fatal',
  },
  'litigio-mortal': {
    archivo: 'Litigio_Mortal.pdf',
    titulo: 'Litigio Mortal',
  },
  'busqueda-impactante': {
    archivo: 'Busqueda_Impactante.pdf',
    titulo: 'Búsqueda Impactante',
  },
  'ebook-isometricos': {
    archivo: 'EBook_ISometricos.pdf',
    titulo: 'Libro Técnico Profesional',
  },
  'poesias-del-corazon': {
    archivo: 'Poesias_del_Corazon.pdf',
    titulo: 'Poesías del Corazón',
  },
};

/** Archivos de las 6 obras: nunca deben publicarse como estáticos. */
export const ARCHIVOS_LIBROS_PRIVADOS = Object.values(LIBROS).map((meta) => meta.archivo);

export const COTIZACION_PUBLICA = 'Cotizacion_IAVIAMMusicPublicidad.pdf';

/**
 * Mapa determinista Stripe (live) → slug oficial del catálogo.
 * Fuente de verdad: price_id y product_id. metadata.obra queda como respaldo.
 */
export const STRIPE_OBRAS = [
  {
    slug: 'memorias-peligrosas',
    priceId: 'price_1UoYf8Qm8x71IzJIj4b2vxg8',
    productId: 'prod_VqF9Phjrbkpso4',
    metadataObra: ['memorias_peligrosas', 'memorias-peligrosas'],
    nombres: ['Memorias Peligrosas', 'Novela: Memorias Peligrosas'],
  },
  {
    slug: 'programacion-fatal',
    priceId: 'price_1UoYfAQm8x71IzJIFls11lqU',
    productId: 'prod_VqF96Sv8Mo287l',
    metadataObra: ['programacion_fatal', 'programacion-fatal'],
    nombres: ['Programación Fatal', 'Novela: Programación Fatal'],
  },
  {
    slug: 'litigio-mortal',
    priceId: 'price_1UoYfBQm8x71IzJIjnCxmKB0',
    productId: 'prod_VqF9GfPYuB16wd',
    metadataObra: ['litigio_mortal', 'litigio-mortal'],
    nombres: ['Litigio Mortal', 'Novela: Litigio Mortal'],
  },
  {
    slug: 'busqueda-impactante',
    priceId: 'price_1UoYfDQm8x71IzJI2FFS4Fmd',
    productId: 'prod_VqF9Y658T9IbjC',
    metadataObra: ['busqueda_impactante', 'busqueda-impactante'],
    nombres: [
      'Búsqueda Impactante',
      'Búsqueda Impactante (El cuerpo perdido)',
      'Novela: Búsqueda Impactante (El cuerpo perdido)',
    ],
  },
  {
    slug: 'ebook-isometricos',
    priceId: 'price_1UoYfFQm8x71IzJIAQlTdlCl',
    productId: 'prod_VqF9JWUMt48tdV',
    metadataObra: ['libro_tecnico_ejercicios', 'libro-tecnico-ejercicios', 'ebook-isometricos', 'ebook_isometricos'],
    nombres: [
      'Libro Técnico Profesional',
      'Ejercicios Isotónicos e Isométricos para Fortalecer tu Cuerpo en Casa',
      'Libro Técnico: Ejercicios Isotónicos e Isométricos para Fortalecer tu Cuerpo en Casa',
    ],
  },
  {
    slug: 'poesias-del-corazon',
    priceId: 'price_1UoYfHQm8x71IzJIzG6aLGzp',
    productId: 'prod_VqF9i2NW8bV106',
    metadataObra: ['poesias_del_corazon', 'poesias-del-corazon'],
    nombres: ['Poesías del Corazón', 'Libro de Poesías: Poesías del Corazón'],
  },
];

const POR_PRICE = new Map(STRIPE_OBRAS.map((obra) => [obra.priceId, obra.slug]));
const POR_PRODUCT = new Map(STRIPE_OBRAS.map((obra) => [obra.productId, obra.slug]));
const POR_METADATA = new Map();
const POR_NOMBRE = new Map();

for (const obra of STRIPE_OBRAS) {
  for (const clave of obra.metadataObra) {
    POR_METADATA.set(normalizarClave(clave), obra.slug);
  }
  POR_METADATA.set(normalizarClave(obra.slug), obra.slug);
  for (const nombre of obra.nombres) {
    POR_NOMBRE.set(normalizarNombre(nombre), obra.slug);
  }
  POR_NOMBRE.set(normalizarNombre(LIBROS[obra.slug].titulo), obra.slug);
}

function normalizarClave(valor) {
  return String(valor || '')
    .trim()
    .toLowerCase()
    .replace(/-/g, '_');
}

function normalizarNombre(valor) {
  return String(valor || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

export function libroPorSlug(slug) {
  return LIBROS[String(slug || '').trim().toLowerCase()] || null;
}

export function libroPorArchivo(archivo) {
  const nombre = String(archivo || '').trim();
  return Object.entries(LIBROS).find(([, meta]) => meta.archivo === nombre) || null;
}

export function slugDesdeTitulo(titulo) {
  const t = String(titulo || '').trim();
  const entry = Object.entries(LIBROS).find(([, meta]) => meta.titulo === t);
  if (entry) return entry[0];
  return POR_NOMBRE.get(normalizarNombre(t)) || null;
}

export function slugDesdePriceId(priceId) {
  return POR_PRICE.get(String(priceId || '').trim()) || null;
}

export function slugDesdeProductId(productId) {
  const id = typeof productId === 'object' && productId ? productId.id : productId;
  return POR_PRODUCT.get(String(id || '').trim()) || null;
}

export function slugDesdeMetadataObra(obra) {
  return POR_METADATA.get(normalizarClave(obra)) || null;
}

export function slugDesdeNombreLinea(nombre) {
  return POR_NOMBRE.get(normalizarNombre(nombre)) || slugDesdeTitulo(nombre);
}

function idDeProducto(product) {
  if (!product) return '';
  if (typeof product === 'string') return product;
  return product.id || '';
}

function slugsUnicos(lista) {
  const vistos = new Set();
  const out = [];
  for (const slug of lista) {
    if (!slug || !LIBROS[slug] || vistos.has(slug)) continue;
    vistos.add(slug);
    out.push(slug);
  }
  return out;
}

function slugsDesdeLineItems(session) {
  const items = session?.line_items?.data || [];
  const porPrice = [];
  const porProduct = [];
  const porNombre = [];

  for (const item of items) {
    const price = item?.price || {};
    const priceId = typeof price === 'string' ? price : price.id;
    const productId = typeof price === 'object' ? idDeProducto(price.product) : '';
    const slugPrice = slugDesdePriceId(priceId);
    const slugProduct = slugDesdeProductId(productId);
    if (slugPrice) porPrice.push(slugPrice);
    if (slugProduct) porProduct.push(slugProduct);

    const textos = [
      item?.description,
      typeof price === 'object' ? price.nickname : '',
      typeof price === 'object' && price.product && typeof price.product === 'object'
        ? price.product.name
        : '',
    ];
    for (const texto of textos) {
      const slugNombre = slugDesdeNombreLinea(texto);
      if (slugNombre) porNombre.push(slugNombre);
    }

    const metaPrice = typeof price === 'object' ? price.metadata || {} : {};
    const metaProduct =
      typeof price === 'object' && price.product && typeof price.product === 'object'
        ? price.product.metadata || {}
        : {};
    const slugMeta = slugDesdeMetadataObra(metaPrice.obra || metaProduct.obra);
    if (slugMeta) porNombre.push(slugMeta);
  }

  if (porPrice.length) return slugsUnicos(porPrice);
  if (porProduct.length) return slugsUnicos(porProduct);
  return slugsUnicos(porNombre);
}

function slugsDesdeMetadataSesion(session) {
  const metadata = session?.metadata || {};
  const slugs = [];
  const directo = slugDesdeMetadataObra(metadata.obra);
  if (directo) slugs.push(directo);

  const lista = String(metadata.obras || metadata.libros || '')
    .split(/[,|]/)
    .map((parte) => parte.trim())
    .filter(Boolean);
  for (const item of lista) {
    slugs.push(slugDesdeMetadataObra(item) || (LIBROS[item] ? item : null));
  }
  return slugsUnicos(slugs);
}

function slugsDesdePendingServices(pendingServices = []) {
  const slugs = [];
  for (const item of pendingServices) {
    if (item?.type !== 'libro') continue;
    const slug = item.slug || slugDesdeTitulo(item.name) || slugDesdeMetadataObra(item.slug);
    if (slug) slugs.push(slug);
  }
  return slugsUnicos(slugs);
}

/**
 * Identifica obras compradas. Prioriza price.id y price.product.
 * metadata.obra, pendingServices y nombres de línea son respaldo.
 * Nunca lee parámetros de URL.
 */
export function slugsDesdeSesionStripe(session, pendingServices = []) {
  const desdeLineas = slugsDesdeLineItems(session);
  if (desdeLineas.length) return desdeLineas;

  const desdeMetadata = slugsDesdeMetadataSesion(session);
  if (desdeMetadata.length) return desdeMetadata;

  const desdePending = slugsDesdePendingServices(pendingServices);
  if (desdePending.length) return desdePending;

  return [];
}

export function sesionEsCompraObra(session, pendingServices = []) {
  const metadata = session?.metadata || {};
  if (metadata.producto === 'obra') return true;
  if (metadata.detalle === 'obra_literaria') return true;
  if (slugsDesdeSesionStripe(session, pendingServices).length) return true;
  return false;
}

export function pendingServicesDesdeSlugs(slugs = []) {
  return slugsUnicos(slugs).map((slug) => ({
    type: 'libro',
    slug,
    name: LIBROS[slug].titulo,
  }));
}
