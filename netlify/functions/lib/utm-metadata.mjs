/** Captura y sanitiza UTM de checkout para metadata de Stripe. */

export const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'];

export function sanitizarUtmValor(value) {
  const raw = String(value || '').trim().slice(0, 120);
  if (!raw) return '';
  return raw.replace(/[^\w.\-+ :/@]/g, '').slice(0, 80);
}

export function extraerUtm(source = {}) {
  const bag = source && typeof source === 'object' ? source : {};
  const nested = bag.utm && typeof bag.utm === 'object' ? bag.utm : {};
  const out = {};
  for (const key of UTM_KEYS) {
    const short = key.replace(/^utm_/, '');
    const value = sanitizarUtmValor(bag[key] ?? nested[key] ?? nested[short] ?? '');
    if (value) out[key] = value;
  }
  return out;
}

export function fusionarUtmEnMetadata(metadata = {}, source = {}) {
  return { ...metadata, ...extraerUtm(source), ...extraerUtm(metadata) };
}
