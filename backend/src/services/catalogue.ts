import { and, asc, eq, inArray } from 'drizzle-orm';
import type { Executor } from '@/db/client';
import { defaultLooks, ornaments, sarees } from '@/db/schema';
import { effectivePrice, type CatalogueView } from '@/lib/pricing';
import { onlinePaymentsReady, otpReady, sakhiAiOn } from '@/lib/env';
import { getSettings } from '@/lib/settings';
import { getLiveSite } from '@/lib/site-content';
import { activeSale, withSale, type FestiveSale } from '@/lib/festive-sale';
import { ratingSummaries } from './reviews';
import { getStylingLooks } from './styling-looks';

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
  const [sRows, oRows, looks, s, ratings, sale, styling] = await Promise.all([
    ex.select().from(sarees).where(eq(sarees.status, 'active')).orderBy(asc(sarees.position), asc(sarees.id)),
    ex.select().from(ornaments).where(eq(ornaments.status, 'active')).orderBy(asc(ornaments.position), asc(ornaments.id)),
    ex.select().from(defaultLooks),
    getSettings(ex),
    // A missing reviews table (migration not run yet) must never take the catalogue down.
    ratingSummaries(ex).catch((): Record<string, { avg: number; count: number }> => ({})),
    currentSale(ex, now),
    getStylingLooks(ex),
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
    /** The three Styling Room looks set per saree in the admin: { SA00001: { light: { photo, ornaments } } }. */
    styleLooks: Object.fromEntries(sRows.filter((r) => styling[r.id]).map((r) => [r.id, styling[r.id]])),
    rules: { bundlePercent: s.bundlePercent, bundleMinPieces: s.bundleMinPieces, returnWindowDays: s.returnWindowDays, maxQtyPerLook: s.maxQtyPerLook, codEnabled: s.codEnabled, codLimitPaise: s.codLimitPaise,
      delivery: { dispatchDays: s.dispatchDays, kerala: [s.keralaDaysMin, s.keralaDaysMax], india: [s.indiaDaysMin, s.indiaDaysMax] }, reviewsOpen: s.reviewsOpen,
      onlinePayments: onlinePaymentsReady(), phoneSignIn: otpReady(), checkoutOpen: s.checkoutOpen, sakhiAi: sakhiAiOn() },
    /** Only approved reviews from verified buyers; products without one are absent. */
    ratings,
    announcement: s.announcement,
    support: { email: s.supportEmail, phone: s.supportPhone },
  };
}

/** Name, price and photo of one product on sale, for the preview a shared link shows. */
export async function shareProduct(ex: Executor, id: string): Promise<{ title: string; description: string; image?: string } | null> {
  const now = new Date();
  const rupees = (paise: number) => `₹${Math.round(paise / 100).toLocaleString('en-IN')}`;
  // The seeded products' own files live in the shop's img folder under their id; uploads have a full address.
  const photo = (images: string[], file: string) => images.find((u) => /^https:/.test(u)) ?? file;
  if (/^SA\d{5}$/.test(id)) {
    const [r] = await ex.select().from(sarees).where(and(eq(sarees.id, id), eq(sarees.status, 'active')));
    if (!r) return null;
    const s = publicSaree(r, now, await currentSale(ex, now));
    const model = r.views?.model;
    return { title: s.name, description: `${[s.colour, s.fabric].filter(Boolean).join(', ')}. ${rupees(s.pricePaise)} at Sopanam Drapes, Fort Kochi.`, image: model && /^https:/.test(model) ? model : photo(r.images, `img/${r.id}.jpg`) };
  }
  if (/^OR\d{5}$/.test(id)) {
    const [r] = await ex.select().from(ornaments).where(and(eq(ornaments.id, id), eq(ornaments.status, 'active')));
    if (!r) return null;
    const o = publicOrnament(r, now, await currentSale(ex, now));
    return { title: o.name, description: `${rupees(o.pricePaise)} at Sopanam Drapes, Fort Kochi. Pair it with a saree in the Styling Room.`, image: photo(r.images, `img/orn/${r.id}.jpg`) };
  }
  return null;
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
