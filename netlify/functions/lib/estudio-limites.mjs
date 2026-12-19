/** Límites honestos de Video Diamante y del Estudio VIAM Creativo. */

export const LIMITES_VIDEO = {
  free: { minSeg: 5, maxSeg: 8, maxImg: 3, maxVid: 1, maxDia: 3, etiqueta: 'Gratuito' },
  premium: { minSeg: 5, maxSeg: 3600, maxImg: 30, maxVid: 99, maxDia: 10, etiqueta: 'Premium' },
  propietario: {
    minSeg: 5,
    maxSeg: 86400,
    maxImg: 9999,
    maxVid: 9999,
    maxDia: Number.POSITIVE_INFINITY,
    etiqueta: 'Propietario',
  },
};

export const LIMITES_VOZ = {
  free: { maxSeg: 8, maxDia: 3 },
  premium: { maxSeg: 240, maxDia: 20 },
  /** Solo propietario: sin tope de duración ni diario (el speech completo se respeta). */
  propietario: { maxSeg: Number.POSITIVE_INFINITY, maxDia: Number.POSITIVE_INFINITY },
};

export const LIMITES_CLIP = {
  free: { minSeg: 5, maxSeg: 8, maxDia: 1 },
  premium: { minSeg: 5, maxSeg: 12, maxDia: 5 },
  propietario: { minSeg: 5, maxSeg: 60, maxDia: Number.POSITIVE_INFINITY },
};

export const LIMITES_MOVIMIENTO = {
  free: 5,
  premium: 30,
  propietario: Number.POSITIVE_INFINITY,
};

export const PALABRAS_POR_SEGUNDO = 2.4;
export const HOLGURA_MIN_SEG = 0.2;
export const HOLGURA_MAX_SEG = 0.35;

/** Propietario del ecosistema (código owner / permanent), no Premium de pago. */
export function esPropietarioPayload(payload) {
  if (!payload || typeof payload !== 'object') return false;
  if (payload.permanent === true) return true;
  if (payload.plan === 'propietario') return true;
  if (payload.tier === 'owner') return true;
  return false;
}

export function esPremiumPayload(payload) {
  if (esPropietarioPayload(payload)) return true;
  return payload?.tier === 'premium' || payload?.plan === 'premium';
}

export function planDesdePayload(payload) {
  if (esPropietarioPayload(payload)) return 'propietario';
  if (esPremiumPayload(payload)) return 'premium';
  return 'free';
}

export function limitesVideoPara(payload) {
  const plan = typeof payload === 'string' ? payload : planDesdePayload(payload);
  if (plan === 'propietario') return LIMITES_VIDEO.propietario;
  if (plan === 'premium') return LIMITES_VIDEO.premium;
  return LIMITES_VIDEO.free;
}

export function limitesVozPara(payload) {
  if (esPropietarioPayload(payload)) return LIMITES_VOZ.propietario;
  return esPremiumPayload(payload) ? LIMITES_VOZ.premium : LIMITES_VOZ.free;
}

export function limitesClipPara(payload) {
  if (esPropietarioPayload(payload)) return LIMITES_CLIP.propietario;
  return esPremiumPayload(payload) ? LIMITES_CLIP.premium : LIMITES_CLIP.free;
}

export function limitesDiscursoPara(payload) {
  const video = limitesVideoPara(payload);
  return { minSeg: video.minSeg, maxSeg: video.maxSeg };
}

export function clamp(n, min, max) {
  const x = Number(n);
  if (!Number.isFinite(x)) return min;
  const techo = Number.isFinite(max) ? max : x;
  return Math.max(min, Math.min(techo, Math.round(x)));
}

export function contarEscenasLineaTiempo(lineaTiempo) {
  const lista = Array.isArray(lineaTiempo) ? lineaTiempo : [];
  let imagenes = 0;
  let videos = 0;
  for (const item of lista) {
    if (!item || typeof item !== 'object') continue;
    if (item.tipo === 'video') videos += 1;
    else imagenes += 1;
  }
  return { imagenes, videos, total: imagenes + videos };
}

export function validarDuracionPlan(duracionSeg, payload) {
  const lim = limitesVideoPara(payload);
  const dur = Number(duracionSeg);
  if (!Number.isFinite(dur) || dur <= 0) {
    return { ok: false, error: 'No se pudo medir la duración del audio.' };
  }
  if (dur + HOLGURA_MIN_SEG < lim.minSeg) {
    return {
      ok: false,
      error: `El audio dura ${dur.toFixed(1)} s. El mínimo de Video Diamante es ${lim.minSeg} s.`,
    };
  }
  if (Number.isFinite(lim.maxSeg) && dur - HOLGURA_MAX_SEG > lim.maxSeg) {
    if (planDesdePayload(typeof payload === 'string' ? { plan: payload } : payload) === 'free') {
      return {
        ok: false,
        error: `El plan gratuito arma un video de ${lim.minSeg} a ${lim.maxSeg} s de alta calidad. Premium desbloquea videos de hasta 1 hora.`,
        upgrade: true,
      };
    }
    return {
      ok: false,
      error: `El audio supera el máximo de ${lim.etiqueta} (${lim.maxSeg} s).`,
    };
  }
  return { ok: true, limites: lim };
}

export function validarEscenasPlan(lineaTiempo, payload) {
  const lim = limitesVideoPara(payload);
  const conteo = contarEscenasLineaTiempo(lineaTiempo);
  if (conteo.imagenes > lim.maxImg) {
    return {
      ok: false,
      error: `Máximo ${lim.maxImg} imágenes en plan ${lim.etiqueta}. Premium sube a ${LIMITES_VIDEO.premium.maxImg}.`,
      upgrade: planDesdePayload(typeof payload === 'string' ? { plan: payload } : payload) === 'free',
    };
  }
  if (conteo.videos > lim.maxVid) {
    return {
      ok: false,
      error: `Máximo ${lim.maxVid} video${lim.maxVid === 1 ? '' : 's'} en plan ${lim.etiqueta}. Premium permite escenas múltiples con más clips.`,
      upgrade: planDesdePayload(typeof payload === 'string' ? { plan: payload } : payload) === 'free',
    };
  }
  return { ok: true, limites: lim, conteo };
}

export function aplicarPlanConfiable(body, payload) {
  const plan = planDesdePayload(payload);
  const next = body && typeof body === 'object' ? { ...body } : {};
  next.plan = plan;
  next.es_propietario = plan === 'propietario';
  next.es_premium = plan === 'premium' || plan === 'propietario';
  if (plan === 'free') next.sin_marca_agua = false;
  return next;
}

export function validarInicioRender(body, payload) {
  const planBody = aplicarPlanConfiable(body, payload);
  const escenas = validarEscenasPlan(planBody.linea_tiempo, payload);
  if (!escenas.ok) return { ...escenas, body: planBody };
  return { ok: true, body: planBody, limites: escenas.limites };
}

export function recortarTextoParaVoz(texto, maxSeg) {
  const limpio = String(texto || '').replace(/\s+/g, ' ').trim();
  const palabras = limpio ? limpio.split(' ') : [];
  // Propietario / sin tope: no recortar ni condensar.
  if (!Number.isFinite(Number(maxSeg)) || Number(maxSeg) <= 0) {
    return { texto: limpio, recortado: false, palabras: palabras.length };
  }
  const piso = Number(maxSeg) <= 8 ? 8 : 18;
  const maxPalabras = Math.max(piso, Math.round(Number(maxSeg) * PALABRAS_POR_SEGUNDO));
  if (palabras.length <= maxPalabras) {
    return { texto: limpio, recortado: false, palabras: palabras.length };
  }
  return {
    texto: `${palabras.slice(0, maxPalabras).join(' ')}.`,
    recortado: true,
    palabras: maxPalabras,
  };
}

export function partirTexto(texto, maxChars = 420) {
  const t = String(texto || '').trim();
  if (t.length <= maxChars) return t ? [t] : [];
  const partes = [];
  const oraciones = t.split(/(?<=[.!?…])\s+/);
  let actual = '';
  for (const ora of oraciones) {
    if (!ora) continue;
    if (ora.length > maxChars) {
      if (actual) {
        partes.push(actual.trim());
        actual = '';
      }
      for (let i = 0; i < ora.length; i += maxChars) {
        partes.push(ora.slice(i, i + maxChars).trim());
      }
      continue;
    }
    if (`${actual} ${ora}`.trim().length > maxChars) {
      if (actual) partes.push(actual.trim());
      actual = ora;
    } else {
      actual = `${actual} ${ora}`.trim();
    }
  }
  if (actual) partes.push(actual.trim());
  return partes.filter(Boolean);
}
