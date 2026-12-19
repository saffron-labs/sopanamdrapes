import { RATINGS } from '../../data/catalog';

/** Rating colour like the big marketplaces: green for 4 and up, amber for 3, red below. */
export const toneOf = (v) => (v >= 4 ? 'good' : v >= 3 ? 'ok' : 'low');
const fmt = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(v));

/**
 * "4.3 ★ | 12" from approved reviews by verified buyers. Renders nothing until a product has a real rating:
 * no rating is ever shown that a customer did not give.
 */
export function RatingBadge({ id, className = '', withCount = true }) {
  const r = RATINGS[id];
  if (!r || !r.count) return null;
  return (
    <span className={`sdr-badge ${toneOf(r.avg)} ${className}`} aria-label={`Rated ${fmt(r.avg)} out of 5 by ${r.count} verified ${r.count === 1 ? 'buyer' : 'buyers'}`}>
      <b>{fmt(r.avg)}</b>
      <span aria-hidden="true">★</span>
      {withCount && <i aria-hidden="true">| {r.count}</i>}
    </span>
  );
}

export function Stars({ value, size = 14 }) {
  return (
    <span className="sdr-stars" style={{ fontSize: size }} aria-hidden="true">
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={n <= Math.round(value) ? 'on' : ''}>★</span>
      ))}
    </span>
  );
}

export const ratingOf = (id) => RATINGS[id] || null;
export { fmt as ratingText };
