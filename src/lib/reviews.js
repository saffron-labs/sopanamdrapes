/** Ratings and reviews API. Only the unified build has an API; the static site shows no reviews. */
const API = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '');
export const reviewsLive = import.meta.env.VITE_ANALYTICS === 'on' || !!import.meta.env.VITE_API_BASE;

async function call(path, init) {
  const res = await fetch(`${API}/api/v1${path}`, { credentials: 'include', ...init });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error?.message || 'Something went wrong. Please try again');
  return body;
}

export const fetchProductReviews = (id, page = 1) => call(`/reviews?product=${encodeURIComponent(id)}&page=${page}`, { credentials: 'omit' });
export const fetchMyReviews = () => call('/reviews/mine');
export const sendReview = (data) => call('/reviews', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });

const DAY = 86_400_000;
export function ago(when, now = Date.now()) {
  const days = Math.floor((now - new Date(when).getTime()) / DAY);
  if (days < 1) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return months === 1 ? '1 month ago' : `${months} months ago`;
  return new Date(when).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
}
