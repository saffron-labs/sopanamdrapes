import { ORN, saree } from '../data/catalog.js';
import { inr } from './format.js';
import { lookTotals } from './looks.js';
import { readJson, writeJson } from './storage.js';

/** Looks saved in the Styling Room or with Sakhi (public/assets/stylist.js reads and writes the same list and keys). */
const KEY = 'sd-sakhi-saved';

export const lookKey = (sid, sel) => `${sid}:${Object.values(sel || {}).filter(Boolean).sort().join(',')}`;
export const readSavedLooks = () => readJson(KEY, []).filter((l) => saree(l.sid));
export const isLookSaved = (sid, sel) => readJson(KEY, []).some((l) => l.key === lookKey(sid, sel));

/** Saves this look, or takes it off the list. Resolves to true when it is now saved. */
export function toggleSavedLook(s, sel) {
  const key = lookKey(s.id, sel);
  const list = readJson(KEY, []);
  if (list.some((l) => l.key === key)) {
    writeJson(KEY, list.filter((l) => l.key !== key));
    return false;
  }
  const t = lookTotals(s, sel);
  writeJson(KEY, [{ key, sid: s.id, title: `${s.name}, ${s.tone}`, total: t.total, n: t.ids.length + 1, sel: { ...sel } }, ...list]);
  return true;
}

/** Opens WhatsApp with the look written out, so the shopper picks who gets it: family, a friend or themselves. */
export function shareLook(s, sel) {
  const t = lookTotals(s, sel);
  const url = new URL('styling-room.html', document.baseURI);
  url.searchParams.set('style', s.id);
  url.searchParams.set('sel', t.ids.join(','));
  const text = [
    'My look from Sopanam Drapes:',
    `${s.name}${s.tone ? `, ${s.tone}` : ''} (${inr(s.eff)})`,
    ...t.ids.map((id) => `+ ${ORN[id].name} (${inr(ORN[id].eff)})`),
    `Full look: ${inr(t.total)}`,
    url.href,
  ].join('\n');
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
}
