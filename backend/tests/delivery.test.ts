import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db/client';
import type { AdminCtx } from '@/lib/audit';
import { getSettings } from '@/lib/settings';
import { listPartners, savePartners } from '@/services/delivery';
import { freshDb } from './helpers';

let d: Db;
const ctx: AdminCtx = { id: '00000000-0000-0000-0000-000000000001', email: 'owner@test.dev', role: 'owner', ip: '1.1.1.1', ua: 'test' };
beforeEach(async () => { d = await freshDb(); });

describe('delivery partners', () => {
  it('starts with Shiprocket as the default, not connected', async () => {
    const p = await listPartners(d, ctx);
    expect(p.find((x) => x.id === 'shiprocket')).toMatchObject({ enabled: true, isDefault: true, connected: false });
  });
  it('saves the enabled couriers and default', async () => {
    expect(await savePartners(d, ctx, { enabled: ['delhivery', 'other'], defaultCourier: 'delhivery' })).toBe(true);
    expect(await savePartners(d, ctx, { enabled: ['delhivery', 'other'], defaultCourier: 'delhivery' })).toBe(false);
    const s = await getSettings(d, { fresh: true });
    expect(s.couriersEnabled).toEqual(['delhivery', 'other']);
    expect(s.defaultCourier).toBe('delhivery');
  });
  it('refuses a default that is switched off, or no couriers at all', async () => {
    await expect(savePartners(d, ctx, { enabled: ['delhivery'], defaultCourier: 'shiprocket' })).rejects.toThrow(/default/);
    await expect(savePartners(d, ctx, { enabled: [], defaultCourier: 'shiprocket' })).rejects.toThrow();
  });
  it('is owner only', async () => {
    await expect(savePartners(d, { ...ctx, role: 'staff' }, { enabled: ['other'], defaultCourier: 'other' })).rejects.toThrow();
  });
});
