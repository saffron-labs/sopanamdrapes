import type { ZodError } from 'zod';

/** Form field to what the person sees on the form. Anything else is split into words: "supportEmail" becomes "Support email". */
const NAMES: Record<string, string> = {
  mrpPaise: 'Price (MRP)', pricePaise: 'Price', discountPercent: 'Discount', discountStartsAt: 'Discount start', discountEndsAt: 'Discount end',
  codLimitPaise: 'Cash on delivery limit', codFeePaise: 'Cash on delivery fee', shippingFlatPaise: 'Shipping charge', freeShippingOverPaise: 'Free shipping from',
  bundlePercent: 'Look discount', bundleMinPieces: 'Pieces needed for the look discount', maxQtyPerLook: 'Most pieces of one look', returnWindowDays: 'Return window',
  reservationMinutes: 'Minutes to hold unpaid stock', dispatchDays: 'Days to pack', keralaDaysMin: 'Kerala delivery, fastest', keralaDaysMax: 'Kerala delivery, slowest',
  indiaDaysMin: 'Rest of India delivery, fastest', indiaDaysMax: 'Rest of India delivery, slowest', lowStockThreshold: 'Low stock alert', worlds: 'Shown in', line1: 'Address',
  minSubtotalPaise: 'Smallest order', maxDiscountPaise: 'Largest discount', usageLimit: 'Total uses', perCustomerLimit: 'Uses per customer',
};

/** One field, as the person sees it on the form. */
export const settingName = (key: string): string => NAMES[key] ?? words(key);

function words(s: string): string {
  const w = s.replace(/Paise$/, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase();
  return w.charAt(0).toUpperCase() + w.slice(1);
}

function nameOf(path: readonly PropertyKey[]): string {
  const key = path.filter((p): p is string => typeof p === 'string').at(-1);
  return key ? settingName(key) : '';
}

type Issue = ZodError['issues'][number];
/** Zod's own wording, as opposed to a message written next to the rule in our code. */
const BUILT_IN = /^(Invalid|Too (small|big)|Unrecognized|Required|Expected)/;

function sentence(i: Issue): string {
  const name = nameOf(i.path);
  if (!BUILT_IN.test(i.message)) return name && !i.message.toLowerCase().includes(name.toLowerCase()) ? `${name}: ${i.message}` : i.message;
  const it = name || 'One of the fields';
  const x = i as Issue & { minimum?: number; maximum?: number; origin?: string; format?: string };
  // Money is stored in paise; people type rupees.
  const money = /Paise$/.test(String(i.path.at(-1) ?? ''));
  const amount = (n: number) => (money ? `₹${(n / 100).toLocaleString('en-IN')}` : n.toLocaleString('en-IN'));
  if (i.code === 'too_small' && x.minimum != null) {
    const min = Number(x.minimum);
    if (x.origin === 'string') return min <= 1 ? `${it} is empty` : `${it} needs at least ${min} characters`;
    if (x.origin === 'array') return min <= 1 ? `${it}: choose at least one` : `${it}: choose at least ${min}`;
    return `${it} must be ${amount(min)} or more`;
  }
  if (i.code === 'too_big' && x.maximum != null) {
    const max = Number(x.maximum);
    if (x.origin === 'string') return `${it} can be ${max} characters at most`;
    if (x.origin === 'array') return `${it}: choose ${max} at most`;
    return `${it} must be ${amount(max)} or less`;
  }
  if (i.code === 'invalid_type') return /expected (number|int)/.test(i.message) ? `${it} needs a whole number` : /received (undefined|null)/.test(i.message) ? `${it} is missing` : `${it} is not written the right way`;
  if (i.code === 'invalid_format') return x.format === 'email' ? `${it} is not a complete email address` : `${it} is not written the right way`;
  return `${it} is not valid`;
}

/** A form's mistakes in plain words, one sentence per field. */
export function explain(e: { issues: Issue[] }, max = 4): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const i of e.issues) {
    const key = i.path.join('.');
    if (key && seen.has(key)) continue;
    seen.add(key);
    out.push(sentence(i));
  }
  const more = out.length - max;
  return out.slice(0, max).join('. ') + (more > 0 ? `. And ${more} more` : '');
}
