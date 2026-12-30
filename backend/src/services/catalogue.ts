import { and, asc, eq, inArray } from 'drizzle-orm';
import type { Executor } from '@/db/client';
import { defaultLooks, ornaments, sarees } from '@/db/schema';
import { effectivePrice, type CatalogueView } from '@/lib/pricing';
import { onlinePaymentsReady, otpReady } from '@/lib/env';
import { getSettings } from '@/lib/settings';
import { getLiveSite } from '@/lib/site-content';
import { activeSale, withSale, type FestiveSale } from '@/lib/festive-sale';
import { ratingSummaries } from './reviews';

type Row = typeof sarees.$inferSelect;
type OrnRow = typeof ornaments.$inferSelect;

function stockView(stock: number, threshold: number) {
  // Exact stock is business-sensitive; show availability and an urgency hint only when genuinely low.
  return { inStock: stock > 0, lowStock: stock > 0 && stock <= threshold, left: stock > 0 && stock <= threshold ? stock : null };
}

function priceView(p: { mrpPaise: number; discountPercent: number; discountStartsAt: Date | null; discountEndsAt: Date | null; id: string; name: string }, now: Date) {
  const price = effectivePrice(p, now);
  return { mrpPaise: p.mrpPaise, pricePaise: price, discountPercent: price < p.mrpPaise ? Math.round(((p.mrpPaise - price) / p.mrpPaise) * 100) : 0 };
}

/** The running festive sale; a broken or missing site content row must never take the shop down. */
export const currentSale = async (ex: Executor, now = new Date()): Promise<FestiveSale | null> =>
  getLiveSite(ex).then((site) => activeSale(site, now)).catch(() => null);

export const publicSaree = (row: Row, now = new Date(), sale: FestiveSale | null = null) => {
  const r = withSale(row, { kind: 'saree', worlds: row.worlds }, sale, now);
  return {
    id: r.id, name: r.name, colour: r.colour, fabric: r.fabric, description: r.description, highlights: r.highlights,
    blouseType: r.blouseType, worlds: r.worlds, tags: r.tags, images: r.images, views: r.views, specs: r.specs,
    ...priceView(r, now), festive: r.festive, ...stockView(r.stock, r.lowStockThreshold),
  };
};

export const publicOrnament = (row: OrnRow, now = new Date(), sale: FestiveSale | null = null) => {
  const r = withSale(row, { kind: 'ornament' }, sale, now);
  return {
    id: r.id, slot: r.slot, name: r.name, description: r.description, highlights: r.highlights, material: r.material,
    images: r.images, specs: r.specs, ...priceView(r, now), festive: r.festive, ...stockView(r.stock, r.lowStockThreshold),
  };
};

export async function getPublicCatalogue(ex: Executor) {
  const now = new Date();
  const [sRows, oRows, looks, s, ratings, sale] = await Promise.all([
    ex.select().from(sarees).where(eq(sarees.status, 'active')).orderBy(asc(sarees.position), asc(sarees.id)),
    ex.select().from(ornaments).where(eq(ornaments.status, 'active')).orderBy(asc(ornaments.position), asc(ornaments.id)),
    ex.select().from(defaultLooks),
    getSettings(ex),
    // A missing reviews table (migration not run yet) must never take the catalogue down.
    ratingSummaries(ex).catch((): Record<string, { avg: number; count: number }> => ({})),
    currentSale(ex, now),
  ]);
  const activeOrn = new Set(oRows.map((o) => o.id));
  const defaults: Record<string, string[]> = {};
  for (const l of looks) if (activeOrn.has(l.ornamentId)) (defaults[l.sareeId] ??= []).push(l.ornamentId);
  return {
    sarees: sRows.map((r) => publicSaree(r, now, sale)),
    ornaments: oRows.map((r) => publicOrnament(r, now, sale)),
    /** The festive sale running now (Site content → Festivals & offers), for the tags on product cards. */
    sale: sale ? { name: sale.name, label: sale.label, percent: sale.percent, appliesTo: sale.appliesTo, worlds: sale.worlds, endsOn: sale.endsOn } : null,
    defaultLooks: defaults,
    rules: { bundlePercent: s.bundlePercent, bundleMinPieces: s.bundleMinPieces, returnWindowDays: s.returnWindowDays, maxQtyPerLook: s.maxQtyPerLook, codEnabled: s.codEnabled, codLimitPaise: s.codLimitPaise,
      delivery: { dispatchDays: s.dispatchDays, kerala: [s.keralaDaysMin, s.keralaDaysMax], india: [s.indiaDaysMin, s.indiaDaysMax] }, reviewsOpen: s.reviewsOpen,
      onlinePayments: onlinePaymentsReady(), phoneSignIn: otpReady(), checkoutOpen: s.checkoutOpen },
    /** Only approved reviews from verified buyers; products without one are absent. */
    ratings,
    announcement: s.announcement,
    support: { email: s.supportEmail, phone: s.supportPhone },
  };
}

/** Loads only ACTIVE products referenced by a cart. Anything else is treated as unavailable. */
export async function loadCatalogueForPricing(ex: Executor, sareeIds: string[], ornamentIds: string[], now = new Date()): Promise<CatalogueView> {
  const [sRows, oRows, sale] = await Promise.all([
    sareeIds.length ? ex.select().from(sarees).where(and(inArray(sarees.id, sareeIds), eq(sarees.status, 'active'))) : [],
    ornamentIds.length ? ex.select().from(ornaments).where(and(inArray(ornaments.id, ornamentIds), eq(ornaments.status, 'active'))) : [],
    currentSale(ex, now),
  ]);
  // The festive sale is applied here so the price charged is the price the shop showed.
  return {
    sarees: new Map(sRows.map((r) => [r.id, withSale(r, { kind: 'saree', worlds: r.worlds }, sale, now)])),
    ornaments: new Map(oRows.map((r) => [r.id, withSale(r, { kind: 'ornament' }, sale, now)])),
  };
}
