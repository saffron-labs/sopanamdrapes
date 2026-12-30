import { BRIDAL_FULL, OPTS, ORN, SAREES, saree, soldOut } from '../data/catalog';

/** Accessory tabs in the Styling Room: [key, label, slots]. */
export const TABS = [
  ['necklace', 'Necklaces', ['necklace']],
  ['bangles', 'Bangles', ['bangles']],
  ['earrings', 'Earrings', ['earrings']],
  ['ring', 'Rings', ['ring']],
  ['more', 'More', ['anklet', 'bracelet', 'waistband']],
];

/** True when two slot -> ornament selections hold the same pieces. */
export const sameSel = (a, b) => {
  const norm = (o) => JSON.stringify(Object.entries(o || {}).filter(([, v]) => v).sort());
  return norm(a) === norm(b);
};

/** Starting look from the URL: ?style=SA00002&sel=OR00003,OR00005 */
export function lookFromUrl(params) {
  const style = params.get('style');
  const s = saree(style) || SAREES[0];
  let sel = { ...s.combo };
  const selParam = params.get('sel');
  if (style && saree(style) && selParam !== null) {
    sel = {};
    selParam.split(',').forEach((id) => {
      if (ORN[id]) sel[ORN[id].slot] = id;
    });
  }
  return { cur: s.id, sel };
}

/** A plain pairing for a saree the owner hasn't set accessories for: the first piece in stock of each main type. */
const housePairing = () =>
  Object.fromEntries(['necklace', 'bangles', 'earrings'].map((slot) => [slot, OPTS[slot]?.find((id) => !soldOut(ORN[id]))]).filter(([, id]) => id));

/** The three suggested looks for a saree: [key, name, description, selection, photo]. Anything the owner set in the admin replaces that look's accessories and/or photo. */
export function roomLooks(s, styleLooks) {
  return [
    ['default', 'Classic pairing', 'Chosen for this saree', Object.keys(s.combo).length ? s.combo : housePairing()],
    ['light', 'Light touch', 'Earrings only', { earrings: s.combo.earrings || 'OR00009' }],
    ['bridal', 'Full bridal', 'Necklace to waistband', BRIDAL_FULL],
  ].map(([k, name, desc, builtIn]) => {
    const set = styleLooks[s.id]?.[k];
    const picked = {};
    (set?.ornaments || []).forEach((id) => ORN[id] && (picked[ORN[id].slot] = id));
    return [k, name, desc, Object.keys(picked).length ? picked : builtIn, set?.photo];
  });
}
