import DEFAULTS from '../../backend/src/lib/site-defaults.json';
import { COLLECTION_PAGES, NAV } from './pages';
import { saree } from './catalog';

// ───────────── Site content (admin → storefront) ─────────────
// Words, photos and contact details the owner edits on /admin/content. The built-in copy (site-defaults.json) is
// shared with the admin, so the site looks the same before anything is saved. main.jsx calls applySite() once, before
// the first render, and SITE, NAV and COLLECTION_PAGES are updated IN PLACE so every page sees the owner's copy.

const clone = (v) => JSON.parse(JSON.stringify(v));
export const SITE = clone(DEFAULTS);

/** Set while the owner previews an unpublished draft (?preview=1). */
export const SITE_STATE = { preview: false };

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
/** Built-in values fill anything missing, and anything of the wrong type is ignored. */
function merge(base, live) {
  if (isObj(base)) {
    if (!isObj(live)) return clone(base);
    return Object.fromEntries(Object.keys(base).map((k) => [k, merge(base[k], live[k])]));
  }
  if (Array.isArray(base)) return Array.isArray(live) ? clone(live) : clone(base);
  return typeof live === typeof base ? live : base;
}

const MENU_PATHS = {
  bridal: '/bridal.html', festive: '/festive.html', celebrations: '/celebrations.html', parties: '/occasions.html',
  everyday: '/everyday.html', ornaments: '/accessories.html', styling: '/styling-room.html',
};

/** @param {any} content  the `content` of GET /api/v1/site, or window.__SITE__ */
export function applySite(content) {
  if (!isObj(content)) return false;
  const next = merge(DEFAULTS, content);
  Object.keys(SITE).forEach((k) => delete SITE[k]);
  Object.assign(SITE, next);

  // Menu: the owner's order, labels and hidden pages.
  const menu = SITE.menu.filter((m) => MENU_PATHS[m.key] && !m.hidden).map((m) => [MENU_PATHS[m.key], m.label]);
  if (menu.length) NAV.splice(0, NAV.length, ...menu);

  // Collection pages: headings and the styled lead saree.
  for (const [key, page] of Object.entries(COLLECTION_PAGES)) {
    const c = SITE.collections[key];
    if (!c) continue;
    page.title = c.title || page.title;
    page.sub = c.sub;
    // A different saree brings its own default accessories; the built-in pairing stays otherwise.
    const lead = c.leadSaree && c.leadSaree !== page.lead && saree(c.leadSaree);
    if (lead && lead.id === c.leadSaree) {
      page.lead = lead.id;
      page.set = lead.combo || {};
    }
  }
  return true;
}

/** Today in India, as YYYY-MM-DD (festival dates are India dates). */
const indiaToday = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);

/** The festival banner showing today, if any. The first one in the owner's list wins. */
export const activeFestival = () => {
  const d = indiaToday();
  return SITE.festivals.find((f) => f.start <= d && d <= f.end);
};

/** The home banner: the owner's, or today's festival banner over it. */
export function homeHero() {
  const f = activeFestival();
  const h = SITE.home.hero;
  if (!f) return { ...h, link: '/styling-room.html', festival: false };
  return {
    ...h, image: f.image || h.image, imagePhone: f.imagePhone || f.image || h.imagePhone, focus: f.focus,
    eyebrow: f.eyebrow, headline: f.headline || h.headline, button: f.button || h.button, link: f.link, festival: true,
  };
}

export function phoneHero() {
  const f = activeFestival();
  const h = SITE.home.phoneHero;
  if (!f) return h;
  return { ...h, image: f.imagePhone || f.image || h.image, tag: f.eyebrow || h.tag, headline: f.headline || h.headline, button: f.button || h.button, link: f.link };
}

export const announcement = () => activeFestival()?.announcement || SITE.announcement;

/** WhatsApp chat link to the store, with an optional first message. */
export const waLink = (text) => {
  const n = SITE.contact.whatsapp;
  if (!n) return '';
  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
};

/** Built-in photos ship in several sizes (img/x-2048.jpg → img/x-1280.jpg); uploads are one size. */
export const builtInSrcSet = (src) => {
  const m = /^img\/(.+)-2048\.jpg$/.exec(src || '');
  return m ? `img/${m[1]}-1280.jpg 1440w, img/${m[1]}-2048.jpg 2048w` : undefined;
};

export const POLICY_PAGES = [
  ['returns', '/returns.html'],
  ['shipping', '/shipping.html'],
  ['privacy', '/privacy.html'],
  ['terms', '/terms.html'],
];
