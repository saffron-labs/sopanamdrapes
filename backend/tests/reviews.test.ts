import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db/client';
import type { AdminCtx } from '@/lib/audit';
import { createOrder, transitionOrder } from '@/services/orders';
import { getPublicCatalogue } from '@/services/catalogue';
import { displayName, listReviewsAdmin, moderateReview, myReviews, productReviews, replyToReview, submitReview } from '@/services/reviews';
import { clearSettingsCache } from '@/lib/settings';
import { freshDb } from './helpers';
import { makeCustomer, seedCatalogue, setSetting } from './fixtures';

let d: Db;
const owner: AdminCtx = { id: '00000000-0000-0000-0000-000000000001', email: 'owner@test.dev', role: 'owner', ip: '1.1.1.1', ua: 'test' };
const staff: AdminCtx = { ...owner, role: 'staff' };
const admin = { type: 'admin' as const };

async function buy(phone = '+919876543210', deliver = true) {
  const me = await makeCustomer(d, phone);
  const r = await createOrder(d, { customer: me.customer, addressId: me.addressId, paymentMethod: 'cod', looks: [{ sareeId: 'SA00007', ornamentIds: ['OR00007'], qty: 1 }] });
  if (deliver) {
    for (const st of ['confirmed', 'packed'] as const) await transitionOrder(d, r.order.id, st, admin);
    await transitionOrder(d, r.order.id, 'shipped', admin, { carrier: 'Delhivery', awb: 'DL1' });
    await transitionOrder(d, r.order.id, 'delivered', admin);
  }
  return me.customer.id;
}

beforeEach(async () => { d = await freshDb(); await seedCatalogue(d); });

describe('ratings and reviews', () => {
  it('shows only a first name and initial', () => {
    expect(displayName('asha krishnan')).toBe('Asha K.');
    expect(displayName('Meera')).toBe('Meera');
    expect(displayName('  ')).toBe('Verified buyer');
  });

  it('refuses a review before delivery and for products not bought', async () => {
    const c = await buy('+919876543210', false);
    await expect(submitReview(d, c, { productId: 'SA00007', rating: 5 })).rejects.toMatchObject({ code: 'forbidden' });
    const c2 = await buy('+919876543211');
    await expect(submitReview(d, c2, { productId: 'SA00001', rating: 5 })).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('a delivered buyer can rate; nothing shows until the shop publishes it', async () => {
    const c = await buy();
    const r = await submitReview(d, c, { productId: 'SA00007', rating: 4, title: 'Lovely kasavu', body: 'Soft and light.' });
    expect(r.review.status).toBe('pending');
    expect((await productReviews(d, 'SA00007')).summary.count).toBe(0);
    expect((await getPublicCatalogue(d)).ratings).toEqual({});

    const { rows } = await listReviewsAdmin(d, owner, 'pending');
    expect(rows[0]!.authorName).toBe('Asha');
    expect(rows[0]!.city).toBe('Kochi');
    await moderateReview(d, owner, rows[0]!.id, 'approve');
    await replyToReview(d, owner, rows[0]!.id, 'Thank you!');

    const pub = await productReviews(d, 'SA00007');
    expect(pub.summary).toMatchObject({ avg: 4, count: 1, dist: { 4: 1, 5: 0 } });
    expect(pub.reviews[0]).toMatchObject({ title: 'Lovely kasavu', reply: 'Thank you!', author: 'Asha', city: 'Kochi' });
    expect((await getPublicCatalogue(d)).ratings).toEqual({ SA00007: { avg: 4, count: 1 } });
  });

  it('averages to one decimal and an edit goes back for approval', async () => {
    const a = await buy('+919876543210');
    const b = await buy('+919876543211');
    await submitReview(d, a, { productId: 'OR00007', rating: 5 });
    await submitReview(d, b, { productId: 'OR00007', rating: 4 });
    for (const r of (await listReviewsAdmin(d, owner, 'pending')).rows) await moderateReview(d, owner, r.id, 'approve');
    expect((await getPublicCatalogue(d)).ratings.OR00007).toEqual({ avg: 4.5, count: 2 });
    await submitReview(d, b, { productId: 'OR00007', rating: 1, body: 'Changed my mind' });
    expect((await getPublicCatalogue(d)).ratings.OR00007).toEqual({ avg: 5, count: 1 });
    expect((await myReviews(d, b)).items.find((i) => i.productId === 'OR00007')!.review).toMatchObject({ rating: 1, status: 'pending' });
  });

  it('lists what a customer can rate and blocks links and paused reviews', async () => {
    const c = await buy();
    const mine = await myReviews(d, c);
    expect(mine.items.map((i) => i.productId).sort()).toEqual(['OR00007', 'SA00007']);
    await expect(submitReview(d, c, { productId: 'SA00007', rating: 5, body: 'visit www.spam.example' })).rejects.toMatchObject({ code: 'bad_request' });
    await setSetting(d, 'reviewsOpen', false);
    clearSettingsCache();
    await expect(submitReview(d, c, { productId: 'SA00007', rating: 5 })).rejects.toMatchObject({ code: 'conflict' });
  });

  it('staff cannot moderate', async () => {
    await expect(listReviewsAdmin(d, staff, 'pending')).rejects.toMatchObject({ code: 'forbidden' });
  });
});
