import { ORN } from '../data/catalog';
import { readJson, writeJson } from '../lib/storage';

/**
 * What the shopper is looking at, so Sakhi can answer in context.
 * Ported from the live site.js: the result is published as window.SD_CTX, as
 * sessionStorage 'sd-ctx' (read by Sakhi when it opens) and as an 'sd-ctx' window event
 * (read by the Ask Sakhi launcher, which forwards it into Sakhi's iframe).
 */

const SECTIONS = [
  ['#builder', 'room', 'the Styling Room'],
  ['#picksWrap', 'jewellery', 'the jewellery for this look'],
  ['#look', 'look', 'the styled look'],
  ['#roomTeaser', 'look', 'the styled look'],
  ['.festive-mosaic', 'festivals', 'the festival collections'],
  ['#worldGrid', 'edits', 'the House Edit'],
  ['.ornaments-banner', 'ornaments', 'ornaments'],
  ['#collection', 'catalogue', 'the collection'],
  ['#edits', 'chapters', 'other collections'],
  ['#heritage', 'story', 'our story'],
  ['.banner', 'hero', 'the top of the page'],
];

/** Set by the current page: { lead, set } on collection pages, { stage } in the Styling Room. */
let pageData = {};
export function setPageContext(data) {
  pageData = data || {};
  publishSoon();
}

let page = 'index';
export function setContextPage(name) {
  page = name;
  pageData = {};
  publishSoon();
}

let focus = null;
let focusAt = 0;
let last = '';
let timer = 0;

function idFrom(el) {
  if (!el || !el.closest) return null;
  const c = el.closest('[data-ctx]');
  if (c) {
    const [kind, id] = c.dataset.ctx.split(':');
    return { kind, id };
  }
  const a = el.closest('a[href*="style=SA"]');
  if (a) {
    const m = a.getAttribute('href').match(/style=(SA\d{5})/);
    if (m) return { kind: 'saree', id: m[1] };
  }
  const im = el.closest('img[src*="img/orn/OR"]');
  if (im) {
    const m = im.getAttribute('src').match(/(OR\d{5})/);
    if (m) return { kind: 'orn', id: m[1] };
  }
  return null;
}

function currentSection() {
  const y = innerHeight * 0.45;
  for (const [sel, key, label] of SECTIONS) {
    for (const el of document.querySelectorAll(sel)) {
      const r = el.getBoundingClientRect();
      if (r.height && r.top <= y && r.bottom >= y) return { el, key, label };
    }
  }
  return null;
}

function build() {
  const sec = currentSection();
  const ctx = { page, section: sec ? sec.key : 'page', label: sec ? sec.label : '' };
  if (pageData.lead) {
    const set = pageData.set || {};
    ctx.lead = pageData.lead;
    ctx.leadSel = Object.fromEntries(Object.values(set).filter((id) => ORN[id]).map((id) => [ORN[id].slot, id]));
  }
  if (sec) {
    const ids = [...new Set([...sec.el.querySelectorAll('[data-ctx]')].map((e) => e.dataset.ctx))].slice(0, 8);
    if (ids.length) ctx.items = ids;
  }
  if (focus && Date.now() - focusAt < 45000) ctx.focus = focus;
  if (pageData.stage) {
    ctx.section = 'room';
    ctx.stage = pageData.stage;
  }
  ctx.bag = readJson('sd-bag', [])
    .map((b) => (b.kind === 'orn' ? b.oid : b.sid))
    .filter(Boolean);
  return ctx;
}

function publish() {
  const ctx = build();
  const key = JSON.stringify(ctx);
  if (key === last) return;
  last = key;
  window.SD_CTX = ctx;
  writeJson('sd-ctx', { ...ctx, at: Date.now() }, 'session');
  window.dispatchEvent(new CustomEvent('sd-ctx', { detail: ctx }));
}

export function publishSoon() {
  clearTimeout(timer);
  timer = setTimeout(publish, 220);
}

/** Start tracking scroll and pointer. Returns a cleanup function. */
export function startContextTracking() {
  const onPoint = (e) => {
    const f = idFrom(e.target);
    if (f) {
      focus = f;
      focusAt = Date.now();
      publishSoon();
    }
  };
  const onOver = (e) => e.pointerType === 'mouse' && onPoint(e);
  addEventListener('scroll', publishSoon, { passive: true });
  addEventListener('resize', publishSoon, { passive: true });
  document.addEventListener('pointerover', onOver, { passive: true });
  document.addEventListener('focusin', onPoint);
  document.addEventListener('pointerdown', onPoint, { passive: true });
  const first = setTimeout(publish, 400);
  return () => {
    clearTimeout(first);
    removeEventListener('scroll', publishSoon);
    removeEventListener('resize', publishSoon);
    document.removeEventListener('pointerover', onOver);
    document.removeEventListener('focusin', onPoint);
    document.removeEventListener('pointerdown', onPoint);
  };
}
