import { effectivePrice, type PricedProduct } from './pricing';
import { activeFestival, indiaToday, type SiteContent } from './site-content';

// Festive sale: a % off that the owner sets on a festival in Site content → Festivals & offers. It runs on the
// festival's own dates (India time) and is applied here, on the server, to both the catalogue the shop shows and
// the cart the customer pays for, so the two always agree and the browser can never change it.
// A product keeps its own discount if that is bigger: the two never add up.

export type FestiveSale = {
  festivalId: string;
  name: string;
  /** Tag for product cards ("Onam offer"). */
  label: string;
  percent: number;
  appliesTo: 'all' | 'sarees' | 'accessories';
  /** Saree collections the sale covers; empty = every saree. */
  worlds: string[];
  /** The festival's last day, India time (YYYY-MM-DD). */
  endsOn: string;
  /** The moment the sale stops: midnight India time after the last day. */
  endsAt: Date;
};

/** Midnight in India (UTC+5:30) at the start of the day after `isoDate`. */
export function endOfIndiaDay(isoDate: string): Date {
  return new Date(new Date(`${isoDate}T00:00:00+05:30`).getTime() + 24 * 3600_000);
}

/** The sale running now, if today's festival has one. */
export function activeSale(site: SiteContent, now = new Date()): FestiveSale | null {
  const f = activeFestival(site, indiaToday(now));
  if (!f || f.sale.percent <= 0) return null;
  return {
    festivalId: f.id, name: f.name, label: f.sale.label || f.name, percent: f.sale.percent,
    appliesTo: f.sale.appliesTo, worlds: [...f.sale.worlds], endsOn: f.end, endsAt: endOfIndiaDay(f.end),
  };
}

type Target = { kind: 'saree'; worlds: readonly string[] } | { kind: 'ornament' };

export function saleCovers(sale: FestiveSale, t: Target): boolean {
  if (t.kind === 'ornament') return sale.appliesTo !== 'sarees';
  if (sale.appliesTo === 'accessories') return false;
  // Celebrations was merged into Festive (Dec 2026): a saree or an offer still naming it counts as Festive.
  const page = (w: string) => (w === 'celebrations' ? 'festive' : w);
  const on = sale.worlds.map(page);
  return sale.worlds.length === 0 || t.worlds.some((w) => on.includes(page(w)));
}

/**
 * The product as it should be priced right now. When the festive % gives a lower price than the product's own
 * discount, the product's discount is replaced by the festive one for the length of the festival.
 */
export function withSale<P extends PricedProduct>(p: P, t: Target, sale: FestiveSale | null, now = new Date()): P & { festive: boolean } {
  if (!sale || !saleCovers(sale, t)) return { ...p, festive: false };
  const festive: P = { ...p, discountPercent: sale.percent, discountStartsAt: null, discountEndsAt: sale.endsAt };
  return effectivePrice(festive, now) < effectivePrice(p, now) ? { ...festive, festive: true } : { ...p, festive: false };
}
