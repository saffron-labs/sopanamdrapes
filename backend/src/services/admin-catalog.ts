import { and, asc, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from '@/db/client';
import { auditLog, defaultLooks, ornamentGenerations, ornaments, orderItems, reviews, sarees, SLOTS, stockMovements, viewGenerations, WORLDS } from '@/db/schema';
import { audit, type AdminCtx } from '@/lib/audit';
import { badRequest, notFound } from '@/lib/errors';
import { assertCan } from '@/lib/rbac';
import { rowsOf } from '@/lib/sql-rows';
import { storeProductImage } from './storage';
import { orderImages, pruneViews } from './bulk-intake';
import { orderShotImages, pruneShots } from './ornament-shots';

export type Kind = 'saree' | 'ornament';
const table = (k: Kind) => (k === 'saree' ? sarees : ornaments);

// Image references end up in <img src>. Only same-site paths and https URLs: never javascript:, data: or protocol-relative URLs.
const imageRef = z.string().trim().max(500).refine((v) => (/^\/[A-Za-z0-9/_\-.]+$/.test(v) && !v.includes('..')) || /^https:\/\/[^\s"'<>]+$/.test(v), 'Image must be a /path or an https:// URL');
const lines = (max: number, len: number) => z.array(z.string().trim().min(1).max(len)).max(max);

const common = {
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(2000).default(''),
  highlights: lines(8, 160).default([]),
  mrpRupees: z.number().int().min(1).max(10_000_000),
  discountPercent: z.number().int().min(0).max(90).default(0),
  discountStartsAt: z.date().nullable().default(null),
  discountEndsAt: z.date().nullable().default(null),
  stock: z.number().int().min(0).max(100_000),
  lowStockThreshold: z.number().int().min(0).max(1000).default(5),
  images: z.array(imageRef).max(8).default([]),
  specs: z.record(z.string().trim().min(1).max(40), z.string().trim().max(200)).default({}),
  status: z.enum(['active', 'draft', 'archived']).default('draft'),
  position: z.number().int().min(0).max(100_000).default(0),
};

export const sareeInput = z.object({
  ...common,
  colour: z.string().trim().max(60).default(''),
  fabric: z.string().trim().max(80).default(''),
  blouseType: z.enum(['unstitched', 'stitched', 'none']).default('unstitched'),
  worlds: z.array(z.enum(WORLDS)).max(5).default([]),
  tags: lines(15, 40).default([]),
}).refine((v) => !v.discountStartsAt || !v.discountEndsAt || v.discountStartsAt < v.discountEndsAt, { message: 'Discount must end after it starts', path: ['discountEndsAt'] });

export const ornamentInput = z.object({
  ...common,
  slot: z.enum(SLOTS),
  material: z.string().trim().max(80).default('Fashion jewellery'),
}).refine((v) => !v.discountStartsAt || !v.discountEndsAt || v.discountStartsAt < v.discountEndsAt, { message: 'Discount must end after it starts', path: ['discountEndsAt'] });

export type SareeInput = z.infer<typeof sareeInput>;
export type OrnamentInput = z.infer<typeof ornamentInput>;

function searchConds(kind: Kind, f: { q?: string; lowStock?: boolean }) {
  const t = table(kind);
  const conds = [];
  if (f.q?.trim()) { const like = `%${f.q.trim().replace(/[%_\\]/g, '\\$&')}%`; conds.push(or(ilike(t.name, like), ilike(t.id, like))); }
  if (f.lowStock) conds.push(sql`${t.stock} <= ${t.lowStockThreshold}`);
  return conds;
}

export async function listProducts(db: Db, ctx: AdminCtx, kind: Kind, f: { q?: string; status?: string; lowStock?: boolean } = {}) {
  assertCan(ctx.role, 'catalog.read');
  const t = table(kind);
  const conds = searchConds(kind, f);
  if (f.status && ['active', 'draft', 'archived'].includes(f.status)) conds.push(eq(t.status, f.status as 'active'));
  return db.select().from(t).where(conds.length ? and(...conds) : undefined).orderBy(asc(t.position), asc(t.id));
}

export const PRODUCT_STATUSES = ['active', 'draft', 'archived'] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

/** How many products sit in each status tab, with the same search and low-stock filter as the list. */
export async function countProductsByStatus(db: Db, ctx: AdminCtx, kind: Kind, f: { q?: string; lowStock?: boolean } = {}): Promise<Record<ProductStatus, number>> {
  assertCan(ctx.role, 'catalog.read');
  const t = table(kind);
  const conds = searchConds(kind, f);
  const rows = await db.select({ status: t.status, n: sql<number>`count(*)::int` }).from(t).where(conds.length ? and(...conds) : undefined).groupBy(t.status);
  const out: Record<ProductStatus, number> = { active: 0, draft: 0, archived: 0 };
  for (const r of rows) out[r.status] = Number(r.n);
  return out;
}

export async function getProduct(db: Db, ctx: AdminCtx, kind: Kind, id: string) {
  assertCan(ctx.role, 'catalog.read');
  const t = table(kind);
  const [row] = await db.select().from(t).where(eq(t.id, id));
  if (!row) throw notFound('Product not found');
  const moves = await db.select().from(stockMovements).where(and(eq(stockMovements.productKind, kind), eq(stockMovements.productId, id))).orderBy(desc(stockMovements.createdAt)).limit(30);
  const looks = kind === 'saree' ? (await db.select().from(defaultLooks).where(eq(defaultLooks.sareeId, id))).map((l) => l.ornamentId) : [];
  return { row, moves, looks };
}

export async function nextId(db: Db, kind: Kind): Promise<string> {
  const prefix = kind === 'saree' ? 'SA' : 'OR';
  const t = table(kind);
  const [r] = await db.select({ m: sql<string | null>`max(${t.id})` }).from(t).where(sql`${t.id} ~ '^${sql.raw(prefix)}[0-9]{5}$'`);
  // Codes of deleted products are never reused: their stock ledger, wallet entries and audit rows still name them.
  const [g] = await db.select({ m: sql<string | null>`max(${auditLog.entityId})` }).from(auditLog).where(and(eq(auditLog.action, `${kind}.delete`), sql`${auditLog.entityId} ~ '^${sql.raw(prefix)}[0-9]{5}$'`));
  const top = [r?.m, g?.m].filter((m): m is string => Boolean(m)).sort().pop();
  const n = top ? Number(top.slice(2)) + 1 : 1;
  return `${prefix}${String(n).padStart(5, '0')}`;
}

export async function saveProduct(db: Db, ctx: AdminCtx, kind: Kind, raw: unknown, id?: string): Promise<string> {
  assertCan(ctx.role, 'catalog.write');
  const parsed = (kind === 'saree' ? sareeInput : ornamentInput).safeParse(raw);
  if (!parsed.success) throw badRequest(parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
  const { mrpRupees, ...rest } = parsed.data;
  const values = { ...rest, mrpPaise: mrpRupees * 100, updatedAt: new Date() };
  const t = table(kind);

  return db.transaction(async (tx) => {
    if (id) {
      const [before] = await tx.select().from(t).where(eq(t.id, id)).for('update');
      if (!before) throw notFound('Product not found');
      // Stock is changed only through adjustStock() so every change has a reason and a ledger row.
      const { stock: _ignored, ...patch } = values;
      // The Images list is the source of truth: a photo removed there also leaves its Styling Room view.
      if (kind === 'saree') {
        const views = pruneViews((before as typeof sarees.$inferSelect).views, patch.images);
        Object.assign(patch, { views, images: orderImages(views, patch.images) });
        // Leaving the bulk-upload queue by hand: the name is the admin's now, not the filename's.
        Object.assign(patch, { intake: { ...(before as typeof sarees.$inferSelect).intake, nameFromFile: false } });
      }
      // Same for ornaments: a photo removed from the list also leaves its product / worn / close-up slot.
      if (kind === 'ornament') {
        const shots = pruneShots((before as typeof ornaments.$inferSelect).shots, patch.images);
        Object.assign(patch, { shots, images: orderShotImages(shots, patch.images) });
      }
      await tx.update(t).set(patch as never).where(eq(t.id, id));
      await audit(tx, ctx, `${kind}.update`, kind, id, before, { ...patch, stock: before.stock });
      return id;
    }
    const newId = await nextId(tx as unknown as Db, kind);
    await tx.insert(t).values({ id: newId, ...values } as never);
    if (values.stock > 0) await tx.insert(stockMovements).values({ productKind: kind, productId: newId, delta: values.stock, reason: 'initial', actor: `admin:${ctx.email}` });
    await audit(tx, ctx, `${kind}.create`, kind, newId, null, values);
    return newId;
  });
}

export async function setProductStatus(db: Db, ctx: AdminCtx, kind: Kind, id: string, status: 'active' | 'draft' | 'archived') {
  assertCan(ctx.role, 'catalog.write');
  const t = table(kind);
  await db.transaction(async (tx) => {
    const [before] = await tx.select({ status: t.status }).from(t).where(eq(t.id, id)).for('update');
    if (!before) throw notFound('Product not found');
    await tx.update(t).set({ status, updatedAt: new Date() }).where(eq(t.id, id));
    await audit(tx, ctx, `${kind}.status`, kind, id, before, { status });
  });
}

export type DeleteResult = { deleted: { id: string; name: string }[]; blocked: { id: string; name: string; why: string }[] };

/**
 * Deletes products for good. Meant for test items. A product stays (and should be archived instead) when:
 * - any order has it, because invoices, refunds and returns point at it;
 * - it has customer ratings;
 * - an AI photo for it is still being made (the wallet charge would lose its photo).
 * Style suggestions, wishlists and finished AI photo rows go with it (FK cascade). The stock ledger and wallet entries
 * stay (both are append-only records), and the audit log keeps the full row, so nextId() never hands out a deleted code
 * again. Photo files stay in storage.
 */
export async function deleteProducts(db: Db, ctx: AdminCtx, kind: Kind, ids: string[]): Promise<DeleteResult> {
  assertCan(ctx.role, 'catalog.delete');
  const want = [...new Set(ids.filter((id) => /^[A-Za-z0-9_-]{1,40}$/.test(id)))].slice(0, 100);
  if (!want.length) throw badRequest('Choose at least one item to delete');
  const t = table(kind);
  return db.transaction(async (tx) => {
    const rows = await tx.select().from(t).where(inArray(t.id, want)).for('update');
    if (!rows.length) throw notFound('Those items are already gone');
    const found = rows.map((r) => r.id);
    const ordered = new Set((await tx.selectDistinct({ id: orderItems.productId }).from(orderItems).where(and(eq(orderItems.kind, kind), inArray(orderItems.productId, found)))).map((r) => r.id));
    // The reviews table comes with migration 0011, which a database may not have yet: then nothing can be rated.
    const hasReviews = rowsOf<{ ok: boolean }>(await tx.execute(sql`select to_regclass('public.reviews') is not null as ok`))[0]?.ok;
    const rated = new Set(hasReviews
      ? (await tx.selectDistinct({ id: reviews.productId }).from(reviews).where(and(eq(reviews.kind, kind), inArray(reviews.productId, found)))).map((r) => r.id)
      : []);
    const making = new Set(kind === 'saree'
      ? (await tx.selectDistinct({ id: viewGenerations.sareeId }).from(viewGenerations).where(and(inArray(viewGenerations.sareeId, found), inArray(viewGenerations.status, ['queued', 'in_progress'])))).map((r) => r.id)
      : (await tx.selectDistinct({ id: ornamentGenerations.ornamentId }).from(ornamentGenerations).where(and(inArray(ornamentGenerations.ornamentId, found), inArray(ornamentGenerations.status, ['queued', 'in_progress'])))).map((r) => r.id));
    const out: DeleteResult = { deleted: [], blocked: [] };
    for (const r of rows) {
      const why = ordered.has(r.id) ? 'it is in an order' : rated.has(r.id) ? 'it has customer ratings' : making.has(r.id) ? 'an AI photo is still being made' : '';
      if (why) { out.blocked.push({ id: r.id, name: r.name, why }); continue; }
      await tx.delete(t).where(eq(t.id, r.id));
      await audit(tx, ctx, `${kind}.delete`, kind, r.id, r, null);
      out.deleted.push({ id: r.id, name: r.name });
    }
    return out;
  });
}

/** Every stock change has a reason, an actor and a ledger row. `mode: 'set'` counts the shelf and records the difference. */
export async function adjustStock(db: Db, ctx: AdminCtx, kind: Kind, id: string, change: { mode: 'add' | 'set'; amount: number; reason: string }) {
  assertCan(ctx.role, 'stock.adjust');
  if (!Number.isInteger(change.amount) || Math.abs(change.amount) > 100_000) throw badRequest('Enter a whole number');
  if (!change.reason.trim()) throw badRequest('Say why the stock is changing (for example: new batch received, damaged, stock count)');
  const t = table(kind);
  return db.transaction(async (tx) => {
    const [row] = await tx.select({ stock: t.stock }).from(t).where(eq(t.id, id)).for('update');
    if (!row) throw notFound('Product not found');
    const next = change.mode === 'set' ? change.amount : row.stock + change.amount;
    if (next < 0) throw badRequest(`That would take stock below zero (currently ${row.stock})`);
    const delta = next - row.stock;
    if (delta === 0) return next;
    await tx.update(t).set({ stock: next, updatedAt: new Date() }).where(eq(t.id, id));
    await tx.insert(stockMovements).values({ productKind: kind, productId: id, delta, reason: 'adjust', actor: `admin:${ctx.email}`, note: change.reason.trim().slice(0, 200) });
    await audit(tx, ctx, `${kind}.stock`, kind, id, { stock: row.stock }, { stock: next, reason: change.reason });
    return next;
  });
}

export async function setDefaultLook(db: Db, ctx: AdminCtx, sareeId: string, ornamentIds: string[]) {
  assertCan(ctx.role, 'catalog.write');
  const unique = [...new Set(ornamentIds)];
  await db.transaction(async (tx) => {
    const [s] = await tx.select({ id: sarees.id }).from(sarees).where(eq(sarees.id, sareeId));
    if (!s) throw notFound('Saree not found');
    const before = (await tx.select().from(defaultLooks).where(eq(defaultLooks.sareeId, sareeId))).map((l) => l.ornamentId);
    await tx.delete(defaultLooks).where(eq(defaultLooks.sareeId, sareeId));
    if (unique.length) {
      const valid = await tx.select({ id: ornaments.id }).from(ornaments).where(sql`${ornaments.id} in ${unique}`);
      if (valid.length !== unique.length) throw badRequest('One of the accessories does not exist');
      await tx.insert(defaultLooks).values(unique.map((ornamentId) => ({ sareeId, ornamentId })));
    }
    await audit(tx, ctx, 'saree.default_look', 'saree', sareeId, before, unique);
  });
}

/** Uploads one photo and appends it to the product (first photo becomes the main one). */
export async function addProductImage(db: Db, ctx: AdminCtx, kind: Kind, id: string, bytes: Uint8Array): Promise<string> {
  assertCan(ctx.role, 'catalog.write');
  const t = table(kind);
  const [row] = await db.select({ images: t.images }).from(t).where(eq(t.id, id));
  if (!row) throw notFound('Product not found');
  if (row.images.length >= 8) throw badRequest('A product can have up to 8 photos. Remove one first');
  const url = await storeProductImage(kind, id, bytes);
  await db.transaction(async (tx) => {
    const [cur] = await tx.select({ images: t.images }).from(t).where(eq(t.id, id)).for('update');
    const next = [...(cur?.images ?? []), url].slice(0, 8);
    await tx.update(t).set({ images: next, updatedAt: new Date() }).where(eq(t.id, id));
    await audit(tx, ctx, `${kind}.image_add`, kind, id, null, { url });
  });
  return url;
}
