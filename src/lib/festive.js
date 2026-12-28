import { SAREES, ORN } from '../data/catalog';
import { SITE_STATE, activeFestival as currentFestival } from '../data/site';

export { currentFestival };

// ───────────── Festivals (admin → Site content → Festivals & offers) ─────────────
// A festival runs on its own dates (India time). It can colour the announcement bar and offer tags, hang a marigold
// thoranam under the menu, show a pop-up, and take a festive discount off prices.
// The discount itself is applied by the server (GET /api/v1/catalog and checkout); the shop only shows it.

/** The festive sale the shop shows. Filled from the catalogue API; in a draft preview, from the draft. */
export const SALE = { current: null };

/** @param {any} sale  `sale` from GET /api/v1/catalog */
export function setLiveSale(sale) {
  SALE.current = sale && sale.percent > 0 ? { label: sale.label || sale.name || 'Festive offer', percent: sale.percent, endsOn: sale.endsOn } : null;
}

/**
 * Draft preview only: shows the previewed festival's discount on the prices, as the server will once it is
 * published and its dates begin. Display only; checkout always re-prices on the server.
 */
export function previewSale() {
  if (!SITE_STATE.preview) return;
  const f = currentFestival();
  const rule = f?.sale;
  if (!rule || rule.percent <= 0) return;
  const off = (mrp) => mrp - Math.round((mrp * rule.percent) / 100);
  const covers = (s) => rule.appliesTo !== 'accessories' && (!rule.worlds.length || s.worlds.some((w) => rule.worlds.map((r) => (r === 'celebrations' ? 'festive' : r)).includes(w === 'parties' ? 'occasions' : w)));
  for (const s of SAREES) {
    if (covers(s) && off(s.mrp) < s.eff) Object.assign(s, { eff: off(s.mrp), disc: rule.percent, fest: true });
  }
  if (rule.appliesTo !== 'sarees') {
    for (const o of Object.values(ORN)) if (off(o.mrp) < o.eff) Object.assign(o, { eff: off(o.mrp), fest: true });
  }
  SALE.current = { label: rule.label || f.name, percent: rule.percent, endsOn: f.end };
}

/** Badge text for a product: "Onam offer · 20% off", or "20% off" for its own discount. */
export function offText(item) {
  const pct = item.mrp > item.eff ? Math.round((1 - item.eff / item.mrp) * 100) : 0;
  if (!pct) return '';
  return item.fest && SALE.current ? `${SALE.current.label} · ${pct}% off` : `${pct}% off`;
}
