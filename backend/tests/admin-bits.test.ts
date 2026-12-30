import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from '@/db/client';
import { leads, orders } from '@/db/schema';
import { explain } from '@/lib/explain';
import { recordLead } from '@/services/analytics';
import { getPublicCatalogue, shareProduct } from '@/services/catalogue';
import { createOrder, getOrderDetail, transitionOrder } from '@/services/orders';
import { getStylingLooks, saveStylingLook } from '@/services/styling-looks';
import { freshDb } from './helpers';
import { makeCustomer, seedCatalogue } from './fixtures';

let d: Db;
const owner = { adminId: '00000000-0000-0000-0000-000000000001', email: 'o@x.in', role: 'owner' } as unknown as Parameters<typeof saveStylingLook>[1];
beforeEach(async () => { d = await freshDb(); await seedCatalogue(d); });

describe('form mistakes in plain words', () => {
  const s = z.object({ codLimitPaise: z.number().int().min(10_000), supportEmail: z.string().email(), name: z.string().min(1), note: z.string().min(3, 'Tell us why') });
  it('names the field and the limit people type', () => {
    const r = s.safeParse({ codLimitPaise: 100, supportEmail: 'x', name: '', note: 'a' });
    expect(explain(r.error!)).toBe('Cash on delivery limit must be ₹100 or more. Support email is not a complete email address. Name is empty. Note: Tell us why');
  });
  it('says when a number or a field is missing', () => {
    expect(explain(s.safeParse({ codLimitPaise: NaN, name: 'x', note: 'abc' }).error!)).toBe('Cash on delivery limit needs a whole number. Support email is missing');
  });
});

describe('Styling Room looks', () => {
  it('are saved for the shop, one accessory per type, and can be cleared', async () => {
    await saveStylingLook(d, owner, 'SA00007', 'light', { photo: 'https://cdn.test/a.jpg', ornaments: ['OR00007'] });
    await saveStylingLook(d, owner, 'SA00007', 'bridal', { ornaments: ['OR00001', 'OR00007'] });
    expect((await getPublicCatalogue(d)).styleLooks).toEqual({ SA00007: { light: { photo: 'https://cdn.test/a.jpg', ornaments: ['OR00007'] }, bridal: { ornaments: ['OR00001', 'OR00007'] } } });
    await expect(saveStylingLook(d, owner, 'SA00007', 'light', { ornaments: ['OR00001', 'OR00003'] })).rejects.toThrow(/one accessory of each type/);
    await expect(saveStylingLook(d, owner, 'SA00007', 'light', { photo: 'javascript:alert(1)', ornaments: [] })).rejects.toThrow(/photo/);
    await saveStylingLook(d, owner, 'SA00007', 'light', { ornaments: [] });
    expect(await getStylingLooks(d)).toEqual({ SA00007: { bridal: { ornaments: ['OR00001', 'OR00007'] } } });
  });
});

describe('orders and customers', () => {
  const place = async () => {
    const me = await makeCustomer(d);
    const r = await createOrder(d, { customer: me.customer, addressId: me.addressId, paymentMethod: 'cod', idempotencyKey: 'k-12345678', looks: [{ sareeId: 'SA00007', ornamentIds: [], qty: 1 }] });
    return r.order;
  };
  it('a return marked by the store has a request to approve', async () => {
    const o = await place();
    for (const [to, opts] of [['confirmed', {}], ['packed', {}], ['shipped', { carrier: 'X', awb: '1' }], ['delivered', {}], ['return_requested', { note: 'Called us' }]] as const) await transitionOrder(d, o.id, to, { type: 'admin', id: 'x' }, opts);
    expect((await getOrderDetail(d, { id: o.id }))?.returnRequest?.reason).toBe('Called us');
  });
  it('a lead counts as a sale only when there is an order', async () => {
    await recordLead(d, { name: 'A', phone: '9000000001', via: 'hold' });
    expect((await d.select().from(leads))[0]!.convertedAt).toBeNull();
    const o = await place();
    const phone = (await d.select().from(orders).where(eq(orders.id, o.id)))[0]!.contactPhone.slice(-10);
    await recordLead(d, { name: 'B', phone, via: 'order' });
    const l = (await d.select().from(leads).where(eq(leads.phone, phone)))[0]!;
    expect([l.convertedAt !== null, l.orderValuePaise]).toEqual([true, o.totalPaise]);
  });
  it('a shared product link shows its name, price and photo', async () => {
    const s = await shareProduct(d, 'SA00007');
    expect(s?.title).toBeTruthy();
    expect(s?.description).toMatch(/₹[\d,]+ at Sopanam Drapes/);
    expect(s?.image).toBe('img/SA00007.jpg');
    expect(await shareProduct(d, 'SA99999')).toBeNull();
    expect(await shareProduct(d, "x' or 1=1")).toBeNull();
  });
});
