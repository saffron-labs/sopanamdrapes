import { applyLiveCatalogue } from '../data/catalog';
import { setLiveSale } from './festive';

/**
 * Loads what the owner set in the admin (sarees, accessories, prices, stock, photos) from /api/v1/catalog and
 * swaps it into the catalogue before the first render. Only the unified build (same origin as the API,
 * VITE_ANALYTICS=on) can do this. The static GitHub Pages site has no API and keeps the built-in catalogue.
 * A slow or failing API never blocks the page for more than a moment: the built-in catalogue stays.
 */
const UNIFIED = import.meta.env.VITE_ANALYTICS === 'on';
const WAIT_MS = 2500;

export async function loadLiveCatalogue() {
  if (!UNIFIED) return false;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), WAIT_MS);
  try {
    const res = await fetch('/api/v1/catalog', { credentials: 'omit', signal: ctl.signal });
    if (!res.ok) return false;
    const api = await res.json();
    const applied = applyLiveCatalogue(api);
    if (applied) setLiveSale(api.sale);
    return applied;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
