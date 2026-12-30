import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setDb, type Db } from '@/db/client';
import { settings } from '@/db/schema';
import { getSettings, shownSettings, type Settings } from '@/lib/settings';
import { freshDb } from './helpers';

vi.mock('next/navigation', () => ({ redirect: (to: string) => { throw new Error(to); } }));
vi.mock('next/headers', () => ({ cookies: vi.fn(), headers: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/admin/session', () => ({ requireAdmin: async () => ({ id: '00000000-0000-0000-0000-000000000001', email: 'owner@test.dev', role: 'owner', ip: '1.1.1.1', ua: 'test' }) }));
const { saveSettingsAction } = await import('@/app/admin/actions');

let d: Db;
beforeEach(async () => { d = await freshDb(); setDb(d); });
const fresh = () => getSettings(d, { fresh: true });

/** The Settings page as it was opened, with some boxes changed by hand. */
function page(s: Settings, typed: Record<string, string> = {}, withShown = true): FormData {
  const rupees = (p: number) => String(p / 100);
  const boxes: Record<string, string> = {
    maxQtyPerLook: `${s.maxQtyPerLook}`, reservationMinutes: `${s.reservationMinutes}`, returnWindowDays: `${s.returnWindowDays}`, bundlePercent: `${s.bundlePercent}`,
    bundleMinPieces: `${s.bundleMinPieces}`, shippingFlat: rupees(s.shippingFlatPaise), freeShippingOver: rupees(s.freeShippingOverPaise), codLimit: rupees(s.codLimitPaise), codFee: rupees(s.codFeePaise),
    dispatchDays: `${s.dispatchDays}`, keralaDaysMin: `${s.keralaDaysMin}`, keralaDaysMax: `${s.keralaDaysMax}`, indiaDaysMin: `${s.indiaDaysMin}`, indiaDaysMax: `${s.indiaDaysMax}`,
    supportEmail: s.supportEmail, supportPhone: s.supportPhone, ...(s.checkoutOpen && { checkoutOpen: 'on' }), ...(s.codEnabled && { codEnabled: 'on' }), ...(s.reviewsOpen && { reviewsOpen: 'on' }), ...typed,
  };
  const f = new FormData();
  if (withShown) f.set('shown', shownSettings(s));
  for (const [k, v] of Object.entries(boxes)) f.set(k, v);
  return f;
}
const press = async (f: FormData) => decodeURIComponent(await saveSettingsAction(f).then(() => '', (e: Error) => e.message));

describe('the Settings page', () => {
  it('saves the COD limit that was typed, and a phone number of digits only', async () => {
    expect(await press(page(await fresh(), { codLimit: '25000', supportPhone: '9962356655' }))).toContain('ok=Settings saved');
    expect(await fresh()).toMatchObject({ codLimitPaise: 2_500_000, supportPhone: '9962356655' });
  });

  it('a page opened earlier writes only the box that was changed on it', async () => {
    const opened = await fresh();
    await d.insert(settings).values([{ key: 'bundlePercent', value: 20 }, { key: 'supportPhone', value: '9962356655' }, { key: 'checkoutOpen', value: false }]);
    await press(page(opened, { codLimit: '25000' }));
    expect(await fresh()).toMatchObject({ codLimitPaise: 2_500_000, bundlePercent: 20, supportPhone: '9962356655', checkoutOpen: false });
  });

  it('a page from before this check saves nothing and says why', async () => {
    await d.insert(settings).values({ key: 'bundlePercent', value: 20 });
    expect(await press(page(await fresh(), { codLimit: '25000', bundlePercent: '10' }, false))).toContain('err=Nothing was saved, because this page was opened before an update');
    expect(await fresh()).toMatchObject({ codLimitPaise: 500_000, bundlePercent: 20 });
  });

  it('every box on the page is compared with what it showed', async () => {
    const s = await fresh();
    const said = await press(page(s));
    expect(await d.select().from(settings)).toEqual([]);
    expect(said).toContain('ok=Nothing was changed');
    expect(said).not.toMatch(/saved/i);
  });

  it('an empty box is still a mistake, not a setting left alone', async () => {
    expect(await press(page(await fresh(), { codLimit: '' }))).toContain('err=Cash on delivery limit needs a whole number');
  });
});
