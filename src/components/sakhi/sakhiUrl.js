/** Bump when public/stylist.html or public/assets/stylist.* change, so browsers fetch the new set. */
export const SAKHI_VERSION = '20261114h';

/** URL of Sakhi's page (public/stylist.html) with the given query values. Empty values are dropped. */
export function sakhiUrl(params) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') q.set(k, String(v));
  return `stylist.html?${q}`;
}
