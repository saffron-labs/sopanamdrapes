import { saree } from '../../data/catalog';

/** Order progress, in the order a parcel moves. */
export const ORDER_STEPS = [
  ['placed', 'Placed'],
  ['packed', 'Packed'],
  ['shipped', 'Shipped'],
  ['delivered', 'Delivered'],
];

const STATUS_LABEL = {
  pending_payment: 'Awaiting payment',
  placed: 'Placed',
  confirmed: 'Confirmed',
  packed: 'Packed',
  shipped: 'On the way',
  delivered: 'Delivered',
  return_requested: 'Return requested',
  returned: 'Returned',
  cancelled: 'Cancelled',
  closed: 'Delivered',
};

/** How far along the tracker an order is: 0..3, or -1 for cancelled / returned. */
export function stepIndex(status) {
  if (['cancelled', 'returned', 'return_requested'].includes(status)) return -1;
  if (status === 'delivered' || status === 'closed') return 3;
  if (status === 'shipped') return 2;
  if (status === 'packed') return 1;
  return 0;
}

export const statusLabel = (status) => STATUS_LABEL[status] || 'Placed';
export const statusTone = (status) => (stepIndex(status) === -1 ? 'off' : stepIndex(status) === 3 ? 'done' : 'live');

/** Orders from the server and orders kept in this browser, in one shape, newest first. */
export function mergeOrders(serverOrders, localOrders) {
  const fromServer = serverOrders.map((o) => ({
    key: o.id,
    serverId: o.id,
    ref: o.number || o.id.slice(0, 8).toUpperCase(),
    at: new Date(o.createdAt),
    status: o.status,
    total: (o.totalPaise || 0) / 100,
    count: o.itemCount || o.sarees?.length || 1,
    thumbs: (o.sarees || []).map((s) => s.productId).filter((id) => saree(id)),
    names: (o.sarees || []).map((s) => s.name),
  }));
  const fromDevice = localOrders.map((o) => {
    const items = o.items || [];
    return {
      key: 'local-' + o.id,
      ref: o.id,
      at: o.date ? new Date(o.date) : null,
      dateText: o.date,
      status: (o.status || 'placed').toLowerCase() === 'confirmed' ? 'confirmed' : (o.status || 'placed').toLowerCase(),
      total: o.total || 0,
      count: items.length,
      thumbs: items.filter((i) => i.sid).map((i) => i.sid),
      names: items.map((i) => (i.sid ? saree(i.sid)?.name : i.names?.[0]) || 'Item'),
      eta: o.estDelivery,
      payment: o.paymentMethod,
    };
  });
  return [...fromServer, ...fromDevice].sort((a, b) => (b.at?.getTime?.() || 0) - (a.at?.getTime?.() || 0));
}

export const orderDate = (o) =>
  o.at && !Number.isNaN(o.at.getTime()) ? o.at.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : o.dateText || '';

/* ---------- Style profile (shared with Sakhi: public/assets/stylist.js reads sd-sakhi-profile) ---------- */

export const PROFILE_KEY = 'sd-sakhi-profile';

export const SKIN_TONES = [
  ['fair', 'Fair', '#f2d7c3'],
  ['light', 'Light', '#e6bf9c'],
  ['wheatish', 'Wheatish', '#d2a073'],
  ['medium', 'Medium', '#b5804f'],
  ['dusky', 'Dusky', '#8a5735'],
  ['deep', 'Deep', '#5a3722'],
];
export const UNDERTONES = [
  ['warm', 'Warm', 'Gold suits me'],
  ['cool', 'Cool', 'Silver suits me'],
  ['neutral', 'Neutral', 'Both work'],
];
export const BUILDS = [
  ['petite', 'Petite'],
  ['slim', 'Slim'],
  ['average', 'Average'],
  ['athletic', 'Athletic'],
  ['curvy', 'Curvy'],
  ['plus', 'Plus size'],
];
export const OCCASIONS = [
  ['bride', 'My wedding'],
  ['wedding-guest', 'A wedding I am attending'],
  ['onam-vishu', 'Onam, Vishu, Thiruvathira'],
  ['festival', 'Deepavali, Christmas, Perunnal'],
  ['party', 'Party or reception'],
  ['temple', 'Temple or pooja'],
  ['office', 'Office or work event'],
  ['everyday', 'Everyday'],
];
export const JEWELLERY = [
  ['temple', 'Temple gold'],
  ['kundan-polki', 'Kundan and polki'],
  ['pearl', 'Pearl'],
  ['oxidised', 'Oxidised silver'],
  ['minimal', 'Minimal'],
  ['statement', 'Statement'],
];
export const BUDGETS = [
  [3000, 'Under ₹3,000'],
  [6000, 'Under ₹6,000'],
  [10000, 'Under ₹10,000'],
  [20000, 'Under ₹20,000'],
  [0, 'No limit'],
];
/** Colour families of the collection (the `col` keys Sakhi's engine scores). */
export const COLOURS = [
  ['maroon', 'Maroon', '#7a1f2b'],
  ['wine', 'Wine', '#5c1a2e'],
  ['emerald', 'Emerald', '#0f4d3a'],
  ['blue', 'Blue', '#2c4f8c'],
  ['mustard', 'Mustard', '#d4a23a'],
  ['rust', 'Rust', '#b5542d'],
  ['peach', 'Peach', '#f0b59a'],
  ['ivory', 'Ivory', '#f3ebd9'],
];

/** How many of the style questions are answered, for the "x of 7" ring. */
export function profileProgress(p) {
  const keys = ['occasion', 'skinTone', 'undertone', 'heightCm', 'build', 'jewellery', 'colours'];
  const done = keys.filter((k) => (Array.isArray(p[k]) ? p[k].length : p[k] !== undefined && p[k] !== null && p[k] !== '')).length;
  return { done, total: keys.length };
}
