import { getStore } from '@netlify/blobs';
import Stripe from 'stripe';
import { getSessionSecret } from './lib/ecosistema-auth.mjs';
import { corsPreflight, jsonResponse } from './lib/railway-guard.mjs';
import {
  formatoSessionIdValido,
  evaluarSesionObra,
  emitirOReutilizarLicenciaObra,
  obrasConTokens,
} from './lib/obra-sesion.mjs';
import { syncEntitlementsFromMember } from './lib/entitlements-db.mjs';

function stripeSecretKey() {
  try {
    if (typeof Netlify !== 'undefined' && Netlify.env?.get) {
      const v = Netlify.env.get('STRIPE_SECRET_KEY');
      if (v) return String(v).trim();
    }
  } catch {
    /* ignore */
  }
  return String(process.env.STRIPE_SECRET_KEY || '').trim();
}

function openBlobStore(name) {
  const siteID = process.env.SITE_ID || process.env.NETLIFY_SITE_ID || process.env.NETLIFY_SITE_ID_CMS;
  const token = process.env.NETLIFY_AUTH_TOKEN || process.env.NETLIFY_BLOB_READ_WRITE_TOKEN;
  if (siteID && token) {
    return getStore(name, { siteID, token });
  }
  return getStore(name);
}

export default async (req) => {
  const preflight = corsPreflight(req);
  if (preflight) return preflight;

  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const sessionId = String(body.session_id || '').trim();
    if (!formatoSessionIdValido(sessionId)) {
      return jsonResponse({ ok: false, status: 'error', error: 'Identificador de sesión no válido.' }, 400);
    }

    const stripeSecret = stripeSecretKey();
    if (!stripeSecret) {
      return jsonResponse({ ok: false, status: 'error', error: 'Stripe no está configurado.' }, 503);
    }

    const secret = getSessionSecret();
    if (!secret) {
      return jsonResponse({ ok: false, status: 'error', error: 'Servicio no configurado.' }, 503);
    }

    const stripe = new Stripe(stripeSecret);
    let session;
    try {
      session = await stripe.checkout.sessions.retrieve(sessionId, {
        expand: ['line_items.data.price'],
      });
    } catch (err) {
      const msg = err?.message || String(err);
      if (/no such checkout/i.test(msg)) {
        return jsonResponse({ ok: false, status: 'error', error: 'No se encontró esa sesión de pago.' }, 404);
      }
      console.error('obra-descarga-sesion retrieve:', msg);
      return jsonResponse({ ok: false, status: 'error', error: 'No se pudo consultar Stripe.' }, 502);
    }

    const evaluacion = evaluarSesionObra(session);
    if (evaluacion.status === 'pending') {
      return jsonResponse({
        ok: false,
        status: 'pending',
        error: evaluacion.error,
      }, 202);
    }
    if (!evaluacion.ok) {
      return jsonResponse({
        ok: false,
        status: 'error',
        error: evaluacion.error,
      }, 400);
    }

    let store;
    let membersStore;
    try {
      store = openBlobStore('nexus-payments');
      membersStore = openBlobStore('nexus-members');
    } catch (blobErr) {
      console.error('obra-descarga-sesion blobs:', blobErr);
      return jsonResponse({ ok: false, status: 'error', error: 'Almacén de licencias no disponible.' }, 503);
    }

    const paymentExistente = await store.get(sessionId, { type: 'json' });
    const licencia = await emitirOReutilizarLicenciaObra({
      store,
      membersStore,
      session,
      slugs: evaluacion.slugs,
      paymentExistente,
    });

    if (licencia.memberRecord) {
      await syncEntitlementsFromMember(licencia.code, licencia.memberRecord, {
        userId: session.metadata?.userId || null,
        stripeSessionId: sessionId,
      });
    }

    return jsonResponse({
      ok: true,
      code: licencia.code,
      obras: obrasConTokens(evaluacion.slugs, licencia.code, secret),
    });
  } catch (err) {
    console.error('obra-descarga-sesion:', err);
    return jsonResponse({ ok: false, status: 'error', error: 'No se pudo preparar la descarga.' }, 500);
  }
};
