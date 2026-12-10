// First-party, anonymous visit tracking for the owner's Intelligence Room.
// Random ids only. No IP, no cookies. Runs only in the unified build (VITE_ANALYTICS=on),
// and never for a browser that opened the site with ?notrack=1 (use it on the owner's own devices).
const ON = import.meta.env.VITE_ANALYTICS === 'on';
const IDLE_MS = 30 * 60 * 1000;
const rid = () => {
  const a = new Uint8Array(10);
  (globalThis.crypto || window.msCrypto).getRandomValues(a);
  return Array.from(a, (b) => (b % 36).toString(36)).join('') + Date.now().toString(36);
};
const safe = (fn, fallback) => { try { return fn(); } catch { return fallback; } };

function enabled() {
  if (!ON || typeof window === 'undefined') return false;
  const q = new URLSearchParams(window.location.search).get('notrack');
  if (q === '1') safe(() => localStorage.setItem('sd-no-track', '1'));
  if (q === '0') safe(() => localStorage.removeItem('sd-no-track'));
  if (safe(() => localStorage.getItem('sd-no-track'), null) === '1') return false;
  return navigator.doNotTrack !== '1';
}
const active = enabled();

function ids() {
  let vid = safe(() => localStorage.getItem('sd-vid'), null);
  const fresh = !vid;
  if (!vid) { vid = rid(); safe(() => localStorage.setItem('sd-vid', vid)); }
  const now = Date.now();
  let sid = safe(() => sessionStorage.getItem('sd-sid'), null);
  const last = Number(safe(() => sessionStorage.getItem('sd-sat'), 0));
  let isNew = safe(() => sessionStorage.getItem('sd-new'), null) === '1';
  if (!sid || now - last > IDLE_MS) {
    sid = rid(); isNew = fresh;
    safe(() => { sessionStorage.setItem('sd-sid', sid); sessionStorage.setItem('sd-new', isNew ? '1' : '0'); });
  }
  safe(() => sessionStorage.setItem('sd-sat', String(now)));
  return { sid, vid, isNew };
}

const device = () => (window.innerWidth < 768 ? 'mobile' : window.innerWidth < 1100 ? 'tablet' : 'desktop');
const refHost = () => {
  const r = safe(() => new URL(document.referrer).host, '');
  return r && r !== window.location.host ? r : '';
};

function send(url, payload) {
  safe(() => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), keepalive: true, credentials: 'omit' }).catch(() => {}));
}

export function track(type, extra = {}) {
  if (!active) return;
  const { sid, vid, isNew } = ids();
  const utm = new URLSearchParams(window.location.search).get('utm_source') || undefined;
  const payload = { sid, vid, type, path: window.location.pathname.slice(0, 200), isNew, device: device(), ref: refHost() || undefined, utm };
  for (const [k, v] of Object.entries(extra)) if (v !== undefined && v !== null && v !== '') payload[k] = v;
  send('/api/v1/track', payload);
}

let beat = 0;
export function startHeartbeat() {
  if (!active || beat) return;
  beat = window.setInterval(() => { if (!document.hidden) track('heartbeat'); }, 20000);
}

/** Phone numbers are sent only when a visitor types one into a form. */
export function submitLead({ name, phone, via, converted, valuePaise }) {
  if (!active || !/^[6-9]\d{9}$/.test(phone || '')) return;
  const { vid } = ids();
  send('/api/v1/lead', { name: (name || '').slice(0, 80), phone, via: via || 'hold', vid, converted: converted || undefined, valuePaise: valuePaise || undefined });
}
