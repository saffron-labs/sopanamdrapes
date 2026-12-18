// The photo to show (or send to the AI) for an accessory. Seeded accessories hold placeholder paths such as
// /images/ornaments/OR00001.png that don't exist; their real photos ship with the storefront in /img/orn/.
// No server imports here: used by admin pages and by the AI look photos.

/** Accessories whose photos ship with the storefront (public/img/orn/OR000NN.jpg and OR000NN-s.jpg). */
const BUILT_IN = /^OR000(0[1-9]|1\d|2[01])$/;

/** A photo that really exists: an upload in storage (https) or on this server's disk (/media/). */
export const isRealPhoto = (u: unknown): u is string => typeof u === 'string' && (/^https:\/\//.test(u) || /^\/media\/[^/]+$/.test(u));

/** The accessory's product photo, else the storefront's built-in photo. `small` picks the 640px thumbnail. */
export function ornamentPhoto(o: { id: string; images: string[]; shots: { product?: string } }, opts: { small?: boolean } = {}): string | undefined {
  const real = [o.shots.product, ...o.images].find(isRealPhoto);
  if (real) return real;
  return BUILT_IN.test(o.id) ? `/img/orn/${o.id}${opts.small ? '-s' : ''}.jpg` : undefined;
}
