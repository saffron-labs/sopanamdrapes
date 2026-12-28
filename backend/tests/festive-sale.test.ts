import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db/client';
import { orderItems, sarees } from '@/db/schema';
import type { AdminCtx } from '@/lib/audit';
import { activeSale, endOfIndiaDay, withSale } from '@/lib/festive-sale';
import { DEFAULT_SITE, clearSiteCache, festivalSchema, type SiteContent } from '@/lib/site-content';
import { getPublicCatalogue } from '@/services/catalogue';
import { createOrder, quote } from '@/services/orders';
import { adminPublishSite } from '@/services/site-content';
import { freshDb } from './helpers';
import { makeCustomer, R, seedCatalogue, setSetting } from './fixtures';

const owner: AdminCtx = { id: '00000000-0000-0000-0000-000000000001', email: 'owner@shop.test', role: 'owner', ip: '1.1.1.1', ua: 'vitest' };
const india = (d = new Date()) => new Date(d.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);
const shift = (iso: string, days: number) => new Date(new Date(`${iso}T00:00:00Z`).getTime() + days * 86400_000).toISOString().slice(0, 10);

function onam(sale: Partial<SiteContent['festivals'][number]['sale']>, start = india(), end = india()) {
  return festivalSchema.parse({
    id: 'onam2027', name: 'Onam', start, end, image: 'img/x.jpg', imagePhone: '', focus: '50% 50%', eyebrow: '', headline: 'Onam',
    button: 'Shop', link: '/festive.html', announcement: '', sale: { percent: 20, ...sale },
  });
}
const site = (...f: SiteContent['festivals']): SiteContent => ({ ...DEFAULT_SITE, festivals: f });
const product = (mrp: number, disc = 0) => ({ id: 'X', name: 'x', mrpPaise: R(mrp), discountPercent: disc, discountStartsAt: null, discountEndsAt: null });

describe('festive sale rules', () => {
  it('runs only on the festival dates, India time', () => {
    const today = india();
    expect(activeSale(site(onam({})))?.percent).toBe(20);
    expect(activeSale(site(onam({}, shift(today, 1), shift(today, 5))))).toBeNull();
    expect(activeSale(site(onam({}, shift(today, -5), shift(today, -1))))).toBeNull();
    expect(activeSale(site(onam({ percent: 0 })))).toBeNull();
    expect(endOfIndiaDay('2027-09-05').toISOString()).toBe('2027-09-05T18:30:00.000Z');
  });

  it('never adds to a product discount: the bigger one wins', () => {
    const sale = activeSale(site(onam({})))!;
    const t = { kind: 'saree', worlds: ['festive'] } as const;
    expect(withSale(product(1000), t, sale).festive).toBe(true);
    expect(withSale(product(1000, 10), t, sale).discountPercent).toBe(20);
    const own = withSale(product(1000, 30), t, sale);
    expect(own.festive).toBe(false);
    expect(own.discountPercent).toBe(30);
  });

  it('can be limited to sarees, accessories or some collections', () => {
    const only = (s: Parameters<typeof onam>[0]) => activeSale(site(onam(s)))!;
    expect(withSale(product(1000), { kind: 'ornament' }, only({ appliesTo: 'sarees' })).festive).toBe(false);
    expect(withSale(product(1000), { kind: 'saree', worlds: [] }, only({ appliesTo: 'accessories' })).festive).toBe(false);
    expect(withSale(product(1000), { kind: 'saree', worlds: ['everyday'] }, only({ worlds: ['bridal'] })).festive).toBe(false);
    expect(withSale(product(1000), { kind: 'saree', worlds: ['bridal', 'festive'] }, only({ worlds: ['bridal'] })).festive).toBe(true);
    expect(withSale(product(1000), { kind: 'ornament' }, only({ worlds: ['bridal'] })).festive).toBe(true);
  });
});

describe('festive sale in the shop and at checkout', () => {
  let d: Db;
  beforeEach(async () => {
    d = await freshDb();
    clearSiteCache();
    await seedCatalogue(d);
    await setSetting(d, 'codLimitPaise', R(50_000));
    await d.update(sarees).set({ worlds: ['festive'] }).where(eq(sarees.id, 'SA00007'));
  });

  it('shows festive prices in the catalogue and charges the same at checkout', async () => {
    await adminPublishSite(d, owner, site(onam({ label: 'Onam offer' })));
    const cat = await getPublicCatalogue(d);
    expect(cat.sale).toMatchObject({ label: 'Onam offer', percent: 20 });
    const kasavu = cat.sarees.find((s) => s.id === 'SA00007')!;
    expect(kasavu).toMatchObject({ pricePaise: R(2399), discountPercent: 20, festive: true });
    const necklace = cat.ornaments.find((o) => o.id === 'OR00001')!;
    expect(necklace.pricePaise).toBe(R(1999));

    const looks = [{ sareeId: 'SA00007', ornamentIds: ['OR00001'], qty: 1 }];
    const q = await quote(d, { looks, paymentMethod: 'cod' });
    expect(q.subtotalPaise).toBe(R(2399) + R(1999));

    const me = await makeCustomer(d);
    const r = await createOrder(d, { customer: me.customer, addressId: me.addressId, paymentMethod: 'cod', looks });
    const lines = await d.select().from(orderItems).where(eq(orderItems.orderId, r.order.id));
    expect(lines.find((l) => l.productId === 'SA00007')!.unitPricePaise).toBe(R(2399));
  });

  it('leaves prices alone outside the dates and with no sale', async () => {
    const today = india();
    await adminPublishSite(d, owner, site(onam({}, shift(today, 2), shift(today, 9))));
    const cat = await getPublicCatalogue(d);
    expect(cat.sale).toBeNull();
    expect(cat.sarees.find((s) => s.id === 'SA00007')!.pricePaise).toBe(R(2999));
  });
});
