import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, Executor } from '@/db/client';
import { customers, orderItems, orders, ornaments, REVIEW_STATUSES, reviews, sarees, type ReviewStatus } from '@/db/schema';
import { audit, type AdminCtx } from '@/lib/audit';
import { badRequest, conflict, forbidden, notFound } from '@/lib/errors';
import { assertCan } from '@/lib/rbac';
import { getSettings } from '@/lib/settings';

/**
 * Ratings and reviews, from verified buyers only. A customer can rate a product once an order holding it has been
 * delivered; each review waits for the shop's approval before it counts or shows. Nothing is ever seeded or invented:
 * a product with no approved review shows no rating at all.
 */

export type Kind = 'saree' | 'ornament';
const REVIEWABLE: readonly string[] = ['delivered', 'closed'];
const PAGE = 10;

export const kindOf = (productId: string): Kind | null => (/^SA\d{5}$/.test(productId) ? 'saree' : /^OR\d{5}$/.test(productId) ? 'ornament' : null);

/** "Asha Krishnan" → "Asha K." Only a first name and an initial are ever shown. */
export function displayName(full: string): string {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'Verified buyer';
  const first = parts[0]!.slice(0, 24);
  const last = parts.length > 1 ? ` ${parts[parts.length - 1]![0]!.toUpperCase()}.` : '';
  return first[0]!.toUpperCase() + first.slice(1) + last;
}

const avg1 = (sum: number, n: number) => (n ? Math.round((sum / n) * 10) / 10 : 0);

/** { SA00001: { avg: 4.3, count: 12 } } for every product with at least one approved review. For cards and the catalogue. */
export async function ratingSummaries(ex: Executor): Promise<Record<string, { avg: number; count: number }>> {
  const rows = await ex.select({ productId: reviews.productId, n: sql<number>`count(*)::int`, sum: sql<number>`sum(${reviews.rating})::int` })
    .from(reviews).where(eq(reviews.status, 'approved')).groupBy(reviews.productId);
  return Object.fromEntries(rows.map((r) => [r.productId, { avg: avg1(Number(r.sum), Number(r.n)), count: Number(r.n) }]));
}

/** The public rating block of one product: summary, star split and the newest approved reviews. */
export async function productReviews(db: Db, productId: string, page = 1) {
  const kind = kindOf(productId);
  if (!kind) throw badRequest('Unknown product');
  const where = and(eq(reviews.kind, kind), eq(reviews.productId, productId), eq(reviews.status, 'approved'));
  const [split, list] = await Promise.all([
    db.select({ rating: reviews.rating, n: sql<number>`count(*)::int` }).from(reviews).where(where).groupBy(reviews.rating),
    db.select({ id: reviews.id, rating: reviews.rating, title: reviews.title, body: reviews.body, author: reviews.authorName, city: reviews.city, reply: reviews.reply, createdAt: reviews.createdAt })
      .from(reviews).where(where).orderBy(desc(reviews.createdAt)).limit(PAGE).offset((Math.max(1, page) - 1) * PAGE),
  ]);
  const dist: Record<string, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let count = 0; let sum = 0;
  for (const r of split) { dist[r.rating] = Number(r.n); count += Number(r.n); sum += r.rating * Number(r.n); }
  return { productId, summary: { avg: avg1(sum, count), count, dist }, reviews: list, page, more: page * PAGE < count };
}

type Bought = { kind: Kind; productId: string; name: string; orderId: string; orderNumber: string; deliveredAt: Date | null; city: string };

/** Products this customer received (delivered or closed orders), newest first, one entry per product. */
async function boughtItems(db: Db, customerId: string): Promise<Bought[]> {
  const rows = await db.select({ kind: orderItems.kind, productId: orderItems.productId, name: orderItems.name, orderId: orders.id, orderNumber: orders.number, deliveredAt: orders.deliveredAt, address: orders.address })
    .from(orderItems).innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(and(eq(orders.customerId, customerId), inArray(orders.status, REVIEWABLE as never[])))
    .orderBy(desc(orders.createdAt));
  const seen = new Set<string>();
  const out: Bought[] = [];
  for (const r of rows) {
    if (seen.has(r.productId)) continue;
    seen.add(r.productId);
    out.push({ kind: r.kind, productId: r.productId, name: r.name, orderId: r.orderId, orderNumber: r.orderNumber, deliveredAt: r.deliveredAt, city: r.address?.city ?? '' });
  }
  return out;
}

/** For the account panel: what the customer can rate, and the reviews they already wrote. */
export async function myReviews(db: Db, customerId: string) {
  const [bought, mine, s] = await Promise.all([
    boughtItems(db, customerId),
    db.select().from(reviews).where(eq(reviews.customerId, customerId)).orderBy(desc(reviews.createdAt)),
    getSettings(db),
  ]);
  const byProduct = new Map(mine.map((r) => [r.productId, r]));
  return {
    open: s.reviewsOpen,
    items: bought.map((b) => {
      const r = byProduct.get(b.productId);
      return {
        kind: b.kind, productId: b.productId, name: b.name, orderNumber: b.orderNumber, deliveredAt: b.deliveredAt,
        review: r ? { rating: r.rating, title: r.title, body: r.body, status: r.status, reply: r.reply } : null,
      };
    }),
  };
}

export const reviewInput = z.object({
  productId: z.string().regex(/^(SA|OR)\d{5}$/),
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().max(80).default(''),
  body: z.string().trim().max(1500).default(''),
}).strict();

/**
 * Writes or updates the customer's review of a product they received. An edited review goes back to the queue.
 * Links in the text are refused, so reviews cannot carry spam.
 */
export async function submitReview(db: Db, customerId: string, raw: z.input<typeof reviewInput>) {
  const input = reviewInput.parse(raw);
  const s = await getSettings(db);
  if (!s.reviewsOpen) throw conflict('Reviews are paused for now');
  if (/https?:\/\/|www\.|\.com\b/i.test(`${input.title} ${input.body}`)) throw badRequest('Please leave links out of your review');
  const bought = (await boughtItems(db, customerId)).find((b) => b.productId === input.productId);
  if (!bought) throw forbidden('You can rate a product once your order with it has been delivered');
  const [c] = await db.select({ name: customers.name }).from(customers).where(eq(customers.id, customerId));
  const [addr] = await db.select({ address: orders.address }).from(orders).where(eq(orders.id, bought.orderId));
  const authorName = displayName(c?.name || addr?.address?.name || '');
  const values = {
    kind: bought.kind, productId: input.productId, customerId, orderId: bought.orderId, rating: input.rating,
    title: input.title, body: input.body, authorName, city: bought.city.slice(0, 40), status: 'pending' as const,
  };
  const [row] = await db.insert(reviews).values(values)
    .onConflictDoUpdate({
      target: [reviews.customerId, reviews.kind, reviews.productId],
      set: { rating: values.rating, title: values.title, body: values.body, authorName, status: 'pending', rejectReason: null, moderatedBy: null, moderatedAt: null, updatedAt: new Date() },
    }).returning();
  return { review: { productId: row!.productId, rating: row!.rating, title: row!.title, body: row!.body, status: row!.status } };
}

// ───────────── Admin ─────────────

export async function listReviewsAdmin(db: Db, ctx: AdminCtx, status: ReviewStatus, page = 1) {
  assertCan(ctx.role, 'reviews.moderate');
  const rows = await db.select({ r: reviews, orderNumber: orders.number, customerName: customers.name, phone: customers.phone })
    .from(reviews).innerJoin(orders, eq(orders.id, reviews.orderId)).innerJoin(customers, eq(customers.id, reviews.customerId))
    .where(eq(reviews.status, status)).orderBy(status === 'pending' ? reviews.createdAt : desc(reviews.updatedAt)).limit(30).offset((Math.max(1, page) - 1) * 30);
  const sIds = rows.filter((x) => x.r.kind === 'saree').map((x) => x.r.productId);
  const oIds = rows.filter((x) => x.r.kind === 'ornament').map((x) => x.r.productId);
  const [sn, on, counts] = await Promise.all([
    sIds.length ? db.select({ id: sarees.id, name: sarees.name }).from(sarees).where(inArray(sarees.id, sIds)) : [],
    oIds.length ? db.select({ id: ornaments.id, name: ornaments.name }).from(ornaments).where(inArray(ornaments.id, oIds)) : [],
    db.select({ status: reviews.status, n: sql<number>`count(*)::int` }).from(reviews).groupBy(reviews.status),
  ]);
  const names = new Map([...sn, ...on].map((p) => [p.id, p.name]));
  return {
    counts: Object.fromEntries(REVIEW_STATUSES.map((st) => [st, Number(counts.find((c) => c.status === st)?.n ?? 0)])) as Record<ReviewStatus, number>,
    rows: rows.map(({ r, orderNumber, customerName, phone }) => ({ ...r, productName: names.get(r.productId) ?? r.productId, orderNumber, customerName, phone })),
  };
}

export async function moderateReview(db: Db, ctx: AdminCtx, id: string, action: 'approve' | 'reject', reason = '') {
  assertCan(ctx.role, 'reviews.moderate');
  return db.transaction(async (tx) => {
    const [before] = await tx.select().from(reviews).where(eq(reviews.id, id)).for('update');
    if (!before) throw notFound('Review not found');
    const status: ReviewStatus = action === 'approve' ? 'approved' : 'rejected';
    const [after] = await tx.update(reviews).set({ status, rejectReason: action === 'reject' ? reason.trim().slice(0, 200) || null : null, moderatedBy: ctx.email, moderatedAt: new Date() })
      .where(eq(reviews.id, id)).returning();
    await audit(tx, ctx, `review.${action}`, 'review', id, { status: before.status }, { status: after!.status, reason: after!.rejectReason });
    return after!;
  });
}

export async function replyToReview(db: Db, ctx: AdminCtx, id: string, reply: string) {
  assertCan(ctx.role, 'reviews.moderate');
  const text = reply.trim().slice(0, 600);
  const [after] = await db.update(reviews).set({ reply: text }).where(eq(reviews.id, id)).returning();
  if (!after) throw notFound('Review not found');
  await audit(db, ctx, 'review.reply', 'review', id, undefined, { reply: text });
  return after;
}
