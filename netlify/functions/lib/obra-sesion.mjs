import {
  LIBROS,
  slugsDesdeSesionStripe,
  sesionEsCompraObra,
  pendingServicesDesdeSlugs,
} from './libros-catalog.mjs';
import { sesionPagada, sesionPendiente } from './sesion-pago.mjs';
import { emitirLicencia, enriquecerLicenciaConServicios } from './cms-license.mjs';
import { createDownloadToken } from './ecosistema-auth.mjs';

export function formatoSessionIdValido(sessionId) {
  return /^cs_(test_|live_)?[A-Za-z0-9]+$/.test(String(sessionId || '').trim());
}

export function urlsDescargaObra(slug, token) {
  const meta = LIBROS[slug];
  const base = `/.netlify/functions/download-libro?token=${encodeURIComponent(token)}&archivo=${encodeURIComponent(meta.archivo)}`;
  return {
    slug,
    titulo: meta.titulo,
    archivo: meta.archivo,
    downloadUrl: base,
    viewUrl: `${base}&inline=1`,
  };
}

export function evaluarSesionObra(session) {
  if (!session || typeof session !== 'object') {
    return { ok: false, status: 'error', error: 'Sesión de pago no válida.' };
  }
  if (session.mode !== 'payment') {
    return { ok: false, status: 'error', error: 'Esta sesión no corresponde a una compra de obra.' };
  }
  if (sesionPagada(session)) {
    if (!sesionEsCompraObra(session)) {
      return { ok: false, status: 'error', error: 'Esta sesión no corresponde a una compra de obra literaria.' };
    }
    const slugs = slugsDesdeSesionStripe(session);
    if (!slugs.length) {
      return { ok: false, status: 'error', error: 'No se pudieron identificar las obras pagadas en esta sesión.' };
    }
    return { ok: true, status: 'paid', slugs };
  }
  if (sesionPendiente(session) || session.payment_status === 'unpaid') {
    return {
      ok: false,
      status: 'pending',
      error: 'El pago aún se está confirmando. Espera unos segundos.',
    };
  }
  return { ok: false, status: 'error', error: 'La sesión de pago no es válida o no está pagada.' };
}

export async function emitirOReutilizarLicenciaObra({
  store,
  membersStore,
  session,
  slugs,
  paymentExistente = null,
}) {
  const pendingServices = pendingServicesDesdeSlugs(slugs);
  const payment = {
    ...(paymentExistente || {}),
    status: 'PAID',
    amount: session.amount_total,
    currency: (session.currency || 'mxn').toUpperCase(),
    timestamp: paymentExistente?.timestamp || Date.now(),
    provider: 'stripe',
    producto: 'ecosistema_cms_compra',
    detalle: 'obra_literaria',
    librosComprados: slugs,
    userId: session.metadata?.userId || paymentExistente?.userId || null,
    customerEmail: session.customer_details?.email || session.customer_email || paymentExistente?.customerEmail || null,
    checkoutSessionId: session.id,
    used: Boolean(paymentExistente?.used),
    issuedCode: paymentExistente?.issuedCode || null,
  };

  if (payment.issuedCode) {
    const existente = await membersStore.get(payment.issuedCode, { type: 'json' });
    if (existente) {
      const actualizado = await enriquecerLicenciaConServicios(
        membersStore,
        payment.issuedCode,
        payment,
        pendingServices,
      );
      await store.setJSON(session.id, { ...payment, used: true, issuedCode: payment.issuedCode });
      return {
        code: payment.issuedCode,
        memberRecord: actualizado || existente,
        reutilizado: true,
      };
    }
  }

  await store.setJSON(session.id, payment);
  const resultado = await emitirLicencia(store, membersStore, session.id, payment, { pendingServices });
  return {
    code: resultado.code,
    memberRecord: resultado.memberRecord,
    reutilizado: false,
  };
}

export function obrasConTokens(slugs, code, secret) {
  return slugs.map((slug) => {
    const meta = LIBROS[slug];
    const token = createDownloadToken(
      {
        sub: String(code),
        libro: slug,
        archivo: meta.archivo,
        modo: 'compra',
      },
      secret,
      1800,
    );
    return urlsDescargaObra(slug, token);
  });
}
