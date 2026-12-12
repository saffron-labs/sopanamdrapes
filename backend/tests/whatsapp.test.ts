import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db/client';
import { whatsappMessages } from '@/db/schema';
import { resetEnvCache } from '@/lib/env';
import type { AdminCtx } from '@/lib/audit';
import { createOrder, transitionOrder } from '@/services/orders';
import { listStages, saveStage, sendOrderStage, waNumber } from '@/services/whatsapp';
import { freshDb } from './helpers';
import { makeCustomer, seedCatalogue } from './fixtures';

let d: Db;
const ctx: AdminCtx = { id: '00000000-0000-0000-0000-000000000001', email: 'owner@test.dev', role: 'owner', ip: '1.1.1.1', ua: 'test' };
const calls: { url: string; body: { to: string; template: { name: string; components: { parameters: { text: string }[] }[] } } }[] = [];

const orderId = async () => {
  const me = await makeCustomer(d);
  const r = await createOrder(d, { customer: me.customer, addressId: me.addressId, paymentMethod: 'cod', looks: [{ sareeId: 'SA00007', ornamentIds: [], qty: 1 }] });
  return r.order.id;
};

beforeEach(async () => {
  d = await freshDb();
  await seedCatalogue(d);
  calls.length = 0;
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: { body: string }) => {
    calls.push({ url, body: JSON.parse(init.body) });
    return new Response(JSON.stringify({ messages: [{ id: 'wamid.1' }] }), { status: 200 });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); resetEnvCache(); });

describe('whatsapp order messages', () => {
  it('formats Indian numbers', () => {
    expect(waNumber('9876543210')).toBe('919876543210');
    expect(waNumber('+91 98765 43210')).toBe('919876543210');
  });

  it('refuses to switch a stage on without a template name', async () => {
    await expect(saveStage(d, ctx, 'shipped', { enabled: true, templateName: '', language: 'en' })).rejects.toThrow(/template name/);
    await expect(saveStage(d, ctx, 'shipped', { enabled: false, templateName: 'Bad Name', language: 'en' })).rejects.toThrow(/small letters/);
  });

  it('all stages start off', async () => {
    expect((await listStages(d, ctx)).every((s) => !s.enabled)).toBe(true);
  });

  it('sends nothing and logs nothing while WhatsApp is not connected', async () => {
    const id = await orderId();
    await saveStage(d, ctx, 'booked', { enabled: true, templateName: 'sd_booked', language: 'en' });
    await sendOrderStage(d, id, 'booked');
    expect(calls).toHaveLength(0);
    expect(await d.select().from(whatsappMessages)).toHaveLength(0);
  });

  it('sends an enabled stage once connected, with the variables in order, and logs it', async () => {
    vi.stubEnv('WHATSAPP_TOKEN', 'tok');
    vi.stubEnv('WHATSAPP_PHONE_NUMBER_ID', '123');
    resetEnvCache();
    const id = await orderId();
    await saveStage(d, ctx, 'shipped', { enabled: true, templateName: 'sd_shipped', language: 'en' });
    await transitionOrder(d, id, 'confirmed', { type: 'admin' });
    await transitionOrder(d, id, 'packed', { type: 'admin' });
    await transitionOrder(d, id, 'shipped', { type: 'admin' }, { carrier: 'Delhivery', awb: 'AWB99' });
    await new Promise((r) => setTimeout(r, 50));
    const sent = calls.filter((c) => c.body.template.name === 'sd_shipped');
    expect(sent).toHaveLength(1);
    expect(sent[0]!.url).toContain('/123/messages');
    expect(sent[0]!.body.to).toBe('919876543210');
    expect(sent[0]!.body.template.components[0]!.parameters.map((p) => p.text).slice(2)).toEqual(['Delhivery', 'AWB99']);
    const log = await d.select().from(whatsappMessages);
    expect(log.map((m) => [m.stage, m.status])).toEqual([['shipped', 'sent']]);
  });

  it('records a failure instead of throwing', async () => {
    vi.stubEnv('WHATSAPP_TOKEN', 'tok');
    vi.stubEnv('WHATSAPP_PHONE_NUMBER_ID', '123');
    resetEnvCache();
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: { message: 'Template not approved' } }), { status: 400 })));
    const id = await orderId();
    await saveStage(d, ctx, 'booked', { enabled: true, templateName: 'sd_booked', language: 'en' });
    await expect(sendOrderStage(d, id, 'booked')).resolves.toBeUndefined();
    const [m] = await d.select().from(whatsappMessages);
    expect(m!.status).toBe('failed');
    expect(m!.error).toBe('Template not approved');
  });
});
