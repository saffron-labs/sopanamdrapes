import { applyLiveCatalogue } from '../data/catalog';
import { setLiveSale } from './festive';

/**
 * Loads what the owner set in the admin (sarees, accessories, prices, stock, photos) from /api/v1/catalog and
 * swaps it into the catalogue before the first render. Only the unified build (same origin as the API,
 * VITE_ANALYTICS=on) can do this. The static GitHub Pages site has no API and keeps the built-in catalogue.
 * The first visitor after a quiet spell can wait a few seconds for the server to wake up, so it gets two tries. If both
 * fail the built-in catalogue stays; checkout still prices everything on the server.
 */
const UNIFIED = import.meta.env.VITE_ANALYTICS === 'on';
const TRIES_MS = [6000, 6000];

export async function loadLiveCatalogue() {
  if (!UNIFIED) return false;
  for (const wait of TRIES_MS) {
    const api = await fetchCatalogue(wait);
    if (!api) continue;
    // Outside the fetch's try/catch on purpose: a bug here must reach the console, not look like a slow network.
    const applied = applyLiveCatalogue(api);
    if (applied) setLiveSale(api.sale);
    return applied;
  }
  console.error('[catalogue] the live catalogue did not load, showing the built-in one');
  return false;
}

async function fetchCatalogue(wait) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), wait);
  try {
    const res = await fetch('/api/v1/catalog', { credentials: 'omit', signal: ctl.signal });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
