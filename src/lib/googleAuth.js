/**
 * Google sign-in. It is OFF unless VITE_GOOGLE_CLIENT_ID is set at build time, so the live
 * GitHub Pages site (which has no API behind it) is unchanged until the backend is deployed.
 *
 * The API must be on the SAME origin as the storefront: the session is a SameSite=Lax cookie.
 * VITE_API_BASE is only for local development against another port.
 */
export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';
export const googleEnabled = GOOGLE_CLIENT_ID !== '';
const API = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '');

let gsiPromise;
/** Loads Google's script once. Resolves to window.google, rejects if it is blocked or offline. */
export function loadGsi() {
  if (!gsiPromise) {
    gsiPromise = new Promise((resolve, reject) => {
      if (window.google?.accounts?.id) return resolve(window.google);
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = () => resolve(window.google);
      s.onerror = () => {
        gsiPromise = undefined;
        reject(new Error('Google sign-in could not load'));
      };
      document.head.appendChild(s);
    });
  }
  return gsiPromise;
}

async function api(path, init) {
  const res = await fetch(`${API}/api/v1${path}`, { credentials: 'include', ...init });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error?.message || 'Something went wrong. Please try again');
  return body;
}

export const signInWithGoogleCredential = (credential) =>
  api('/auth/google', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ credential }) }).then((b) => b.customer);

/** The signed-in customer, or null when there is no valid session. */
export const fetchSession = () => api('/me').then((b) => b.customer).catch(() => null);

export const signOutSession = () => api('/auth/logout', { method: 'POST' }).catch(() => {});
