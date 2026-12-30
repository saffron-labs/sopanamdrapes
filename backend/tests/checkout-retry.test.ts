import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db/client';
import { orders, sarees } from '@/db/schema';
import { env, onlinePaymentsReady, otpReady, resetEnvCache } from '@/lib/env';
import { ApiError } from '@/lib/errors';
import { getPublicCatalogue } from '@/services/catalogue';
import { createOrder, transitionOrder, type CreateOrderInput } from '@/services/orders';
import { markOrderPaid } from '@/services/payments';
import { refundOrder } from '@/services/refunds';
import { setRazorpayClient, type RazorpayClient } from '@/services/razorpay';
import { freshDb } from './helpers';
import { makeCustomer, seedCatalogue } from './fixtures';

// Pressing "Pay" again after something went wrong. An order may only look paid when its payment is confirmed.
let d: Db;
let me: Awaited<ReturnType<typeof makeCustomer>>;
let down: boolean;
let n = 0;
let refunded: number[];

const fake: RazorpayClient = {
  async createOrder(p) {
    if (down) throw new ApiError('payment_failed', 'We could not reach the payment provider');
    return { id: `order_R${++n}`, amount: p.amountPaise, currency: 'INR', receipt: p.receipt, status: 'created' };
  },
  async fetchPayment() { throw new Error('not used'); },
  async createRefund(p) { refunded.push(p.amountPaise); return { id: `rfnd_${refunded.length}`, payment_id: p.paymentId, amount: p.amountPaise, status: 'processed' }; },
};
const KEY = 'same-press-key-1';
const input = (over: Partial<CreateOrderInput> = {}): CreateOrderInput => ({
  customer: me.customer, addressId: me.addressId, paymentMethod: 'online', idempotencyKey: KEY,
  looks: [{ sareeId: 'SA00007', ornamentIds: [], qty: 1 }], ...over,
});
const row = async (id: string) => (await d.select().from(orders).where(eq(orders.id, id)))[0]!;
const stock = async () => (await d.select().from(sarees).where(eq(sarees.id, 'SA00007')))[0]!.stock;
const mine = () => d.select().from(orders);

beforeEach(async () => {
  d = await freshDb();
  await seedCatalogue(d);
  me = await makeCustomer(d);
  down = false; refunded = [];
  setRazorpayClient(fake);
});

describe('pressing Pay again', () => {
  it('starts a new order when the first payment could not start, and never calls the cancelled one paid', async () => {
    const before = await stock();
    down = true;
    await expect(createOrder(d, input())).rejects.toMatchObject({ code: 'payment_failed' });
    expect((await mine()).map((o) => o.status)).toEqual(['cancelled']);
    expect(await stock()).toBe(before);

    await expect(createOrder(d, input())).rejects.toMatchObject({ code: 'payment_failed' }); // still down: an error, not a "placed" order

    down = false;
    const r = await createOrder(d, input());
    expect([r.order.status, r.order.paid, r.reused]).toEqual(['pending_payment', false, false]);
    expect(r.payment?.razorpayOrderId).toMatch(/^order_R/);
    expect(await stock()).toBe(before - 1);
  });

  it('returns the same payment window for a refresh or a closed Razorpay window', async () => {
    const a = await createOrder(d, input());
    const b = await createOrder(d, input());
    expect([b.order.id, b.payment?.razorpayOrderId, b.order.paid, b.reused]).toEqual([a.order.id, a.payment?.razorpayOrderId, false, true]);
    expect(await mine()).toHaveLength(1);
  });

  it('makes one order for a double press', async () => {
    const both = await Promise.allSettled([createOrder(d, input()), createOrder(d, input())]);
    expect(await mine()).toHaveLength(1);
    for (const r of both) {
      if (r.status === 'fulfilled') expect([r.value.order.paid, !!r.value.payment]).toEqual([false, true]);
      else expect(r.reason).toMatchObject({ code: 'conflict' }); // "still being set up", so the bag stays
    }
  });

  it('asks to wait while the first press is still opening the payment', async () => {
    const a = await createOrder(d, input());
    await d.update(orders).set({ razorpayOrderId: null }).where(eq(orders.id, a.order.id));
    await expect(createOrder(d, input())).rejects.toMatchObject({ code: 'conflict' });
  });

  it('starts a new order once an unpaid one has run out of time', async () => {
    const before = await stock();
    const a = await createOrder(d, input());
    await d.update(orders).set({ reservedUntil: new Date(Date.now() - 6 * 60_000) }).where(eq(orders.id, a.order.id));
    const b = await createOrder(d, input());
    expect(b.order.id).not.toBe(a.order.id);
    expect((await row(a.order.id)).status).toBe('cancelled');
    expect(await stock()).toBe(before - 1);
  });

  it('says paid only after the payment is confirmed', async () => {
    const a = await createOrder(d, input());
    await markOrderPaid(d, { razorpayOrderId: a.payment!.razorpayOrderId, paymentId: 'pay_1', amountPaise: a.order.totalPaise, currency: 'INR', source: 'webhook' });
    const b = await createOrder(d, input());
    expect([b.order.id, b.order.paid, b.payment]).toEqual([a.order.id, true, null]);
  });

  it('gives a repeated cash on delivery press the same order, not marked paid', async () => {
    const a = await createOrder(d, input({ paymentMethod: 'cod' }));
    const b = await createOrder(d, input({ paymentMethod: 'cod' }));
    expect([b.order.id, b.order.paid, b.order.status]).toEqual([a.order.id, false, 'placed']);
  });
});

describe('cancelling after a part refund', () => {
  it('refunds what is left and never marks the payment failed', async () => {
    const a = await createOrder(d, input());
    await markOrderPaid(d, { razorpayOrderId: a.payment!.razorpayOrderId, paymentId: 'pay_1', amountPaise: a.order.totalPaise, currency: 'INR', source: 'webhook' });
    await refundOrder(d, a.order.id, 10_000, 'Late delivery', { type: 'admin', id: 'x' });
    expect((await row(a.order.id)).paymentStatus).toBe('partially_refunded');
    await transitionOrder(d, a.order.id, 'cancelled', { type: 'admin', id: 'x' });
    expect(refunded).toEqual([10_000, a.order.totalPaise - 10_000]);
    expect((await row(a.order.id)).paymentStatus).toBe('refunded');
  });
});

describe('before Razorpay and phone codes are set up', () => {
  const PROD = {
    NODE_ENV: 'production', APP_ORIGIN: 'https://shop.example', DATABASE_URL: 'postgres://x', TRUST_PROXY: '1', OTP_DRIVER: 'off',
    STORAGE_DRIVER: 'supabase', SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'k',
    RAZORPAY_KEY_ID: '', RAZORPAY_KEY_SECRET: '', RAZORPAY_WEBHOOK_SECRET: '',
  };
  const setEnv = (over: Record<string, string>) => { Object.assign(process.env, over); resetEnvCache(); };

  it('refuses online orders up front, takes cash ones, and tells the shop', async () => {
    setEnv({ ONLINE_PAYMENTS: '' }); // the keys are set, the switch is not
    await expect(createOrder(d, input())).rejects.toMatchObject({ code: 'unprocessable' });
    setEnv({ ONLINE_PAYMENTS: 'on', RAZORPAY_KEY_ID: 'placeholder' });
    await expect(createOrder(d, input())).rejects.toMatchObject({ code: 'unprocessable' });
    expect(await mine()).toHaveLength(0);
    expect((await createOrder(d, input({ paymentMethod: 'cod' }))).order.status).toBe('placed');
    expect((await getPublicCatalogue(d)).rules).toMatchObject({ onlinePayments: false, phoneSignIn: true });
  });

  it('starts in production with Google sign-in only and no Razorpay, but not with half of the keys', () => {
    const before = { ...process.env };
    try {
      setEnv(PROD);
      expect(() => env()).not.toThrow();
      expect([onlinePaymentsReady(), otpReady()]).toEqual([false, false]);
      setEnv({ OTP_DRIVER: 'whatsapp', WHATSAPP_TOKEN: 't', WHATSAPP_PHONE_NUMBER_ID: '1', WHATSAPP_OTP_TEMPLATE: 'code' });
      expect(otpReady()).toBe(false); // set up, but the owner has not switched it on
      setEnv({ PHONE_SIGN_IN: 'on' });
      expect(otpReady()).toBe(true);
      setEnv({ RAZORPAY_KEY_ID: 'rzp_live_abc' });
      expect(() => env()).toThrow(/RAZORPAY/);
      setEnv({ RAZORPAY_KEY_SECRET: 's', RAZORPAY_WEBHOOK_SECRET: 'w', ONLINE_PAYMENTS: '' });
      expect(onlinePaymentsReady()).toBe(false); // keys are there, but the owner has not switched it on
      setEnv({ ONLINE_PAYMENTS: 'on' });
      expect(onlinePaymentsReady()).toBe(true);
    } finally {
      for (const k of Object.keys(process.env)) if (!(k in before)) delete process.env[k];
      Object.assign(process.env, before);
      resetEnvCache();
    }
  });
});
