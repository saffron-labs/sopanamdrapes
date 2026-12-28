import { SITE_STATE } from '../data/site';

/**
 * Fetches the site content the owner set on /admin/content. The server already puts the live copy in the page
 * (window.__SITE__), so usually there is nothing to fetch. ?preview=1 (the admin's Preview button) loads the unsaved
 * draft instead, for a signed-in admin only, and keeps showing it for the rest of the visit.
 * The static GitHub Pages site has no API and keeps the built-in copy. Never blocks the page for long.
 */
const UNIFIED = import.meta.env.VITE_ANALYTICS === 'on';
const WAIT_MS = 2500;
const PREVIEW_KEY = 'sd-site-preview';

function wantsPreview() {
  try {
    const q = new URLSearchParams(location.search).get('preview');
    if (q === '1') sessionStorage.setItem(PREVIEW_KEY, '1');
    if (q === '0') sessionStorage.removeItem(PREVIEW_KEY);
    return sessionStorage.getItem(PREVIEW_KEY) === '1';
  } catch {
    return false;
  }
}

export function endPreview() {
  try {
    sessionStorage.removeItem(PREVIEW_KEY);
    sessionStorage.removeItem('sd-site-preview-fest');
  } catch {
    /* private mode */
  }
  const u = new URL(location.href);
  u.searchParams.delete('preview');
  u.searchParams.delete('fest');
  location.replace(u.href);
}

async function fetchSite(draft) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), WAIT_MS);
  try {
    const res = await fetch(`/api/v1/site${draft ? '?draft=1' : ''}`, { credentials: draft ? 'same-origin' : 'omit', signal: ctl.signal });
    return res.ok ? (await res.json()).content : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** @returns {Promise<any>} the content to apply, or null to keep the built-in copy */
export async function loadLiveSite() {
  if (UNIFIED && wantsPreview()) {
    const draft = await fetchSite(true);
    if (draft) {
      SITE_STATE.preview = true;
      return draft;
    }
  }
  if (typeof window !== 'undefined' && window.__SITE__) return window.__SITE__;
  return UNIFIED ? fetchSite(false) : null;
}
