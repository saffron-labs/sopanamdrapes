import { sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db/client';
import { settings } from '@/db/schema';
import type { AdminCtx } from '@/lib/audit';
import { DEFAULT_SETTINGS, badSettings, getSettings, saveSettings } from '@/lib/settings';
import { getLiveSite } from '@/lib/site-content';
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

  it.each(['9962356655', '0', 'true', 'null', '"quoted"', '[1]'])('reads the text %s back as the same text', async (text) => {
    await updateSettings(d, ctx, { supportPhone: text, codLimitPaise: 2_000_000 });
    expect(await fresh()).toMatchObject({ supportPhone: text, codLimitPaise: 2_000_000 });
    expect(await badSettings(d)).toEqual([]);
  });

  it('a phone number stored as digits before this fix reads right, with nothing to repair', async () => {
    await d.execute(sql`insert into settings (key, value) values ('supportPhone', '"9962356655"'::jsonb), ('codLimitPaise', '2500000'::jsonb)`);
    expect(await fresh()).toMatchObject({ supportPhone: '9962356655', codLimitPaise: 2_500_000 });
  });

  it('an announcement of digits only shows on the site', async () => {
    await store('announcement', '2027');
    expect((await getPublicCatalogue(d)).announcement).toBe('2027');
    expect((await getLiveSite(d, { fresh: true })).announcement).toBe('2027');
  });

  it('saves nothing when one value does not hold, and names it', async () => {
    // The database changes one value on its way in, so it can't read back as saved.
    await d.execute(sql`create function spoil() returns trigger language plpgsql as $$ begin if new.key = 'codFeePaise' then new.value := '1'::jsonb; end if; return new; end $$`);
    await d.execute(sql`create trigger spoil before insert or update on settings for each row execute function spoil()`);
    await expect(updateSettings(d, ctx, { codLimitPaise: 2_500_000, codFeePaise: 5000 })).rejects.toThrow('Nothing was saved, because Cash on delivery fee could not be stored');
    expect(await d.select().from(settings)).toEqual([]);
    expect(await fresh()).toEqual(DEFAULT_SETTINGS);
  });

  it('says a stored value is written the wrong way, not that text needs a number', async () => {
    await store('supportPhone', 5);
    await store('codLimitPaise', 'a lot');
    expect((await badSettings(d)).map((b) => b.why).sort()).toEqual(['Cash on delivery limit needs a whole number', 'Support phone is not written the right way']);
  });
});
