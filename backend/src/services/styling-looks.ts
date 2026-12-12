// The Styling Room's three looks (Classic pairing, Light touch, Full bridal) per saree: a photo uploaded by hand and the
// accessories that go in the look. Nothing set means the storefront keeps its built-in photo and pairing for that look.
import { eq, inArray } from 'drizzle-orm';
import type { Db } from '@/db/client';
import { LOOK_KEYS, ornaments, sarees, type LookKey, type StyleLooks } from '@/db/schema';
import { audit, type AdminCtx } from '@/lib/audit';
import { badRequest, notFound } from '@/lib/errors';
import { assertCan } from '@/lib/rbac';
import { storeProductImage } from './storage';

export const isLookKey = (v: unknown): v is LookKey => typeof v === 'string' && (LOOK_KEYS as readonly string[]).includes(v);

export type LookInput = {
  /** Accessory ids, at most one per type. */
  ornaments: string[];
  /** New photo bytes; replaces the current one. */
  photo?: Uint8Array;
  /** Take the photo away so the storefront shows its own again. */
  removePhoto?: boolean;
};

/** Saves one look. A look with no photo and no accessories is deleted so the storefront falls back to its defaults. */
export async function saveStylingLook(db: Db, ctx: AdminCtx, sareeId: string, key: LookKey, input: LookInput): Promise<void> {
  assertCan(ctx.role, 'catalog.write');
  if (!/^SA\d{5}$/.test(sareeId)) throw badRequest('Invalid saree');
  const ids = [...new Set(input.ornaments)];
  if (ids.length > 7 || ids.some((i) => !/^OR\d{5}$/.test(i))) throw badRequest('Invalid accessories');
  if (ids.length) {
    const found = await db.select({ id: ornaments.id, slot: ornaments.slot }).from(ornaments).where(inArray(ornaments.id, ids));
    if (found.length !== ids.length) throw badRequest('One of the accessories does not exist');
    if (new Set(found.map((f) => f.slot)).size !== found.length) throw badRequest('A look can have only one accessory of each type');
  }
  const [exists] = await db.select({ id: sarees.id }).from(sarees).where(eq(sarees.id, sareeId));
  if (!exists) throw notFound('Saree not found');
  const url = input.photo?.length ? await storeProductImage('saree', sareeId, input.photo) : undefined;

  await db.transaction(async (tx) => {
    const [cur] = await tx.select({ looks: sarees.stylingLooks }).from(sarees).where(eq(sarees.id, sareeId)).for('update');
    if (!cur) throw notFound('Saree not found');
    const photo = url ?? (input.removePhoto ? undefined : cur.looks[key]?.photo);
    const next: StyleLooks = { ...cur.looks };
    if (!photo && !ids.length) delete next[key];
    else next[key] = { ...(photo ? { photo } : {}), ornaments: ids };
    await tx.update(sarees).set({ stylingLooks: next, updatedAt: new Date() }).where(eq(sarees.id, sareeId));
    await audit(tx, ctx, 'saree.styling_look', 'saree', sareeId, cur.looks[key] ?? null, next[key] ?? null);
  });
}

/** What the storefront receives: only active accessories, and only looks that have something set. */
export function publicStylingLooks(looks: StyleLooks, activeOrnaments: Set<string>): StyleLooks {
  const out: StyleLooks = {};
  for (const k of LOOK_KEYS) {
    const l = looks[k];
    if (!l) continue;
    const orn = (l.ornaments ?? []).filter((id) => activeOrnaments.has(id));
    if (l.photo || orn.length) out[k] = { ...(l.photo ? { photo: l.photo } : {}), ornaments: orn };
  }
  return out;
}
