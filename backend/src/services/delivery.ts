import { explain } from '@/lib/explain';
import { z } from 'zod';
import type { Db } from '@/db/client';
import { audit, type AdminCtx } from '@/lib/audit';
import { env } from '@/lib/env';
import { badRequest } from '@/lib/errors';
import { COURIERS, getSettings, saveSettings, type Courier } from '@/lib/settings';
import { assertCan } from '@/lib/rbac';

export const COURIER_INFO: Record<Courier, { name: string; blurb: string; keys: readonly string[] }> = {
  shiprocket: { name: 'Shiprocket', blurb: 'Aggregator: one account gives access to many couriers, pickup booking and labels.', keys: ['SHIPROCKET_EMAIL', 'SHIPROCKET_PASSWORD'] },
  delhivery: { name: 'Delhivery', blurb: 'Direct Delhivery account for pickup, AWB numbers and tracking.', keys: ['DELHIVERY_API_TOKEN'] },
  other: { name: 'Other courier', blurb: 'India Post, a local courier or hand delivery. Type the courier name when you ship.', keys: [] },
};

type PartnerRow = { id: Courier; name: string; blurb: string; enabled: boolean; isDefault: boolean; connected: boolean; missing: string[] };

export async function listPartners(db: Db, ctx: AdminCtx): Promise<PartnerRow[]> {
  assertCan(ctx.role, 'settings.write');
  const s = await getSettings(db, { fresh: true });
  const e = env() as unknown as Record<string, string | undefined>;
  return COURIERS.map((id) => {
    const missing = COURIER_INFO[id].keys.filter((k) => !e[k]);
    return { id, name: COURIER_INFO[id].name, blurb: COURIER_INFO[id].blurb, enabled: s.couriersEnabled.includes(id), isDefault: s.defaultCourier === id, connected: id !== 'other' && missing.length === 0, missing };
  });
}

const input = z.object({ enabled: z.array(z.enum(COURIERS)).min(1, 'Keep at least one delivery option on'), defaultCourier: z.enum(COURIERS) });

export async function savePartners(db: Db, ctx: AdminCtx, raw: { enabled: string[]; defaultCourier: string }): Promise<boolean> {
  assertCan(ctx.role, 'settings.write');
  const p = input.safeParse(raw);
  if (!p.success) throw badRequest(explain(p.error));
  if (!p.data.enabled.includes(p.data.defaultCourier)) throw badRequest('The default courier must be switched on');
  const { before, after, changed } = await saveSettings(db, { couriersEnabled: p.data.enabled, defaultCourier: p.data.defaultCourier }, ctx.email);
  if (changed) await audit(db, ctx, 'delivery.partners', 'settings', '', { enabled: before.couriersEnabled, default: before.defaultCourier }, { enabled: after.couriersEnabled, default: after.defaultCourier });
  return changed;
}
