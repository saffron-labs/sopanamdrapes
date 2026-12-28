import { z } from 'zod';
import { inArray } from 'drizzle-orm';
import type { Executor } from '@/db/client';
import { settings as settingsTable } from '@/db/schema';
import DEFAULTS from './site-defaults.json';

// The storefront's words, photos and contact details, edited by the owner on /admin/content.
// The built-in values live in site-defaults.json, which the storefront also bundles, so the site looks the same
// whether or not anything has been saved. Stored in the settings table under three keys (no migration needed):
//   site.live     what the storefront shows
//   site.draft    what the owner is working on (preview only)
//   site.history  the last 10 published versions, newest first, for Undo

const KEY_LIVE = 'site.live';
const KEY_DRAFT = 'site.draft';
const KEY_HISTORY = 'site.history';
export const HISTORY_SIZE = 10;

const text = (max: number) => z.string().max(max);
/** A photo: a bundled path (img/…) or an uploaded https URL. Never javascript:, data: or anything else. */
const photo = z.string().max(500).refine((v) => v === '' || /^img\/[A-Za-z0-9_./-]+$/.test(v) || /^https:\/\/[^\s"'<>]+$/.test(v) || /^\/media\/[A-Za-z0-9_.-]+$/.test(v), 'not a valid photo address');
/** Where a photo is centred when it is cropped, as CSS "x% y%". */
const focus = z.string().regex(/^\d{1,3}% \d{1,3}%$/, 'focus must look like "50% 50%"');
/** Links inside the site only (/bridal.html, /#collection). */
const siteLink = z.string().max(200).regex(/^\/[A-Za-z0-9_./#?=&%-]*$/, 'links must start with / and stay on this site');
const optionalUrl = z.string().max(300).refine((v) => v === '' || /^https:\/\/[^\s"'<>]+$/.test(v), 'must start with https://');
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'dates look like 2027-08-25');

const banner = z.object({
  image: photo, imagePhone: photo, focus, alt: text(300),
  eyebrow: text(60), headline: text(120), lead: text(300),
  title: text(80), sub: text(300),
  /** The saree styled in "Complete the look" on this page (SA00001). Empty on the accessories page. */
  leadSaree: z.string().regex(/^(SA\d{5})?$/, 'saree codes look like SA00001'),
});

export const COLLECTION_KEYS = ['bridal', 'festive', 'celebrations', 'parties', 'everyday', 'ornaments'] as const;
export const MENU_KEYS = ['bridal', 'festive', 'celebrations', 'parties', 'everyday', 'ornaments', 'styling'] as const;
export const SEO_KEYS = ['home', 'bridal', 'festive', 'celebrations', 'parties', 'everyday', 'ornaments', 'styling'] as const;
export const POLICY_KEYS = ['returns', 'shipping', 'privacy', 'terms'] as const;

/** The festival's colour: used on the announcement bar, offer tags and pop-up. 'none' keeps the everyday maroon. */
export const FESTIVE_THEMES = ['none', 'onam', 'vishu', 'deepavali', 'christmas', 'perunnal', 'pongal', 'wedding'] as const;
/** 'garland': a real marigold and mango-leaf thoranam photo hangs under the menu. */
export const FESTIVE_DECOR = ['none', 'garland'] as const;
/** Background of the moving announcement bar: the festival colour, a plain brand colour, or a gradient. */
export const FESTIVE_BARS = ['festival', 'maroon', 'emerald', 'ink', 'maroon-gold', 'emerald-gold', 'plum-maroon', 'kasavu', 'marigold', 'zari-night'] as const;
/** Collections a festive sale can be limited to (saree worlds, as the admin names them). */
export const SALE_WORLDS = ['bridal', 'festive', 'celebrations', 'occasions', 'everyday'] as const;

// Every festive field has a default, so festival banners saved before these existed still parse (arrays are not
// filled by withDefaults, and a failed parse would drop the whole site back to the built-in copy).
const LOOK_DEFAULT = { theme: 'none', decor: 'none', bar: 'festival' } as const;
const festiveLook = z.object({
  theme: z.enum(FESTIVE_THEMES).default('none'),
  decor: z.enum(FESTIVE_DECOR).catch('none').default('none'),
  bar: z.enum(FESTIVE_BARS).catch('festival').default('festival'),
}).default(LOOK_DEFAULT);

const POPUP_DEFAULT = {
  on: false, image: '', eyebrow: '', headline: '', text: '', button: 'Shop the offer', link: '/festive.html',
  code: '', delay: 4, where: 'all', repeat: 'once',
} as const;
const festivePopup = z.object({
  on: z.boolean().default(false),
  /** Empty uses the built-in festive still life (img/festive-still-life.jpg). */
  image: photo.default(''),
  eyebrow: text(60).default(''), headline: text(120).default(''), text: text(300).default(''),
  button: text(40).default('Shop the offer'), link: siteLink.default('/festive.html'),
  /** A promo code from Promo codes, shown with a Copy button. Empty shows none. */
  code: z.string().regex(/^[A-Z0-9]{0,24}$/, 'promo codes use capital letters and numbers').default(''),
  /** Seconds after the page opens. */
  delay: z.number().int().min(0).max(60).default(4),
  where: z.enum(['all', 'home']).default('all'),
  /** once: once per shopper for this festival; session: once per visit; daily: at most once a day. */
  repeat: z.enum(['once', 'session', 'daily']).default('once'),
}).default(POPUP_DEFAULT);

const SALE_DEFAULT = { percent: 0, appliesTo: 'all' as const, label: '', countdown: false };
const festiveSale = z.object({
  /** Festive discount, % off the MRP. 0 = no sale. A product's own bigger discount still wins; they never add up. */
  percent: z.number().int().min(0).max(70).default(0),
  appliesTo: z.enum(['all', 'sarees', 'accessories']).default('all'),
  /** Only sarees in these collections. Empty = every saree. Accessories are never limited by collection. */
  worlds: z.array(z.enum(SALE_WORLDS)).max(SALE_WORLDS.length).default([]),
  /** Short tag on product cards, e.g. "Onam offer". Empty shows the festival name. */
  label: text(30).default(''),
  /** "Offer ends in 2 days" in the announcement bar. */
  countdown: z.boolean().default(false),
}).default(() => ({ ...SALE_DEFAULT, worlds: [] }));

export const festivalSchema = z.object({
  id: z.string().regex(/^[a-z0-9]{6,16}$/),
  name: text(60).min(1, 'give the banner a name'),
  start: isoDate, end: isoDate,
  image: photo, imagePhone: photo, focus,
  eyebrow: text(60), headline: text(120),
  button: text(40), link: siteLink,
  announcement: text(200),
  look: festiveLook,
  popup: festivePopup,
  sale: festiveSale,
}).refine((f) => f.start <= f.end, { message: 'the end date is before the start date', path: ['end'] });

export const siteContentSchema = z.object({
  announcement: text(200),
  home: z.object({
    hero: z.object({ image: photo, imagePhone: photo, focus, alt: text(300), eyebrow: text(60), headline: text(120), button: text(40), button2: text(40) }),
    phoneHero: z.object({ image: photo, tag: text(40), headline: text(80), text: text(160), button: text(40), link: siteLink }),
    collection: z.object({ eyebrow: text(60), title: text(80), sub: text(200) }),
    accessories: z.object({ image: photo, eyebrow: text(60), title: text(80), sub: text(200) }),
    heritage: z.object({
      image: photo, alt: text(300), eyebrow: text(60), title: text(120), text: text(800),
      pillars: z.array(z.object({ title: text(80), text: text(300) })).length(3),
    }),
  }),
  collections: z.object(Object.fromEntries(COLLECTION_KEYS.map((k) => [k, banner])) as Record<(typeof COLLECTION_KEYS)[number], typeof banner>),
  menu: z.array(z.object({ key: z.enum(MENU_KEYS), label: text(30).min(1), hidden: z.boolean() })).length(MENU_KEYS.length)
    .refine((m) => new Set(m.map((i) => i.key)).size === MENU_KEYS.length, 'each menu item must appear once'),
  contact: z.object({
    /** Digits only, with country code: 919962356655. Used for wa.me links. */
    whatsapp: z.string().regex(/^(\d{10,15})?$/, 'WhatsApp number: digits only, with 91 in front'),
    phone: text(30), email: z.union([z.literal(''), z.string().email().max(200)]),
    address: text(200), hours: text(120),
    instagram: optionalUrl, facebook: optionalUrl, youtube: optionalUrl,
  }),
  promises: z.array(z.object({ title: text(60).min(1), text: text(120) })).length(4),
  policies: z.object(Object.fromEntries(POLICY_KEYS.map((k) => [k, z.object({ title: text(80).min(1), body: text(20_000) })])) as Record<(typeof POLICY_KEYS)[number], z.ZodObject<{ title: z.ZodString; body: z.ZodString }>>),
  seo: z.object({
    shareImage: photo,
    pages: z.object(Object.fromEntries(SEO_KEYS.map((k) => [k, z.object({ title: text(80), description: text(200) })])) as Record<(typeof SEO_KEYS)[number], z.ZodObject<{ title: z.ZodString; description: z.ZodString }>>),
  }),
  festivals: z.array(festivalSchema).max(12),
});

export type SiteContent = z.infer<typeof siteContentSchema>;
export type Festival = z.infer<typeof festivalSchema>;
export type FestiveSaleRule = Festival['sale'];
export type HistoryEntry = { at: string; by: string; content: SiteContent };

export const DEFAULT_SITE = siteContentSchema.parse(DEFAULTS);

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Fills anything missing from the stored copy with the built-in value, so fields added later never break old saves. */
export function withDefaults(stored: unknown, base: unknown = DEFAULT_SITE): unknown {
  if (!isObj(base)) return stored === undefined ? base : stored;
  if (!isObj(stored)) return base;
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(base)) out[k] = k in stored ? withDefaults(stored[k], base[k]) : base[k];
  return out;
}

/** Parses a stored copy; a corrupt one falls back to the built-in content rather than breaking the storefront. */
export function normalise(stored: unknown): SiteContent {
  const parsed = siteContentSchema.safeParse(withDefaults(stored));
  return parsed.success ? parsed.data : DEFAULT_SITE;
}

async function readKeys(ex: Executor) {
  const rows = await ex.select().from(settingsTable).where(inArray(settingsTable.key, [KEY_LIVE, KEY_DRAFT, KEY_HISTORY, 'announcement']));
  return Object.fromEntries(rows.map((r) => [r.key, r.value])) as Record<string, unknown>;
}

let cache: { at: number; value: SiteContent } | undefined;
const TTL_MS = 15_000;
export const clearSiteCache = () => { cache = undefined; };

/** What the storefront shows. Before the first publish, the old Settings announcement still shows. */
export async function getLiveSite(ex: Executor, opts: { fresh?: boolean } = {}): Promise<SiteContent> {
  if (!opts.fresh && cache && Date.now() - cache.at < TTL_MS) return cache.value;
  const keys = await readKeys(ex);
  const value = keys[KEY_LIVE] !== undefined
    ? normalise(keys[KEY_LIVE])
    : { ...DEFAULT_SITE, announcement: typeof keys.announcement === 'string' ? keys.announcement : '' };
  cache = { at: Date.now(), value };
  return value;
}

export type SiteState = { live: SiteContent; draft: SiteContent; hasDraft: boolean; history: { at: string; by: string }[] };

export async function getSiteState(ex: Executor): Promise<SiteState> {
  const keys = await readKeys(ex);
  const live = await getLiveSite(ex, { fresh: true });
  const hasDraft = keys[KEY_DRAFT] !== undefined;
  const history = Array.isArray(keys[KEY_HISTORY]) ? (keys[KEY_HISTORY] as HistoryEntry[]).map(({ at, by }) => ({ at, by })) : [];
  return { live, draft: hasDraft ? normalise(keys[KEY_DRAFT]) : live, hasDraft, history };
}

async function put(ex: Executor, key: string, value: unknown, actor: string) {
  await ex.insert(settingsTable).values({ key, value: value as never, updatedBy: actor })
    .onConflictDoUpdate({ target: settingsTable.key, set: { value: value as never, updatedBy: actor, updatedAt: new Date() } });
}

/** Saves the owner's working copy. Nothing changes on the storefront until publish. */
export async function saveDraft(ex: Executor, next: SiteContent, actor: string) {
  await put(ex, KEY_DRAFT, siteContentSchema.parse(next), actor);
}

export async function discardDraft(ex: Executor) {
  await ex.delete(settingsTable).where(inArray(settingsTable.key, [KEY_DRAFT]));
}

/** Makes `next` live and keeps the version it replaces for Undo. */
export async function publish(ex: Executor, next: SiteContent, actor: string): Promise<{ before: SiteContent; after: SiteContent }> {
  const after = siteContentSchema.parse(next);
  const keys = await readKeys(ex);
  const before = await getLiveSite(ex, { fresh: true });
  const history = Array.isArray(keys[KEY_HISTORY]) ? (keys[KEY_HISTORY] as HistoryEntry[]) : [];
  const entry: HistoryEntry = { at: new Date().toISOString(), by: actor, content: before };
  await put(ex, KEY_HISTORY, [entry, ...history].slice(0, HISTORY_SIZE), actor);
  await put(ex, KEY_LIVE, after, actor);
  await discardDraft(ex);
  clearSiteCache();
  return { before, after };
}

export async function historyVersion(ex: Executor, index: number): Promise<SiteContent> {
  const keys = await readKeys(ex);
  const history = Array.isArray(keys[KEY_HISTORY]) ? (keys[KEY_HISTORY] as HistoryEntry[]) : [];
  const v = history[index];
  if (!v) throw new Error('That version is no longer kept');
  return normalise(v.content);
}

/** The festival banner showing on a given day (YYYY-MM-DD, India time), if any. The first match wins. */
export function activeFestival(c: SiteContent, today: string): Festival | undefined {
  return c.festivals.find((f) => f.start <= today && today <= f.end);
}

export const indiaToday = (d = new Date()) => new Date(d.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);
