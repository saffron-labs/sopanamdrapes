import { ORN, saree } from '../data/catalog';

/**
 * Checkout against the server: prices from /api/v1/quote, orders saved by /api/v1/orders, online payment through
 * Razorpay Checkout and confirmed by /api/v1/payments/verify (the signed webhook stays the source of truth).
 *
 * Only the unified build has the API. The static GitHub Pages copy has none, so it keeps the old browser-only
 * order and never claims a payment was taken.
 */
export const serverCheckout = import.meta.env.VITE_ANALYTICS === 'on' || !!import.meta.env.VITE_API_BASE;
const API = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '');

export class CheckoutError extends Error {
  constructor(message, code, status) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function call(path, { body, headers, method = 'POST' } = {}) {
  let res;
  try {
    res = await fetch(`${API}/api/v1${path}`, {
      method,
      credentials: 'include',
      headers: { 'content-type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new CheckoutError('You seem to be offline. Check your connection and try again', 'offline', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new CheckoutError(data?.error?.message || 'Something went wrong. Please try again', data?.error?.code, res.status);
  return data;
}

const ORN_BY_NAME = () => Object.fromEntries(Object.values(ORN).map((o) => [o.name, o.id]));

/**
 * Bag lines as the server's "looks". The client sends only ids and quantities; every amount comes from the server.
 * Looks added before ornament ids were kept on the bag line are matched back by accessory name.
 */
export function bagToLooks(bag) {
  let byName;
  return bag.map((b) => {
    if (b.kind === 'orn') return { sareeId: null, ornamentIds: [b.oid], qty: 1 };
    let ids = Array.isArray(b.oids) ? b.oids : null;
    if (!ids) {
      byName ??= ORN_BY_NAME();
      ids = (b.names || []).map((n) => byName[n]);
      // Never drop an accessory quietly: the shopper would be charged less and sent less than they chose.
      if (ids.some((id) => !id)) {
        const name = saree(b.sid)?.name || 'a saree';
        throw new CheckoutError(`Please remove ${name} from your bag and add it again, so its accessories come with it`, 'stale_bag', 0);
      }
    }
    return { sareeId: b.sid, ornamentIds: [...new Set(ids)], qty: 1 };
  });
}

/** Server price for the bag: { lines, subtotalPaise, bundleDiscountPaise, shippingPaise, codFeePaise, totalPaise, stockIssues, ... }. */
export const quoteBag = async (bag, paymentMethod, promoCode) => call('/quote', { body: { looks: bagToLooks(bag), paymentMethod, ...(promoCode ? { promoCode } : {}) } });

/** What each bag line costs after the server's look discount, in paise, by bag index. */
export function lineTotals(quote) {
  const out = [];
  for (const l of quote?.lines || []) out[l.lookIndex] = (out[l.lookIndex] || 0) + l.unitPricePaise * l.qty - l.discountPaise;
  return out;
}

export const savedAddresses = () => call('/addresses', { method: 'GET' }).then((r) => (Array.isArray(r) ? r : r?.addresses || [])).catch(() => []);

const same = (a, b) => (a || '').trim().toLowerCase().replace(/\s+/g, ' ') === (b || '').trim().toLowerCase().replace(/\s+/g, ' ');

/** Reuses a saved address that matches what was typed, otherwise saves a new one. Resolves to its id. */
export async function addressId(form) {
  const saved = await savedAddresses();
  const hit = saved.find((a) => a.pincode === form.pin && same(a.line1, form.address) && same(a.city, form.city) && same(a.name, form.name) && a.phone?.endsWith(form.phone));
  if (hit) return hit.id;
  const r = await call('/addresses', {
    body: { name: form.name, phone: form.phone, line1: form.address.slice(0, 160), city: form.city, state: form.state, pincode: form.pin },
  });
  return r.address.id;
}

/** Places the order. The same key on a retry returns the same order instead of a second one. */
export const createOrder = async ({ bag, paymentMethod, addressId: id, note, promoCode }, key) =>
  call('/orders', { body: { looks: bagToLooks(bag), paymentMethod, addressId: id, ...(note ? { note } : {}), ...(promoCode ? { promoCode } : {}) }, headers: { 'idempotency-key': key } });

export const verifyPayment = (body) => call('/payments/verify', { body });

/** Lets go of an unpaid order the shopper walked away from (frees its stock now instead of in 30 minutes). Never throws. */
export const dropUnpaidOrder = (id) => call(`/orders/${id}/cancel`, { body: { reason: 'Changed at checkout' } }).catch(() => {});

export const newKey = () => (crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);

let rzpPromise;
/** Loads Razorpay Checkout once. */
export function loadRazorpay() {
  if (!rzpPromise) {
    rzpPromise = new Promise((resolve, reject) => {
      if (window.Razorpay) return resolve(window.Razorpay);
      const s = document.createElement('script');
      s.src = 'https://checkout.razorpay.com/v1/checkout.js';
      s.async = true;
      s.onload = () => (window.Razorpay ? resolve(window.Razorpay) : reject(new Error('no Razorpay')));
      s.onerror = () => {
        rzpPromise = undefined;
        reject(new CheckoutError('The payment window could not load. Check your connection and try again', 'offline', 0));
      };
      document.head.appendChild(s);
    });
  }
  return rzpPromise;
}

/**
 * Opens the Razorpay window for an order the server created.
 * Resolves with Razorpay's { razorpay_payment_id, razorpay_order_id, razorpay_signature } after a successful payment,
 * resolves null if the shopper closes the window without paying, and rejects if the window cannot open.
 */
export async function payOnline({ payment, order, customer, method }) {
  const Razorpay = await loadRazorpay();
  return new Promise((resolve, reject) => {
    let settled = false;
    const rzp = new Razorpay({
      key: payment.keyId,
      order_id: payment.razorpayOrderId,
      amount: payment.amountPaise,
      currency: payment.currency || 'INR',
      name: 'Sopanam Drapes',
      description: `Order ${order.number}`,
      prefill: { name: customer.name, contact: '+91' + customer.phone, ...(customer.email ? { email: customer.email } : {}), ...(method ? { method } : {}) },
      notes: { order: order.number },
      theme: { color: '#6e1b2b' },
      handler: (r) => {
        settled = true;
        resolve(r);
      },
      modal: {
        ondismiss: () => {
          if (!settled) resolve(null);
        },
      },
    });
    // A failed attempt keeps Razorpay's window open so the shopper can try another way; closing it lands in ondismiss.
    try {
      rzp.open();
    } catch {
      reject(new CheckoutError('The payment window could not open. Please try again', 'payment_failed', 0));
    }
  });
}

/** A first guess at the state from the PIN code's first digits. The shopper can always change it. */
const PIN_STATES = [
  [11, 11, 'Delhi'], [12, 13, 'Haryana'], [14, 15, 'Punjab'], [16, 16, 'Chandigarh'], [17, 17, 'Himachal Pradesh'],
  [18, 19, 'Jammu and Kashmir'], [20, 28, 'Uttar Pradesh'], [30, 34, 'Rajasthan'], [36, 39, 'Gujarat'], [40, 44, 'Maharashtra'],
  [45, 48, 'Madhya Pradesh'], [49, 49, 'Chhattisgarh'], [50, 50, 'Telangana'], [51, 53, 'Andhra Pradesh'], [56, 59, 'Karnataka'],
  [60, 64, 'Tamil Nadu'], [67, 69, 'Kerala'], [70, 74, 'West Bengal'], [75, 77, 'Odisha'], [78, 78, 'Assam'], [80, 85, 'Bihar'],
];
const PIN_EXACT = { 403: 'Goa', 605: 'Puducherry', 737: 'Sikkim', 744: 'Andaman and Nicobar Islands', 194: 'Ladakh', 248: 'Uttarakhand', 249: 'Uttarakhand', 263: 'Uttarakhand', 244: 'Uttarakhand', 246: 'Uttarakhand', 247: 'Uttarakhand', 814: 'Jharkhand', 815: 'Jharkhand', 816: 'Jharkhand', 822: 'Jharkhand', 825: 'Jharkhand', 826: 'Jharkhand', 827: 'Jharkhand', 828: 'Jharkhand', 829: 'Jharkhand', 831: 'Jharkhand', 832: 'Jharkhand', 833: 'Jharkhand', 834: 'Jharkhand', 835: 'Jharkhand' };

export function stateForPin(pin) {
  if (!/^[1-9]\d{5}$/.test(pin)) return '';
  const three = Number(pin.slice(0, 3));
  if (PIN_EXACT[three]) return PIN_EXACT[three];
  const two = Number(pin.slice(0, 2));
  return PIN_STATES.find(([a, b]) => two >= a && two <= b)?.[2] || '';
}

export const STATES = [
  'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir',
  'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya',
  'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
];
