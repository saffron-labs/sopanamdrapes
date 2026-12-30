import { ORN, saree } from '../data/catalog.js';
import { lookItem } from './looks.js';

/**
 * The saved bag at today's names and prices. A bag can wait in the browser for weeks, and checkout charges the
 * price in the admin, so the drawer must show the same one. Resolves to { bag, gone }: `gone` names what left the shop.
 */
export function freshBag(items) {
  const gone = [];
  const bag = [];
  let byName;
  for (const b of Array.isArray(items) ? items : []) {
    if (b?.kind === 'orn') {
      const o = ORN[b.oid];
      if (o) bag.push({ ...b, names: [o.name], total: o.eff });
      else gone.push(b.names?.[0] || 'An accessory');
      continue;
    }
    const s = saree(b?.sid);
    if (!s) {
      gone.push('A saree');
      continue;
    }
    byName ??= Object.fromEntries(Object.values(ORN).map((o) => [o.name, o.id]));
    const ids = Array.isArray(b.oids) ? b.oids : (b.names || []).map((n) => byName[n]);
    const kept = ids.filter((id) => ORN[id]);
    if (kept.length < ids.length) gone.push(`An accessory of ${s.name}`);
    bag.push({ ...b, ...lookItem(s, kept) });
  }
  return { bag, gone };
}
