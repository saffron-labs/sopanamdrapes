import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db/client';
import { settings } from '@/db/schema';
import type { AdminCtx } from '@/lib/audit';
import { DEFAULT_SETTINGS, badSettings, getSettings, saveSettings } from '@/lib/settings';
import { updateSettings } from '@/services/admin-misc';
import { getPublicCatalogue } from '@/services/catalogue';
import { freshDb } from './helpers';

let d: Db;
const ctx: AdminCtx = { id: '00000000-0000-0000-0000-000000000001', email: 'owner@test.dev', role: 'owner', ip: '1.1.1.1', ua: 'test' };
const store = (key: string, value: unknown) => d.insert(settings).values({ key, value });
const fresh = () => getSettings(d, { fresh: true });
beforeEach(async () => { d = await freshDb(); vi.spyOn(console, 'error').mockImplementation(() => {}); });

describe('store settings', () => {
  it('keeps the COD limit that was saved', async () => {
    await updateSettings(d, ctx, { codLimitPaise: 2_500_000 });
    expect((await fresh()).codLimitPaise).toBe(2_500_000);
  });

  it('one bad stored value does not hide the others', async () => {
    await store('defaultCourier', 'a courier we dropped');
    await updateSettings(d, ctx, { codLimitPaise: 2_500_000, bundlePercent: 15 });
    expect(await fresh()).toEqual({ ...DEFAULT_SETTINGS, codLimitPaise: 2_500_000, bundlePercent: 15 });
  });

  it('a value saved earlier shows again once the bad one falls back alone', async () => {
    await store('codLimitPaise', 2_500_000);
    await store('supportEmail', '');
    expect(await fresh()).toMatchObject({ codLimitPaise: 2_500_000, supportEmail: DEFAULT_SETTINGS.supportEmail });
    expect((await getPublicCatalogue(d)).rules.codLimitPaise).toBe(2_500_000);
  });

  it('a save replaces the bad value', async () => {
    await store('returnWindowDays', 'seven');
    expect(await badSettings(d)).toEqual([{ key: 'returnWindowDays', why: expect.stringMatching(/^Return window/) }]);
    await saveSettings(d, { codLimitPaise: 2_500_000 }, 'owner@test.dev');
    const rows = Object.fromEntries((await d.select().from(settings)).map((r) => [r.key, r.value]));
    expect(rows).toEqual({ returnWindowDays: DEFAULT_SETTINGS.returnWindowDays, codLimitPaise: 2_500_000 });
    expect(await badSettings(d)).toEqual([]);
  });

  it('a save made while the built-in values showed leaves the hidden ones alone', async () => {
    await store('bundlePercent', 20);
    await updateSettings(d, ctx, { codLimitPaise: 2_500_000 });
    expect(await fresh()).toMatchObject({ bundlePercent: 20, codLimitPaise: 2_500_000 });
  });

  it('says so when a save does not hold', async () => {
    const deaf = new Proxy(d, { get: (t, k) => (k === 'insert' ? () => ({ values: () => ({ onConflictDoUpdate: async () => {} }) }) : Reflect.get(t, k)) });
    await expect(saveSettings(deaf, { codLimitPaise: 2_500_000 }, 'owner@test.dev')).rejects.toThrow('did not save');
  });
});
