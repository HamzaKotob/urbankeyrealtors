import type { Property, Settings } from './types';

/** The listing's reference: the agency's own code if set, otherwise the padded id. */
export function refLabel(p: { id: number; ref_code?: string | null }) {
  return p.ref_code?.trim() || `#${String(p.id).padStart(4, '0')}`;
}

export function money(n: number, s: Settings) {
  return `${s.currency_symbol || '$'}${Math.round(n).toLocaleString('en-US')}`;
}

export function priceLabel(p: Property, s: Settings) {
  const base = money(p.price, s);
  if (p.purpose === 'rent') return `${base}${p.rent_term === 'yearly' ? ' / year' : ' / month'}`;
  return base;
}

export function statusLabel(p: Property) {
  if (p.purpose === 'rent') return `For rent · ${p.rent_term === 'yearly' ? 'Yearly' : 'Monthly'}`;
  return p.status === 'offplan' ? 'For sale · Off-plan' : 'For sale · Ready';
}

export function locationLabel(p: Property) {
  return [p.neighborhood, p.city_name, p.country_name].filter(Boolean).join(', ');
}

export function imageUrl(src: string) {
  if (!src) return '/img/placeholder.svg';
  if (/^https?:\/\//.test(src) || src.startsWith('/')) return src;
  return `/media/${src}`;
}

export function paragraphs(text: string) {
  return text.split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean);
}

export function lines(text: string) {
  return text.split('\n').map((t) => t.trim()).filter(Boolean);
}

export function waLink(number: string, text?: string) {
  const n = (number || '').replace(/[^\d]/g, '');
  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

export function telLink(number: string) {
  return `tel:${(number || '').replace(/[^\d+]/g, '')}`;
}
