/**
 * Google sign-in. It is OFF unless VITE_GOOGLE_CLIENT_ID is set at build time, so the live
 * GitHub Pages site (which has no API behind it) is unchanged until the backend is deployed.
 *
 * The API must be on the SAME origin as the storefront: the session is a SameSite=Lax cookie.
 * VITE_API_BASE is only for local development against another port.
 */
export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';
export const googleEnabled = GOOGLE_CLIENT_ID !== '';
/** Accounts (WhatsApp code, and Google when it is set up) exist wherever the API does: the unified build or a dev API. */
export const accountsEnabled = googleEnabled || import.meta.env.VITE_ANALYTICS === 'on' || !!import.meta.env.VITE_API_BASE;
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

const post = (path, data) => api(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });

/** WhatsApp OTP: sends a 6-digit code. Resolves to { expiresInSec, resendInSec }. */
export const requestOtpCode = (phone) => post('/auth/otp/request', { phone });

/** Checks the code and starts a session. Resolves to the customer. */
export const verifyOtpCode = (phone, code) => post('/auth/otp/verify', { phone, code }).then((b) => b.customer);

/** Profile extras for the account panel: { addresses }. Never throws. */
export const fetchAccountDetails = () =>
  api('/me')
    .then((b) => ({ addresses: b.addresses || [] }))
    .catch(() => ({ addresses: [] }));

/** The account's favourites, or null when they could not be read (so nothing here is wiped by a bad connection). */
export const fetchWishlist = () => api('/wishlist').then((b) => (Array.isArray(b) ? b : null)).catch(() => null);
export const setWishOnAccount = (sareeId, on) =>
  api('/wishlist', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sareeId, on }) }).catch(() => {});

/** The customer's orders from the server, newest first. Never throws. */
export const fetchAccountOrders = () => api('/orders').then((b) => (Array.isArray(b) ? b : b?.orders || b?.data || [])).catch(() => []);

/** Saved delivery addresses. */
export const saveAddress = (address, id) =>
  api(id ? `/addresses/${id}` : '/addresses', { method: id ? 'PUT' : 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(address) }).then((b) => b.address);
export const deleteAddress = (id) => api(`/addresses/${id}`, { method: 'DELETE' });

/** One order with its timeline and tracking number. */
export const fetchOrderDetail = (id) => api(`/orders/${id}`);

/** Asks the store to cancel or take back an order. Resolves to the order as it stands now; throws with the store's reason. */
export const cancelOrder = (id, reason) => post(`/orders/${id}/cancel`, { reason });
export const requestReturn = (id, reason) => post(`/orders/${id}/return`, { reason });
