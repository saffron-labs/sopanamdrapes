/** Bump when public/stylist.html or public/assets/stylist.* change, so browsers fetch the new set. */
export const SAKHI_VERSION = '20261230c';

/** The saree or accessory this page is about, so Sakhi can name it: '/saree.html?id=SA00021' -> 'SA00021'. */
export function pieceInView(page, search) {
  if (page !== 'saree' && page !== 'accessory') return '';
  return /[?&]id=((?:SA|OR)\d{5})(?=&|$)/.exec(search)?.[1] || '';
}

/** URL of Sakhi's page (public/stylist.html) with the given query values. Empty values are dropped. */
export function sakhiUrl(params) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') q.set(k, String(v));
  return `stylist.html?${q}`;
}
