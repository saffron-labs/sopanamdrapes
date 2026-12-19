import { RULES } from '../data/catalog';
import { readString, writeString } from './storage';

/**
 * Delivery estimate, from the numbers in Store settings (and the Shipping policy): working days to pack, then days in
 * transit for Kerala (pincodes 67xxxx-69xxxx) or the rest of India. Sundays are skipped. It is an estimate, and the
 * wording on the page says so.
 */
export const PIN_KEY = 'sd-pin';
export const validPin = (pin) => /^[1-9]\d{5}$/.test(pin || '');
export const isKerala = (pin) => /^6[7-9]/.test(pin || '');

export const savedPin = () => {
  const p = readString(PIN_KEY) || '';
  return validPin(p) ? p : '';
};
export const savePin = (pin) => writeString(PIN_KEY, pin);

function addWorkingDays(from, n) {
  const d = new Date(from);
  let left = n;
  while (left > 0) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0) left--;
  }
  return d;
}

/** { from, to, region, min, max } for a pincode, or for "anywhere in India" when there is none. */
export function estimate(pin, now = new Date()) {
  const dl = RULES.delivery || { dispatchDays: 2, kerala: [2, 4], india: [4, 8] };
  const kerala = isKerala(pin);
  const [min, max] = kerala ? dl.kerala : dl.india;
  const start = new Date(now);
  // Orders after 4 PM are packed from the next working day.
  const late = start.getHours() >= 16 ? 1 : 0;
  return {
    region: pin ? (kerala ? 'Kerala' : 'India') : null,
    min: dl.dispatchDays + min,
    max: dl.dispatchDays + max,
    from: addWorkingDays(start, dl.dispatchDays + min + late),
    to: addWorkingDays(start, dl.dispatchDays + max + late),
  };
}

export const shortDate = (d) => d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
