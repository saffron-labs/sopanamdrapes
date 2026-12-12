import { useEffect, useState } from 'react';

/**
 * Looks the owner set in the admin (photo + accessories for Classic pairing, Light touch, Full bridal), per saree:
 * { SA00001: { light: { photo, ornaments: ['OR00009'] } } }
 *
 * Only the unified build (same origin as the API, VITE_ANALYTICS=on) can read them. The static GitHub Pages site has no
 * API, so it keeps the built-in photos and pairings. Any failure also falls back to the built-ins.
 */
const UNIFIED = import.meta.env.VITE_ANALYTICS === 'on';
let pending;

function load() {
  if (!UNIFIED) return Promise.resolve({});
  if (!pending) {
    pending = fetch('/api/v1/catalog', { credentials: 'omit' })
      .then((r) => (r.ok ? r.json() : {}))
      .then((b) => (b && typeof b.styleLooks === 'object' && b.styleLooks) || {})
      .catch(() => ({}));
  }
  return pending;
}

export function useStyleLooks() {
  const [looks, setLooks] = useState({});
  useEffect(() => {
    let live = true;
    load().then((l) => live && setLooks(l));
    return () => {
      live = false;
    };
  }, []);
  return looks;
}
