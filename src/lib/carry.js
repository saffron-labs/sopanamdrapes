import { prefersReducedMotion } from './scroll';

/**
 * Carrying a saree photo into the Styling Room: the clicked card remembers its
 * photo and position; the room glides that photo onto its stage. While a carry
 * is in flight the page curtain stays down, so the photo is the transition.
 */
let pending = null;
let lastCarryAt = 0;

export function prepareCarry(img) {
  if (!img || prefersReducedMotion()) return;
  const r = img.getBoundingClientRect();
  if (!r.width || r.bottom < 0 || r.top > innerHeight) return;
  lastCarryAt = Date.now();
  pending = { src: img.currentSrc || img.src, rect: r, at: lastCarryAt };
}

/** The room takes the carry once (if it is fresh). */
export function takeCarry() {
  const c = pending;
  pending = null;
  return c && Date.now() - c.at < 1500 ? c : null;
}

/** For the page change a card click caused: true once, then cleared, so later page changes get the curtain. */
export function carryJustStarted() {
  const fresh = Date.now() - lastCarryAt < 1500;
  lastCarryAt = 0;
  return fresh;
}
