import { ORN, RULES } from '../data/catalog.js';

/**
 * Price a saree with a slot -> ornament id selection.
 * From RULES.bundleMinPieces ornaments, RULES.bundlePercent comes off the ornaments (Store settings in the admin).
 */
export function lookTotals(s, sel) {
  const ids = Object.values(sel || {}).filter((id) => ORN[id]);
  const sum = ids.reduce((total, id) => total + ORN[id].eff, 0);
  const save = ids.length >= RULES.bundleMinPieces ? Math.round((sum * RULES.bundlePercent) / 100) : 0;
  return { ids, sum, save, total: (s ? s.eff : 0) + sum - save };
}

/** Everything the shopper saves on a look: the 10% look saving plus each item's own discount. */
export function lookSaving(s, totals) {
  const mrpSave = s.mrp - s.eff + totals.ids.reduce((total, id) => total + Math.max(0, ORN[id].mrp - ORN[id].eff), 0);
  return totals.save + mrpSave;
}

/** Bag line for a whole look. `oids` is what checkout sends to the server; `names` and `total` are for display. */
export function lookItem(s, sel) {
  const t = lookTotals(s, sel);
  return { sid: s.id, oids: t.ids, names: t.ids.map((id) => ORN[id].name), total: t.total };
}
