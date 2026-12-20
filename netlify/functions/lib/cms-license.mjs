/** Emisión de licencias CMS-XXXXXX a partir de un pago Stripe confirmado. */

import {
  slugDesdeTitulo,
  slugsDesdeSesionStripe,
  pendingServicesDesdeSlugs,
} from './libros-catalog.mjs';

export const PRODUCTOS_VIDEO_DIAMANTE = new Set(['video_diamante_premium']);
export const MONTOS_VIDEO_DIAMANTE = new Set([30000, 300000]);

const TITULO_LIBRO_SLUG = {
  'Memorias Peligrosas': 'memorias-peligrosas',
  'Programación Fatal': 'programacion-fatal',
  'Litigio Mortal': 'litigio-mortal',
  'Búsqueda Impactante (El cuerpo perdido)': 'busqueda-impactante',
  'Libro Técnico Profesional': 'ebook-isometricos',
  'Ejercicios Isotónicos e Isométricos para Fortalecer tu Cuerpo en Casa': 'ebook-isometricos',
  'Poesías del Corazón': 'poesias-del-corazon',
};

export function slugDesdeTituloLibro(titulo) {
  return TITULO_LIBRO_SLUG[String(titulo || '').trim()] || slugDesdeTitulo(titulo);
}

export function duracionDias(plan, producto, entitlements = []) {
  if (plan === 'anual') return 365;
  if (plan === 'mensual') return 30;
  if (entitlements.includes('ecosistema_cms_compra') && !entitlements.includes('sincronia_nexus')) {
    return 3650;
  }
  if (producto === 'sincronia_nexus') return plan === 'anual' ? 365 : 30;
  if (producto === 'video_diamante_premium') return 30;
  return 30;
}

export function esCompraObra(payment = {}) {
  return (
    payment.producto === 'obra' ||
    payment.detalle === 'obra_literaria' ||
    (Array.isArray(payment.librosComprados) && payment.librosComprados.length > 0)
  );
}

export function construirEntitlements(payment, pendingServices = []) {
  const entitlements = new Set();
  const librosComprados = new Set();
  let nexusPlan = payment.plan || null;

  const producto = payment.producto || 'ecosistema_cms_compra';
  if (producto === 'sincronia_nexus') entitlements.add('sincronia_nexus');
  if (producto === 'ecosistema_cms_compra' || producto === 'obra') {
    entitlements.add('ecosistema_cms_compra');
  }
  if (producto === 'video_diamante_premium') entitlements.add('video_diamante_premium');

  if (payment.detalle === 'obra_literaria' || producto === 'obra') {
    entitlements.add('ecosistema_cms_compra');
  }
  if (payment.detalle === 'consulta_cms') entitlements.add('consulta_cms');
  if (payment.detalle === 'sincronia_nexus_mixto') {
    entitlements.add('sincronia_nexus');
    entitlements.add('ecosistema_cms_compra');
  }
  if (payment.detalle === 'cms_general') entitlements.add('ecosistema_cms_compra');

  for (const slug of payment.librosComprados || []) {
    if (slug) {
      librosComprados.add(slug);
      entitlements.add('ecosistema_cms_compra');
    }
  }

  for (const item of pendingServices) {
    if (item?.type === 'membresia') {
      entitlements.add('sincronia_nexus');
      nexusPlan = item.name === 'Anual' ? 'anual' : 'mensual';
    }
    if (item?.type === 'consulta') entitlements.add('consulta_cms');
    if (item?.type === 'libro') {
      entitlements.add('ecosistema_cms_compra');
      const slug = item.slug || slugDesdeTituloLibro(item.name);
      if (slug) librosComprados.add(slug);
    }
  }

  return {
    entitlements: [...entitlements],
    librosComprados: [...librosComprados],
    nexusPlan,
  };
}

export function generarCodigoCms() {
  return 'CMS-' + Math.random().toString(36).substring(2, 8).toUpperCase();
}

function librosParaRegistro(payment, librosComprados) {
  if (librosComprados.length) return librosComprados;
  // Compra de obra sin slugs identificados: lista vacía, nunca null (null abriría las 6).
  if (esCompraObra(payment)) return [];
  return null;
}

export async function emitirLicencia(store, membersStore, transactionId, payment, context = {}) {
  const { pendingServices = [] } = context;
  const productoBase = payment.producto === 'obra'
    ? 'ecosistema_cms_compra'
    : (payment.producto || 'ecosistema_cms_compra');
  const { entitlements, librosComprados, nexusPlan } = construirEntitlements(payment, pendingServices);
  const plan = nexusPlan || payment.plan || null;
  const productoPrincipal = entitlements.includes('sincronia_nexus')
    ? 'sincronia_nexus'
    : productoBase;
  const generatedCode = generarCodigoCms();
  const durationDays = duracionDias(plan, productoPrincipal, entitlements);
  const detalle = payment.detalle || (esCompraObra(payment) ? 'obra_literaria' : null);

  const memberRecord = {
    startDate: Date.now(),
    durationDays,
    producto: productoPrincipal,
    plan,
    entitlements,
    librosComprados: librosParaRegistro({ ...payment, detalle }, librosComprados),
    detalle,
    transactionId: transactionId.trim(),
    customerEmail: payment.customerEmail || null,
    usage: {},
  };

  await membersStore.setJSON(generatedCode, memberRecord);

  payment.used = true;
  payment.issuedCode = generatedCode;
  payment.producto = payment.producto === 'obra' ? 'ecosistema_cms_compra' : payment.producto;
  payment.detalle = detalle;
  payment.librosComprados = memberRecord.librosComprados;
  await store.setJSON(transactionId.trim(), payment);

  return {
    success: true,
    code: generatedCode,
    memberRecord,
    producto: productoPrincipal,
    plan,
    durationDays,
    entitlements,
    tieneNexus: entitlements.includes('sincronia_nexus'),
    tieneLibros: entitlements.includes('ecosistema_cms_compra'),
    esVideoDiamante: PRODUCTOS_VIDEO_DIAMANTE.has(productoBase),
    customerEmail: payment.customerEmail || null,
    guest: !payment.userId,
    librosComprados: memberRecord.librosComprados,
  };
}

export async function enriquecerLicenciaConServicios(membersStore, code, payment, pendingServices = []) {
  if (!code) return null;
  const existente = await membersStore.get(code, { type: 'json' });
  if (!existente) return null;

  const servicios = pendingServices?.length
    ? pendingServices
    : pendingServicesDesdeSlugs(payment.librosComprados || []);
  if (!servicios.length && !esCompraObra(payment) && !esCompraObra(existente)) {
    return existente;
  }

  const merged = construirEntitlements(
    { ...payment, plan: existente.plan || payment.plan },
    servicios,
  );
  const librosPrevios = Array.isArray(existente.librosComprados) ? existente.librosComprados : [];
  const libros = new Set([...librosPrevios, ...merged.librosComprados]);
  const entitlements = new Set([...(existente.entitlements || []), ...merged.entitlements]);
  const compraObra = esCompraObra(payment) || esCompraObra(existente) || merged.librosComprados.length > 0;
  const actualizado = {
    ...existente,
    entitlements: [...entitlements],
    librosComprados: libros.size ? [...libros] : (compraObra ? [] : existente.librosComprados || null),
    plan: merged.nexusPlan || existente.plan,
    detalle: existente.detalle || payment.detalle || (compraObra ? 'obra_literaria' : existente.detalle),
    customerEmail: existente.customerEmail || payment.customerEmail || null,
  };
  await membersStore.setJSON(code, actualizado);
  return actualizado;
}

export function contextoLicenciaDesdeSesion(session, pendingServices = []) {
  const slugs = slugsDesdeSesionStripe(session, pendingServices);
  const servicios = pendingServices?.length ? pendingServices : pendingServicesDesdeSlugs(slugs);
  return { slugs, pendingServices: servicios };
}
