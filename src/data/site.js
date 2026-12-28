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
export const indiaToday = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);

const LOOK = { theme: 'none', decor: 'none', bar: 'festival' };
const POPUP = { on: false, image: '', eyebrow: '', headline: '', text: '', button: 'Shop the offer', link: '/festive.html', code: '', delay: 4, where: 'all', repeat: 'once' };
const SALE_RULE = { percent: 0, appliesTo: 'all', worlds: [], label: '', countdown: false };

/** A festival with every newer field filled in (banners saved before the festive look, pop-up and sale have none). */
const withFestiveDefaults = (f) => ({
  ...f,
  look: { ...LOOK, ...(isObj(f.look) ? f.look : {}) },
  popup: { ...POPUP, ...(isObj(f.popup) ? f.popup : {}) },
  sale: { ...SALE_RULE, ...(isObj(f.sale) ? f.sale : {}) },
});

const PREVIEW_FEST = 'sd-site-preview-fest';
/** In a draft preview, ?fest=<id> shows that festival even before its dates (the admin's "Preview this festival"). */
function previewFestivalId() {
  if (!SITE_STATE.preview) return null;
  try {
    const sp = new URLSearchParams(location.search);
    const q = sp.get('fest');
    if (q) sessionStorage.setItem(PREVIEW_FEST, q);
    else if (sp.get('preview') === '1') sessionStorage.removeItem(PREVIEW_FEST);
    return sessionStorage.getItem(PREVIEW_FEST);
  } catch {
    return null;
  }
}

/** The festival running today (or the one being previewed). The first one in the owner's list wins. */
export const activeFestival = () => {
  const d = indiaToday();
  const list = Array.isArray(SITE.festivals) ? SITE.festivals : [];
  const forced = previewFestivalId();
  const f = (forced && list.find((x) => x.id === forced)) || list.find((x) => x.start <= d && d <= x.end);
  return f ? withFestiveDefaults(f) : undefined;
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

/** "ends in 3 days", "ends tomorrow", "last day today". */
export function endsIn(endsOn) {
  const days = Math.round((Date.parse(`${endsOn}T00:00:00Z`) - Date.parse(`${indiaToday()}T00:00:00Z`)) / 86400_000);
  if (days <= 0) return 'last day today';
  if (days === 1) return 'ends tomorrow';
  return `ends in ${days} days`;
}

/** The announcement strip: the festival's (with its offer countdown, if asked for), or the everyday one. */
export function announcement() {
  const f = activeFestival();
  const text = f?.announcement || SITE.announcement;
  if (!f || !f.sale.countdown || f.sale.percent <= 0) return text;
  const offer = `${f.sale.label || f.name} ${endsIn(f.end)}`;
  return text ? `${text} · ${offer}` : `${f.sale.percent}% off: ${offer}`;
}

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
