import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import { eq, sql } from 'drizzle-orm';
import { sarees, viewGenerations, walletEntries } from '@/db/schema';
import type { AdminCtx } from '@/lib/audit';
import { resetEnvCache } from '@/lib/env';
import { clearSettingsCache } from '@/lib/settings';
import {
  isWalletManager, walletCard, recordAdjustment, recordRecharge, refundFailed, setWalletPrices, shopView, walletBalance, walletCsv, walletHistory, walletSummary,
} from '@/services/ai-wallet';
import { updateSettings } from '@/services/admin-misc';
import { addIntakePhoto, createIntakeDraft } from '@/services/bulk-intake';
import type { HfClient, HfStatus } from '@/services/higgsfield';
import { quoteGeneration, refreshPending, setHfClient, startGeneration } from '@/services/view-generation';
import { LOCAL_DIR } from '@/services/storage';
import { freshDb } from './helpers';
import { GET as opsGet } from '@/app/api/v1/ops/wallet/route';
import { GET as opsEntriesGet } from '@/app/api/v1/ops/wallet/entries/route';
import { POST as opsRechargePost } from '@/app/api/v1/ops/wallet/recharges/route';
import { PUT as opsPricesPut } from '@/app/api/v1/ops/wallet/prices/route';

const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1]);
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82]);
const ctx = (role: AdminCtx['role'] = 'owner', email = 'owner@shop.test'): AdminCtx => ({ id: '00000000-0000-0000-0000-000000000001', email, role, ip: '1.1.1.1', ua: 't' });
const labs = () => ctx('owner', 'bijo@saffronlabs.test');
const shop = () => ctx('owner', 'aneesh@shop.test');
const files: string[] = [];

function fake(failSubmit = false) {
  let n = 0;
  const statuses = new Map<string, HfStatus>();
  const submits: string[] = [];
  const c: HfClient = {
    estimate: async () => 0.0126,
    submit: async () => { if (failSubmit) throw new Error('Higgsfield answered 500'); const id = `req-${++n}`; submits.push(id); statuses.set(id, { status: 'queued', images: [] }); return { requestId: id }; },
    status: async (id) => statuses.get(id)!,
    upload: async () => 'https://hf.example/up.jpg',
    download: async () => png,
  };
  return { c, statuses, submits };
}

type D = Awaited<ReturnType<typeof freshDb>>;
async function saree(d: D) {
  const id = await createIntakeDraft(d, ctx('manager'), { title: 'Maroon Banarasi', batch: 'b1' });
  files.push(await addIntakePhoto(d, ctx('manager'), id, jpg, 'model'));
  return id; // 4 views missing: close, back, pallu, detail
}

beforeEach(async () => {
  await freshDb();
  process.env.WALLET_ADMIN_EMAILS = 'bijo@saffronlabs.test';
  resetEnvCache(); clearSettingsCache();
});
afterEach(async () => {
  setHfClient(undefined);
  delete process.env.WALLET_ADMIN_EMAILS; resetEnvCache();
  const d = await freshDb();
  for (const g of await d.select().from(viewGenerations)) if (g.resultUrl) files.push(g.resultUrl);
  for (const u of files.splice(0)) await fs.rm(`${LOCAL_DIR}/${u.replace('/media/', '')}`, { force: true });
});

describe('AI photo wallet', () => {
  it('starts empty and refuses to make photos until it is recharged', async () => {
    const d = await freshDb(); const hf = fake(); setHfClient(hf.c);
    const id = await saree(d);
    const q = await quoteGeneration(d, ctx('manager'), [id]);
    expect(q.wallet).toMatchObject({ eachPaise: 1000, totalPaise: 4000, balancePaise: 0, enough: false });
    await expect(startGeneration(d, ctx('manager'), [id])).rejects.toThrow(/wallet has ₹0, and 4 photos need ₹40/);
    expect(hf.submits).toHaveLength(0);
    expect(await d.select().from(viewGenerations)).toHaveLength(0);
  });

  it('charges each photo when it starts and records the Higgsfield cost against it', async () => {
    const d = await freshDb(); const hf = fake(); setHfClient(hf.c);
    await recordRecharge(d, labs(), 500, 'UPI 1234');
    const id = await saree(d);
    const r = await startGeneration(d, ctx('manager'), [id]);
    expect(r).toMatchObject({ started: 4, paise: 4000 });
    expect(await walletBalance(d)).toBe(46_000);
    const charges = await d.select().from(walletEntries).where(eq(walletEntries.kind, 'charge'));
    expect(charges).toHaveLength(4);
    expect(charges[0]).toMatchObject({ amountPaise: -1000, item: 'saree', productId: id, costUsd: '0.0126', createdBy: ctx('manager').email });
    expect(charges.map((c) => c.label).sort()).toEqual(['Back', 'Close-up', 'Pallu', 'The weave']);
  });

  it('refuses the whole batch when the balance covers only some photos', async () => {
    const d = await freshDb(); const hf = fake(); setHfClient(hf.c);
    await recordRecharge(d, labs(), 25, 'UPI 1');
    const id = await saree(d);
    await expect(startGeneration(d, ctx('manager'), [id])).rejects.toThrow(/has ₹25, and 4 photos need ₹40/);
    // asking for fewer photos works
    const r = await startGeneration(d, ctx('manager'), [id], { only: ['close', 'back'] });
    expect(r.started).toBe(2);
    expect(await walletBalance(d)).toBe(500);
  });

  it('refuses when the price went up after the quote', async () => {
    const d = await freshDb(); setHfClient(fake().c);
    await recordRecharge(d, labs(), 500, 'UPI 1');
    const id = await saree(d);
    const q = await quoteGeneration(d, ctx('manager'), [id]);
    await setWalletPrices(d, labs(), { sareeRupees: 12, ornamentRupees: 8, lowRupees: 100 });
    await expect(startGeneration(d, ctx('manager'), [id], { maxPaise: q.wallet.totalPaise })).rejects.toThrow(/price changed/);
  });

  it('refunds a photo that fails, once, however many times the refund runs', async () => {
    const d = await freshDb(); const hf = fake(); setHfClient(hf.c);
    await recordRecharge(d, labs(), 100, 'UPI 1');
    const id = await saree(d);
    await startGeneration(d, ctx('manager'), [id]);
    expect(await walletBalance(d)).toBe(6000);
    hf.statuses.set('req-1', { status: 'completed', images: ['https://cdn.hf/1.png'] });
    hf.statuses.set('req-2', { status: 'failed', images: [], error: 'boom' });
    hf.statuses.set('req-3', { status: 'nsfw', images: [] });
    await refreshPending(d, id);
    expect(await walletBalance(d)).toBe(8000);
    expect(await refundFailed(d)).toBe(0);
    await refreshPending(d, id);
    expect(await walletBalance(d)).toBe(8000);
    const refunds = await d.select().from(walletEntries).where(eq(walletEntries.kind, 'refund'));
    expect(refunds).toHaveLength(2);
    expect(refunds[0]).toMatchObject({ amountPaise: 1000, createdBy: 'system', productId: id });
  });

  it('refunds photos Higgsfield would not start, and photos that time out', async () => {
    const d = await freshDb(); setHfClient(fake(true).c);
    await recordRecharge(d, labs(), 100, 'UPI 1');
    const id = await saree(d);
    const r = await startGeneration(d, ctx('manager'), [id]);
    expect(r).toMatchObject({ started: 0, paise: 0 });
    expect(await walletBalance(d)).toBe(10_000);

    const hf = fake(); setHfClient(hf.c);
    await startGeneration(d, ctx('manager'), [id], { only: ['close'] });
    expect(await walletBalance(d)).toBe(9000);
    await d.update(viewGenerations).set({ createdAt: new Date(Date.now() - 3 * 3600_000) }).where(eq(viewGenerations.requestId, 'req-1'));
    await refreshPending(d);
    expect(await walletBalance(d)).toBe(10_000);
  });

  it('lets only Saffron Labs recharge, correct and set prices', async () => {
    const d = await freshDb();
    expect(isWalletManager(labs())).toBe(true);
    expect(isWalletManager(shop())).toBe(false);
    await expect(recordRecharge(d, shop(), 500, 'x')).rejects.toThrow();
    await expect(setWalletPrices(d, shop(), { sareeRupees: 1, ornamentRupees: 1, lowRupees: 0 })).rejects.toThrow();
    await expect(recordRecharge(d, labs(), 500, '  ')).rejects.toThrow(/payment reference/);
    await expect(recordRecharge(d, labs(), 0, 'x')).rejects.toThrow(/between/);
    // store settings cannot be used to change the photo prices
    await expect(updateSettings(d, shop(), { aiSareePhotoPaise: 100 })).rejects.toThrow();
    // without the list, store owners run the wallet
    delete process.env.WALLET_ADMIN_EMAILS; resetEnvCache();
    expect(isWalletManager(shop())).toBe(true);
    expect(isWalletManager(ctx('manager'))).toBe(false);
  });

  it('corrects the balance with a new entry and never below zero', async () => {
    const d = await freshDb();
    await recordRecharge(d, labs(), 100, 'UPI 1');
    await expect(recordAdjustment(d, labs(), -150, 'oops')).rejects.toThrow(/below zero/);
    await recordAdjustment(d, labs(), -40.5, 'Recharge typed wrong');
    expect(await walletBalance(d)).toBe(5950);
    await expect(d.update(walletEntries).set({ amountPaise: 1 })).rejects.toThrow();
    await expect(d.execute(sql`delete from wallet_entries`)).rejects.toThrow();
  });

  it('shows history with a running balance, and hides the Higgsfield cost from the shop', async () => {
    const d = await freshDb(); setHfClient(fake().c);
    await recordRecharge(d, labs(), 100, 'UPI 1');
    const id = await saree(d);
    await startGeneration(d, ctx('manager'), [id], { only: ['close', 'back'] });
    const h = await walletHistory(d, shop());
    expect(h.rows.map((r) => [r.kind, r.balancePaise])).toEqual([['charge', 8000], ['charge', 9000], ['recharge', 10_000]]);
    expect(h.rows[0]!.costUsd).toBeNull();
    expect((await walletHistory(d, labs())).rows[0]!.costUsd).toBe(0.0126);
    expect((await walletHistory(d, shop(), { kind: 'recharge' })).rows).toHaveLength(1);

    const s = await walletSummary(d, shop());
    expect(s).toMatchObject({ balancePaise: 8000, manager: false, month: { photos: 2, spentPaise: 2000, rechargedPaise: 10_000, costUsd: null } });
    expect((await walletSummary(d, labs())).month.costUsd).toBeCloseTo(0.0252, 4);

    const q = await quoteGeneration(d, ctx('manager'), [id]);
    expect(shopView(q, shop())).toMatchObject({ usdEach: null, usdTotal: null, capUsd: 0, model: '', showCost: false });
    expect(shopView(q, labs())).toMatchObject({ usdEach: 0.0126, showCost: true });

    const now = new Date(Date.now() + 5.5 * 3600_000);
    const csv = await walletCsv(d, shop(), `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`);
    const lines = csv.trim().split('\n');
    expect(lines[0]).not.toContain('Higgsfield');
    expect(lines).toHaveLength(4);
    expect(lines[1]).toContain('recharge');
    expect(lines[3]).toContain('-10.00');
    await expect(walletCsv(d, shop(), 'December')).rejects.toThrow(/Month/);
    // staff cannot see the wallet
    await expect(walletSummary(d, ctx('staff'))).rejects.toThrow();
    expect((await d.select().from(sarees)).length).toBe(1);
  });

  it('serves the Saffron Labs console only with the key, and never adds a payment twice', async () => {
    const d = await freshDb(); setHfClient(fake().c);
    const url = 'http://localhost:3000/api/v1/ops/wallet';
    const KEY = 'k'.repeat(40);
    const call = (path: string, init: RequestInit = {}, key = KEY) => new Request(url + path, { ...init, headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' } });
    delete process.env.WALLET_OPS_KEY; resetEnvCache();
    expect((await opsGet(call(''))).status).toBe(404);
    process.env.WALLET_OPS_KEY = KEY; resetEnvCache();
    expect((await opsGet(call('', {}, 'wrong-key'))).status).toBe(401);
    expect((await opsGet(new Request(url))).status).toBe(401);

    const add = () => opsRechargePost(call('/recharges', { method: 'POST', body: JSON.stringify({ amountRupees: 500, reference: 'UPI 9988', recordedBy: 'Bijo' }) }));
    const first = await add();
    expect(first.status).toBe(201);
    expect(await first.json()).toMatchObject({ duplicate: false, amountPaise: 50_000, balancePaise: 50_000 });
    const again = await add();
    expect(again.status).toBe(200);
    expect(await again.json()).toMatchObject({ duplicate: true, balancePaise: 50_000 });
    expect((await opsRechargePost(call('/recharges', { method: 'POST', body: JSON.stringify({ amountRupees: 500 }) }))).status).toBe(400);

    const id = await saree(d);
    await startGeneration(d, ctx('manager'), [id], { only: ['close'] });
    const sum = await (await opsGet(call(''))).json();
    expect(sum).toMatchObject({ client: 'sopanam-drapes', balancePaise: 49_000, prices: { sareePhotoPaise: 1000 }, month: { photos: 1, spentPaise: 1000, rechargedPaise: 50_000 } });
    expect(sum.month.higgsfieldCostUsd).toBeCloseTo(0.0126, 4);
    const ent = await (await opsEntriesGet(call(`/entries?month=${sum.month.month}`))).json();
    expect(ent.entries.map((e: { kind: string }) => e.kind)).toEqual(['recharge', 'charge']);
    expect(ent.entries[0].createdBy).toBe('console:Bijo');
    expect((await opsEntriesGet(call('/entries?month=13'))).status).toBe(400);

    const pr = await opsPricesPut(call('/prices', { method: 'PUT', body: JSON.stringify({ sareePhotoRupees: 12.5, ornamentPhotoRupees: 8, lowBalanceRupees: 300 }) }));
    expect(await pr.json()).toEqual({ sareePhotoPaise: 1250, ornamentPhotoPaise: 800 });
    expect((await opsPricesPut(call('/prices', { method: 'PUT', body: JSON.stringify({ sareePhotoRupees: 0 }) }))).status).toBe(400);
    delete process.env.WALLET_OPS_KEY; resetEnvCache();
  });

  it('tells the dashboard how many full saree and accessory sets the balance covers', async () => {
    const d = await freshDb();
    expect(await walletCard(d)).toMatchObject({ balancePaise: 0, sarees: 0, ornaments: 0, low: true });
    await recordRecharge(d, labs(), 1000, 'UPI 1');
    // ₹10 a saree photo × 4 = ₹40 a saree; ₹7.50 × 2 = ₹15 an accessory
    expect(await walletCard(d)).toMatchObject({ balancePaise: 100_000, sarees: 25, ornaments: 66, sareeSet: 4, ornamentSet: 2, low: false, href: '/admin/wallet' });
  });
});
