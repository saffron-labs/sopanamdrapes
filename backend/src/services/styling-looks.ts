import { eq, inArray } from 'drizzle-orm';
import type { Db, Executor } from '@/db/client';
import { LOOK_KEYS, ornaments, sarees, settings, type LookKey } from '@/db/schema';
import { audit, type AdminCtx } from '@/lib/audit';
import { badRequest, notFound } from '@/lib/errors';
import { assertCan } from '@/lib/rbac';

// The three Styling Room looks of a saree (Classic pairing, Light touch, Full bridal): a photo and one accessory per type.
// Kept as one row of the settings table, so turning this on needs no database migration.
export type StylingLook = { photo?: string; ornaments: string[] };
export type StylingLooks = Record<string, Partial<Record<LookKey, StylingLook>>>;

const ROW = 'stylingLooks';

function clean(v: unknown): StylingLooks {
  const out: StylingLooks = {};
  if (!v || typeof v !== 'object') return out;
  for (const [id, looks] of Object.entries(v as Record<string, unknown>)) {
    if (!/^SA\d{5}$/.test(id) || !looks || typeof looks !== 'object') continue;
    for (const k of LOOK_KEYS) {
      const l = (looks as Record<string, { photo?: unknown; ornaments?: unknown } | undefined>)[k];
      if (!l) continue;
      const pieces = Array.isArray(l.ornaments) ? l.ornaments.filter((o): o is string => typeof o === 'string') : [];
      const photo = typeof l.photo === 'string' && l.photo ? l.photo : undefined;
      if (photo || pieces.length) (out[id] ??= {})[k] = { ...(photo ? { photo } : {}), ornaments: pieces };
    }
  }
  return out;
}

export async function getStylingLooks(ex: Executor): Promise<StylingLooks> {
  const [row] = await ex.select({ value: settings.value }).from(settings).where(eq(settings.key, ROW));
  return clean(row?.value);
}

/** Saves one look. Without a photo and accessories the look goes back to the Styling Room's own pairing. */
export async function saveStylingLook(db: Db, ctx: AdminCtx, sareeId: string, look: string, next: StylingLook): Promise<StylingLook | null> {
  assertCan(ctx.role, 'catalog.write');
  if (!(LOOK_KEYS as readonly string[]).includes(look)) throw badRequest('Unknown look');
  if (next.photo && !/^(https:\/\/|\/(images|media)\/)/.test(next.photo)) throw badRequest('That photo cannot be used');
  const key = look as LookKey;
  const ids = [...new Set(next.ornaments)];
  return db.transaction(async (tx) => {
    const [s] = await tx.select({ id: sarees.id }).from(sarees).where(eq(sarees.id, sareeId));
    if (!s) throw notFound('Saree not found');
    const found = ids.length ? await tx.select({ id: ornaments.id, slot: ornaments.slot }).from(ornaments).where(inArray(ornaments.id, ids)) : [];
    if (found.length !== ids.length) throw badRequest('One of the accessories does not exist');
    if (new Set(found.map((o) => o.slot)).size !== found.length) throw badRequest('Pick one accessory of each type');
    // Hold the row, so two looks saved at the same moment both stay.
    await tx.insert(settings).values({ key: ROW, value: {}, updatedBy: ctx.email }).onConflictDoNothing();
    const [row] = await tx.select({ value: settings.value }).from(settings).where(eq(settings.key, ROW)).for('update');
    const all = clean(row?.value);
    const before = all[sareeId]?.[key] ?? null;
    const saved: StylingLook | null = next.photo || ids.length ? { ...(next.photo ? { photo: next.photo } : {}), ornaments: ids } : null;
    const mine = { ...all[sareeId] };
    if (saved) mine[key] = saved; else delete mine[key];
    if (Object.keys(mine).length) all[sareeId] = mine; else delete all[sareeId];
    await tx.update(settings).set({ value: all, updatedBy: ctx.email, updatedAt: new Date() }).where(eq(settings.key, ROW));
    await audit(tx, ctx, 'saree.styling_look', 'saree', sareeId, { look, ...before }, { look, ...saved });
    return saved;
  });
}
