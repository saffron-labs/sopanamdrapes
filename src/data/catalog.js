/**
 * The product catalogue, ported from the live site's assets/data.js.
 * Sakhi (public/assets/stylist.js) keeps its own copy of this data; change both together.
 */

/** @typedef {[key: string, label: string]} Slot */

/** @type {Slot[]} */
export const SLOTS = [
  ['necklace', 'Necklace'],
  ['bangles', 'Bangles'],
  ['earrings', 'Earrings'],
  ['ring', 'Ring'],
  ['anklet', 'Anklet'],
  ['bracelet', 'Bracelet'],
  ['waistband', 'Waistband'],
];

/** Slot key -> display label. */
export const SLOT_LABEL = Object.fromEntries(SLOTS);

/**
 * @typedef {Object} Ornament
 * @property {string} id
 * @property {string} slot
 * @property {string} name
 * @property {number} mrp
 * @property {number} eff  price after any discount
 */

const ORN_ROWS = [
  ['OR00001', 'necklace', 'Temple Kundan Necklace', 2499, 2499],
  ['OR00002', 'necklace', 'Emerald Drop Necklace', 3499, 3149],
  ['OR00003', 'necklace', 'Polki Choker Necklace', 4999, 4999],
  ['OR00004', 'bangles', 'Gold Plated Bangles, set of 2', 1299, 1299],
  ['OR00005', 'bangles', 'Kada Bangles Pair', 1799, 1799],
  ['OR00006', 'bangles', 'Pearl Studded Bangles', 2199, 1869],
  ['OR00007', 'earrings', 'Jhumka Earrings', 899, 899],
  ['OR00008', 'earrings', 'Chandbali Earrings', 1099, 934],
  ['OR00009', 'earrings', 'Kundan Stud Earrings', 799, 799],
  ['OR00010', 'ring', 'Adjustable Kundan Ring', 599, 599],
  ['OR00011', 'ring', 'Floral Gold Ring', 699, 699],
  ['OR00012', 'ring', 'Pearl Cluster Ring', 849, 849],
  ['OR00013', 'anklet', 'Silver Payal Pair', 1199, 1199],
  ['OR00014', 'anklet', 'Temple Anklet Pair', 1499, 1499],
  ['OR00015', 'anklet', 'Beaded Anklet Pair', 799, 799],
  ['OR00016', 'bracelet', 'Gold Chain Bracelet', 899, 899],
  ['OR00017', 'bracelet', 'Pearl Bracelet', 999, 999],
  ['OR00018', 'bracelet', 'Charm Bracelet', 1099, 989],
  ['OR00019', 'waistband', 'Kamarbandh Waist Chain', 1599, 1599],
  ['OR00020', 'waistband', 'Temple Waist Belt', 1899, 1899],
  ['OR00021', 'waistband', 'Oxidised Waistband', 1299, 1299],
];

/** @type {Record<string, Ornament>} */
export const ORN = Object.fromEntries(
  ORN_ROWS.map(([id, slot, name, mrp, eff]) => [id, { id, slot, name, mrp, eff }])
);

/** Slot key -> ordered list of ornament ids in that slot. */
export const OPTS = Object.fromEntries(
  SLOTS.map(([key]) => [key, ORN_ROWS.filter((row) => row[1] === key).map((row) => row[0])])
);

/**
 * @typedef {Object} Saree
 * @property {string} id
 * @property {string} name
 * @property {string} tone
 * @property {string} fabric
 * @property {number} mrp
 * @property {number} eff
 * @property {number} disc  percent off
 * @property {string} blouse
 * @property {number} stock  0 is sold out; 99 stands for plenty when the shop hides the exact count
 * @property {boolean} [low]  the owner's low stock level is reached
 * @property {string} [about]  the description typed in the admin
 * @property {string[]} [highlights]
 * @property {string[]} worlds
 * @property {string[]} festivals  keys from FESTIVALS (onam, vishu, ...)
 * @property {string} weave
 * @property {Record<string, string>} combo  default ornament per slot
 */

/** @type {Saree[]} */
export const SAREES = [
  { id: 'SA00001', name: 'Banarasi Silk Saree', tone: 'Royal Maroon', fabric: 'Banarasi Silk', mrp: 8999, eff: 8099, disc: 10, blouse: 'Unstitched blouse piece', stock: 17, worlds: ['bridal', 'festive'], festivals: ['onam', 'deepavali'], weave: 'zari', combo: { necklace: 'OR00001', bangles: 'OR00004', earrings: 'OR00009' } },
  { id: 'SA00002', name: 'Kanjivaram Silk Saree', tone: 'Emerald Green', fabric: 'Kanjivaram Silk', mrp: 12999, eff: 12999, disc: 0, blouse: 'Unstitched blouse piece', stock: 10, worlds: ['bridal', 'festive'], festivals: ['deepavali', 'pongal'], weave: 'temple', combo: { necklace: 'OR00003', bangles: 'OR00005', earrings: 'OR00008' } },
  { id: 'SA00003', name: 'Chiffon Printed Saree', tone: 'Peach', fabric: 'Chiffon', mrp: 2499, eff: 2124, disc: 15, blouse: 'Stitched blouse', stock: 30, worlds: ['parties'], festivals: [], weave: 'floral', combo: { bangles: 'OR00004', earrings: 'OR00007' } },
  { id: 'SA00004', name: 'Organza Saree', tone: 'Royal Blue', fabric: 'Organza', mrp: 4499, eff: 4499, disc: 0, blouse: 'Saree only', stock: 18, worlds: ['festive', 'parties'], festivals: ['pongal', 'deepavali'], weave: 'sequin', combo: { necklace: 'OR00002', earrings: 'OR00008' } },
  { id: 'SA00005', name: 'Cotton Handloom Saree', tone: 'Mustard', fabric: 'Cotton Handloom', mrp: 1899, eff: 1899, disc: 0, blouse: 'Stitched blouse', stock: 40, worlds: ['everyday'], festivals: [], weave: 'thin', combo: {} },
  { id: 'SA00006', name: 'Georgette Party Saree', tone: 'Wine', fabric: 'Georgette', mrp: 3599, eff: 2879, disc: 20, blouse: 'Stitched blouse', stock: 16, worlds: ['festive', 'parties'], festivals: ['deepavali', 'christmas'], weave: 'sequin', combo: { necklace: 'OR00003', bangles: 'OR00006', earrings: 'OR00009' } },
  { id: 'SA00007', name: 'Kasavu Cotton Saree', tone: 'Ivory & Gold', fabric: 'Kasavu Cotton', mrp: 2999, eff: 2999, disc: 0, blouse: 'Saree only', stock: 25, worlds: ['festive'], festivals: ['onam', 'vishu'], weave: 'kasavu', combo: { necklace: 'OR00001', bangles: 'OR00004', earrings: 'OR00007', anklet: 'OR00014' } },
  { id: 'SA00008', name: 'Tussar Silk Saree', tone: 'Rust', fabric: 'Tussar Silk', mrp: 3999, eff: 3999, disc: 0, blouse: 'Unstitched blouse piece', stock: 14, worlds: ['parties', 'everyday'], festivals: ['vishu'], weave: 'thin', combo: { bangles: 'OR00004', earrings: 'OR00009' } },
];

/** @returns {Saree | undefined} */
export const saree = (id) => SAREES.find((s) => s.id === id);

/**
 * The saree a page is built around. The owner can archive or delete any saree, so when it is gone the next one
 * from the same page stands in, then the first saree in the shop.
 */
export const leadSaree = (id, world) => saree(id) || SAREES.find((s) => s.worlds.includes(world)) || SAREES[0];

/** Nothing left to sell. Accessories without a stock figure (the built-in list) are always available. */
export const soldOut = (p) => p?.stock === 0;
/** Few enough left to say so. The owner's low stock level decides; the built-in list uses 15. */
export const lowStock = (p) => p?.stock > 0 && (p.low ?? p.stock <= 15);

export const WORLDS = [
  { key: 'bridal', name: 'The Bridal House', line: 'Muhurtham to reception. Kanjivaram and Banarasi silk with a full set of gold.' },
  { key: 'festive', name: 'Festive & celebrations', line: 'Kasavu and silk for Onam, Vishu, Deepavali, Pongal and every celebration in between.' },
  { key: 'parties', name: 'Occasions & parties', line: 'Receptions and guest wear, ready to drape in a lighter fabric.' },
  { key: 'everyday', name: 'Everyday & office', line: 'Cotton and easy silk for long working days.' },
];

/**
 * Festivals a saree can be tagged for. The admin saves them as the saree's tags (Onam, Vishu, ...); the Festive page
 * filters by them. `card` festivals have a photo card at the top of the Festive page; the rest only get a chip once
 * a saree is tagged for them.
 */
export const FESTIVALS = [
  { key: 'onam', name: 'Onam', sub: 'Grace in every drape', img: 'img/celeb-onam.jpg', alt: 'Woman in a kasavu saree laying an Onam pookalam', card: true },
  { key: 'vishu', name: 'Vishu', sub: 'A season of joy', img: 'img/celeb-vishu.jpg', alt: 'Woman in an emerald silk saree holding konna flowers', card: true },
  { key: 'deepavali', name: 'Deepavali', sub: 'Light up tradition', img: 'img/celeb-diwali.jpg', alt: 'Woman in a maroon silk saree lighting diyas', card: true },
  { key: 'pongal', name: 'Pongal', sub: 'Harvest in elegance', img: 'img/celeb-pongal.jpg', alt: 'Woman in a royal blue silk saree beside a Pongal pot', card: true },
  { key: 'christmas', name: 'Christmas' },
  { key: 'perunnal', name: 'Perunnal' },
];

/** Admin tags → festival keys: "Onam", "deepavali", "Diwali" all count. */
const FESTIVAL_ALIASES = { diwali: 'deepavali', eid: 'perunnal', ramzan: 'perunnal', bakrid: 'perunnal' };
export const festivalsOfTags = (tags = []) => [
  ...new Set(
    tags
      .map((t) => String(t).trim().toLowerCase())
      .map((t) => FESTIVAL_ALIASES[t] || t)
      .filter((t) => FESTIVALS.some((f) => f.key === t))
  ),
];

export const BRIDAL_FULL = { necklace: 'OR00003', bangles: 'OR00005', earrings: 'OR00008', ring: 'OR00011', anklet: 'OR00014', bracelet: 'OR00016', waistband: 'OR00020' };

/** Every saree has a weave close-up at img/<id>-detail.jpg. */
export const HAS_DETAIL = SAREES.map((s) => s.id);

/** Extra shots of each saree: img/<id>-<key>.jpg */
export const SHOTS = [
  ['close', 'Close-up'],
  ['back', 'Back'],
  ['pallu', 'Pallu'],
  ['detail', 'The weave'],
];

/** Home-page "House Edit" cards (and "Other chapters" on the collection pages). */
export const HOUSE_EDITS = [
  { key: 'kanchipuram', name: 'Kanjivaram', sub: 'Sarees', img: 'img/popout-dresses.webp', to: '/occasions.html?fabric=Kanjivaram%20Silk' },
  { key: 'kasavu', name: 'Kasavu', sub: 'Sarees', img: 'img/popout-sarees.webp', to: '/occasions.html?fabric=Kasavu%20Cotton' },
  { key: 'banarasi', name: 'Banarasi', sub: 'Sarees', img: 'img/popout-lehanga.webp', to: '/occasions.html?fabric=Banarasi%20Silk' },
  { key: 'organza', name: 'Organza', sub: 'Sarees', img: 'img/popout-scarf.webp', to: '/occasions.html?fabric=Organza' },
  { key: 'tussar', name: 'Tussar Silk', sub: 'Sarees', img: 'img/popout-kurta.webp', to: '/occasions.html?fabric=Tussar%20Silk' },
  { key: 'trending', name: 'Trending', sub: 'Right now', img: 'img/popout-trending.webp', to: '/occasions.html' },
  { key: 'newstock', name: 'New Stock', sub: 'Just arrived', img: 'img/popout-newstock.webp', to: '/#collection' },
];

/** Order used for "Featured" sorting and the home reel. */
export const FEATURED_ORDER = ['SA00001', 'SA00007', 'SA00002', 'SA00004', 'SA00003', 'SA00006', 'SA00005', 'SA00008'];

/** Colour family per saree, for the colour swatches on collection pages. */
export const TONE_GROUP = {
  SA00001: 'maroon',
  SA00002: 'green',
  SA00003: 'peach',
  SA00004: 'blue',
  SA00005: 'gold',
  SA00006: 'maroon',
  SA00007: 'ivory',
  SA00008: 'gold',
};

export const COLOR_SWATCHES = [
  ['maroon', 'Maroon & Wine', '#7b1e2c'],
  ['green', 'Emerald', '#0f5a45'],
  ['gold', 'Mustard & Rust', '#c68d28'],
  ['blue', 'Royal Blue', '#1f3f8e'],
  ['ivory', 'Ivory & Gold', '#e8dfc7'],
  ['peach', 'Peach Blush', '#efb399'],
];

// ───────────── Live catalogue (admin → storefront) ─────────────
// The built-in lists above are the fallback. On the unified build (same origin as the API) main.jsx calls
// applyLiveCatalogue() once, before the first render, and the exports are updated IN PLACE so every page that
// imports them sees what the owner set in the admin. Any failure leaves the built-ins untouched.

/** Photos the admin uploaded: { SA00012: { main, close, back, pallu, detail } }, and { OR00022: url }. */
const livePhotos = {};
const liveOrnPhotos = {};

/** Products whose photos ship with the site (public/img). Anything added in the admin has only its own uploads. */
const BUNDLED = new Set([...SAREES.map((s) => s.id), ...ORN_ROWS.map((row) => row[0])]);
const NO_PHOTO = 'img/bg-lotus-motif.png';

/**
 * Photo URL of a saree: the admin upload, else the bundled img/<id>[-shot].jpg. A shot nobody uploaded shows the main
 * photo, never a broken image.
 */
export const sareeSrc = (id, shot) =>
  livePhotos[id]?.[shot || 'main'] || (BUNDLED.has(id) ? `img/${id}${shot ? `-${shot}` : ''}.jpg` : livePhotos[id]?.main || NO_PHOTO);
/** The extra shots this saree really has a photo of, out of SHOTS. */
export const sareeShots = (id) => SHOTS.filter(([k]) => sareeSrc(id, k) !== sareeSrc(id));
/** Small photo of an accessory. */
export const ornSrc = (id) => liveOrnPhotos[id]?.[0] || (BUNDLED.has(id) ? `img/orn/${id}-s.jpg` : NO_PHOTO);
/** The photos uploaded for an accessory, main one first. Empty for the bundled ones. */
export const ornUploads = (id) => liveOrnPhotos[id] || [];

const BLOUSE = { unstitched: 'Unstitched blouse piece', stitched: 'Stitched blouse', none: 'Saree only' };
const TONE_RULES = [
  [/maroon|wine|red|burgundy|crimson|magenta|pink/i, 'maroon'],
  [/green|emerald|olive|teal/i, 'green'],
  [/blue|navy|indigo/i, 'blue'],
  [/ivory|white|cream|off.?white/i, 'ivory'],
  [/peach|coral|blush/i, 'peach'],
  [/gold|mustard|yellow|rust|orange|brown|copper|beige/i, 'gold'],
];
/** Colours outside these families (black, grey, violet) match no swatch, rather than turning up under the wrong one. */
const toneGroup = (colour) => TONE_RULES.find(([re]) => re.test(colour))?.[1];

/**
 * One spelling per fabric, so the filter shows each once and the "Kanchipuram" and "Kasavu" cards find their sarees
 * however the owner typed it: "Kanjivaram silk", "kanchipuram" and "Kancheepuram Silk" are all Kanjivaram Silk.
 */
export function fabricName(fabric) {
  const f = String(fabric || '').trim().replace(/\s+/g, ' ');
  if (/^(kan(j|ch)[a-z]*(v|p)[a-z]*m)( (pure )?silk)?$/i.test(f)) return 'Kanjivaram Silk';
  if (/^(banarasi|benarasi)( (pure )?silk)?$/i.test(f)) return 'Banarasi Silk';
  return f.replace(/\b[a-z]/g, (c) => c.toUpperCase());
}
/** Only real uploads count: the seed data holds placeholder paths like /images/sarees/SA00001.png that don't exist. */
const upload = (u) => (typeof u === 'string' && /^https?:\/\//.test(u) ? u : undefined);
const rupees = (paise) => Math.round(paise) / 100;

/** Replaces the contents of an array or object in place, keeping the same reference. */
function replaceInPlace(target, next) {
  if (Array.isArray(target)) target.splice(0, target.length, ...next);
  else {
    Object.keys(target).forEach((k) => delete target[k]);
    Object.assign(target, next);
  }
}

/**
 * Store rules the product pages show (returns, COD, delivery estimate). Built-ins match the published policies;
 * the live catalogue replaces them with what the owner set in Store settings.
 */
export const RULES = {
  returnWindowDays: 7,
  codEnabled: true,
  codLimitPaise: 500000,
  /** Accessories in one look: this much off from this many pieces. */
  bundlePercent: 10,
  bundleMinPieces: 2,
  delivery: { dispatchDays: 2, kerala: [2, 4], india: [4, 8] },
  reviewsOpen: true,
  /** What is set up on the server. The static copy of the site has no server and keeps its browser-only order. */
  onlinePayments: false,
  phoneSignIn: false,
  checkoutOpen: true,
};

/** Star ratings from approved, verified-buyer reviews: { SA00001: { avg: 4.3, count: 12 } }. Empty until real reviews exist. */
export const RATINGS = {};

/** The API hides the exact stock and sends a count only when it is genuinely low. */
const stockOf = (p) => (!p.inStock ? 0 : p.left ?? 99);

/** @param {any} api  the JSON from GET /api/v1/catalog */
export function applyLiveCatalogue(api) {
  if (!api || !Array.isArray(api.sarees) || !Array.isArray(api.ornaments) || !api.sarees.length) return false;
  if (api.rules && typeof api.rules === 'object') {
    for (const k of Object.keys(RULES)) if (api.rules[k] !== undefined) RULES[k] = api.rules[k];
  }
  replaceInPlace(RATINGS, api.ratings && typeof api.ratings === 'object' ? api.ratings : {});

  const orns = api.ornaments.map((o) => ({ id: o.id, slot: o.slot, name: o.name, mrp: rupees(o.mrpPaise), eff: rupees(o.pricePaise), fest: !!o.festive, stock: stockOf(o), low: !!o.lowStock, about: o.description || '', highlights: o.highlights || [] }));
  const bySlot = Object.fromEntries(orns.map((o) => [o.id, o.slot]));
  const known = new Set(SLOTS.map(([k]) => k));

  const sarees = api.sarees.map((r) => {
    const combo = {};
    for (const oid of api.defaultLooks?.[r.id] || []) if (known.has(bySlot[oid])) combo[bySlot[oid]] = oid;
    const eff = rupees(r.pricePaise);
    return {
      id: r.id, name: r.name, tone: r.colour || '', fabric: fabricName(r.fabric), mrp: rupees(r.mrpPaise), eff,
      disc: r.discountPercent || 0, fest: !!r.festive, blouse: BLOUSE[r.blouseType] || BLOUSE.unstitched,
      stock: stockOf(r), low: !!r.lowStock, about: r.description || '', highlights: r.highlights || [],
      // The admin calls the Occasions page 'occasions'; the shop's page key for it is 'parties'.
      // Celebrations was merged into Festive (Dec 2026): sarees still tagged for it show on Festive.
      worlds: [...new Set((r.worlds || []).map((w) => (w === 'occasions' ? 'parties' : w === 'celebrations' ? 'festive' : w)))],
      festivals: festivalsOfTags(r.tags), weave: r.specs?.weave || 'thin', combo,
    };
  });

  // Photos: an admin photo wins; ids without one keep the bundled img/ files.
  for (const k of Object.keys(livePhotos)) delete livePhotos[k];
  for (const k of Object.keys(liveOrnPhotos)) delete liveOrnPhotos[k];
  for (const r of api.sarees) {
    const v = r.views || {};
    livePhotos[r.id] = { main: upload(v.model) || upload(r.images?.[0]), close: upload(v.close), back: upload(v.back), pallu: upload(v.pallu), detail: upload(v.detail) };
  }
  for (const o of api.ornaments) {
    const own = (o.images || []).filter(upload);
    if (own.length) liveOrnPhotos[o.id] = own;
  }

  replaceInPlace(SAREES, sarees);
  replaceInPlace(ORN, Object.fromEntries(orns.map((o) => [o.id, o])));
  replaceInPlace(OPTS, Object.fromEntries(SLOTS.map(([key]) => [key, orns.filter((o) => o.slot === key).map((o) => o.id)])));
  replaceInPlace(HAS_DETAIL, sarees.filter((s) => livePhotos[s.id]?.detail || HAS_DETAIL_BUILTIN.includes(s.id)).map((s) => s.id));
  replaceInPlace(TONE_GROUP, Object.fromEntries(sarees.map((s) => [s.id, TONE_GROUP_BUILTIN[s.id] || toneGroup(s.tone)])));
  // Featured order: the built-in order for known sarees, then the admin's order for the rest.
  const ids = sarees.map((s) => s.id);
  replaceInPlace(FEATURED_ORDER, [...FEATURED_ORDER_BUILTIN.filter((id) => ids.includes(id)), ...ids.filter((id) => !FEATURED_ORDER_BUILTIN.includes(id))]);
  return true;
}

const FEATURED_ORDER_BUILTIN = [...FEATURED_ORDER];
const TONE_GROUP_BUILTIN = { ...TONE_GROUP };
const HAS_DETAIL_BUILTIN = [...HAS_DETAIL];
