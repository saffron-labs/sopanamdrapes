import { z } from 'zod';
import type { Executor } from '@/db/client';
import { settings as settingsTable } from '@/db/schema';
import { badRequest } from './errors';

// Every business rule the client may want to change lives here, not in code.
export const COURIERS = ['shiprocket', 'delhivery', 'other'] as const;
export type Courier = (typeof COURIERS)[number];

export const settingsSchema = z.object({
  /** Delivery partners offered in the "Mark shipped" form. */
  couriersEnabled: z.array(z.enum(COURIERS)),
  /** Preselected when marking an order shipped. Must be one of the enabled partners. */
  defaultCourier: z.enum(COURIERS),
  /** Percent off ornaments when a look contains at least `bundleMinPieces` ornaments. */
  bundlePercent: z.number().int().min(0).max(50),
  bundleMinPieces: z.number().int().min(1).max(7),
  codEnabled: z.boolean(),
  /** Largest order total (paise) that may be paid by Cash on Delivery. */
  codLimitPaise: z.number().int().min(0).max(10_000_000),
  codFeePaise: z.number().int().min(0).max(100_000),
  shippingFlatPaise: z.number().int().min(0).max(100_000),
  /** Orders at or above this amount (paise) ship free. 0 disables free shipping. */
  freeShippingOverPaise: z.number().int().min(0).max(100_000_000),
  returnWindowDays: z.number().int().min(0).max(60),
  /** Delivery estimate on product pages and at checkout: working days to pack, then days in transit (Kerala pincodes 67-69, rest of India). */
  dispatchDays: z.number().int().min(0).max(15),
  keralaDaysMin: z.number().int().min(0).max(30),
  keralaDaysMax: z.number().int().min(0).max(30),
  indiaDaysMin: z.number().int().min(0).max(30),
  indiaDaysMax: z.number().int().min(0).max(30),
  /** Customers with a delivered order can rate what they bought. Untick to stop new reviews (published ones stay). */
  reviewsOpen: z.boolean(),
  /** How long stock is held for an unpaid online order. */
  reservationMinutes: z.number().int().min(5).max(120),
  maxQtyPerLook: z.number().int().min(1).max(10),
  /** Kill switch: stops new orders without taking the site down. */
  checkoutOpen: z.boolean(),
  supportEmail: z.string().email().max(200),
  supportPhone: z.string().max(30),
  announcement: z.string().max(200),
  /** AI photo wallet: what one generated photo costs the shop, in paise (Higgsfield cost plus the service charge). Set by Saffron Labs. */
  aiSareePhotoPaise: z.number().int().min(100).max(100_000),
  aiOrnamentPhotoPaise: z.number().int().min(100).max(100_000),
  /** The wallet page and the generate buttons warn when the balance falls below this. */
  aiLowBalancePaise: z.number().int().min(0).max(10_000_000),
});

/** Wallet prices are set only through the wallet page, by the people listed in WALLET_ADMIN_EMAILS. */
export const WALLET_SETTING_KEYS = ['aiSareePhotoPaise', 'aiOrnamentPhotoPaise', 'aiLowBalancePaise'] as const;

export type Settings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: Settings = {
  couriersEnabled: ['shiprocket', 'delhivery', 'other'],
  defaultCourier: 'shiprocket',
  bundlePercent: 10,
  bundleMinPieces: 2,
  codEnabled: true,
  codLimitPaise: 500_000, // ₹5,000, to be confirmed with the client
  codFeePaise: 0,
  shippingFlatPaise: 0, // shipping charges were never published on the old site; confirm with the client
  freeShippingOverPaise: 0,
  returnWindowDays: 7,
  // Same numbers as the Shipping policy page: packed within 2 working days, Kerala 2-4 days, rest of India 4-8.
  dispatchDays: 2,
  keralaDaysMin: 2,
  keralaDaysMax: 4,
  indiaDaysMin: 4,
  indiaDaysMax: 8,
  reviewsOpen: true,
  reservationMinutes: 30,
  maxQtyPerLook: 3,
  checkoutOpen: true,
  supportEmail: 'hi@sopanamdrapes.com',
  supportPhone: '+91 99623 56655',
  announcement: '',
  aiSareePhotoPaise: 1000, // ₹10 a photo until the rate card is confirmed
  aiOrnamentPhotoPaise: 750, // ₹7.50 a photo
  aiLowBalancePaise: 20_000, // ₹200
};

let cache: { at: number; value: Settings } | undefined;
const TTL_MS = 15_000;

export function clearSettingsCache() {
  cache = undefined;
}

export async function getSettings(ex: Executor, opts: { fresh?: boolean } = {}): Promise<Settings> {
  if (!opts.fresh && cache && Date.now() - cache.at < TTL_MS) return cache.value;
  const rows = await ex.select().from(settingsTable);
  const merged: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const r of rows) if (r.key in DEFAULT_SETTINGS) merged[r.key] = r.value;
  // Stored values were validated on write; fall back to defaults field-by-field if something is corrupt.
  const parsed = settingsSchema.safeParse(merged);
  const value = parsed.success ? parsed.data : DEFAULT_SETTINGS;
  cache = { at: Date.now(), value };
  return value;
}

export async function saveSettings(ex: Executor, patch: Partial<Settings>, actor: string): Promise<{ before: Settings; after: Settings }> {
  const before = await getSettings(ex, { fresh: true });
  const after = settingsSchema.parse({ ...before, ...patch });
  if (after.keralaDaysMin > after.keralaDaysMax || after.indiaDaysMin > after.indiaDaysMax) throw badRequest('The shortest delivery time cannot be longer than the longest');
  for (const key of Object.keys(after) as (keyof Settings)[]) {
    if (JSON.stringify(after[key]) === JSON.stringify(before[key])) continue;
    await ex.insert(settingsTable).values({ key, value: after[key], updatedBy: actor })
      .onConflictDoUpdate({ target: settingsTable.key, set: { value: after[key], updatedBy: actor, updatedAt: new Date() } });
  }
  clearSettingsCache();
  return { before, after };
}
