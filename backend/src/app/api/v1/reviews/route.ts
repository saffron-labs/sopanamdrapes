import { route, json } from '@/lib/http';
import { badRequest } from '@/lib/errors';
import { productReviews, reviewInput, submitReview } from '@/services/reviews';

export const dynamic = 'force-dynamic';

/** Approved reviews of one product: GET /api/v1/reviews?product=SA00001&page=1 */
export const GET = route({ limit: { name: 'reviews', max: 120, windowSec: 60 } }, async ({ db, query }) => {
  const id = query.get('product') ?? '';
  if (!/^(SA|OR)\d{5}$/.test(id)) throw badRequest('Unknown product');
  const page = Math.min(50, Math.max(1, Number(query.get('page')) || 1));
  return json(await productReviews(db, id, page), 200, { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=120' });
});

/** A signed-in customer rates something they received. It shows on the site once the shop approves it. */
export const POST = route({ auth: 'customer', body: reviewInput, limit: { name: 'review-write', max: 20, windowSec: 3600 } }, ({ db, session, body }) =>
  submitReview(db, session.customerId, body));
