import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import { eq } from 'drizzle-orm';
import { ornamentGenerations, ornaments, walletEntries } from '@/db/schema';
import type { AdminCtx } from '@/lib/audit';
import type { HfClient, HfStatus } from '@/services/higgsfield';
import { saveProduct } from '@/services/admin-catalog';
import { approveShot, missingShots, promptFor, quoteShots, refreshPendingShots, rejectShot, setHfClient, setShotPhoto, startShots } from '@/services/ornament-shots';
import { LOCAL_DIR } from '@/services/storage';
import { freshDb as emptyDb } from './helpers';

/** A clean database whose AI photo wallet has ₹1,000, so photos can start. */
const freshDb = async () => { const d = await emptyDb(); await d.insert(walletEntries).values({ kind: 'recharge', amountPaise: 100_000, note: 'test', createdBy: 'test' }); return d; };

const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1]);
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82]);
const ctx = (): AdminCtx => ({ id: '00000000-0000-0000-0000-000000000001', email: 'a@b.test', role: 'manager', ip: '1.1.1.1', ua: 't' });
const files: string[] = [];

function fake(price: number | null = 0.0126) {
  let n = 0;
  const statuses = new Map<string, HfStatus>();
  const submits: Record<string, unknown>[] = [];
  const c: HfClient = {
    estimate: async () => price,
    submit: async (_m, body) => { submits.push(body); const id = `req-${++n}`; statuses.set(id, { status: 'queued', images: [] }); return { requestId: id }; },
    status: async (id) => statuses.get(id)!,
    upload: async () => 'https://hf.example/up.jpg',
    download: async () => png,
  };
  return { c, statuses, submits };
}

const make = async (d: Awaited<ReturnType<typeof freshDb>>, slot = 'bangles') =>
  saveProduct(d, ctx(), 'ornament', { name: 'Gold Kada', slot, material: 'Brass', mrpRupees: 499, stock: 3 });

beforeEach(async () => { await freshDb(); delete process.env.HIGGSFIELD_DAILY_CAP_USD; });
afterEach(async () => {
  setHfClient(undefined);
  const d = await freshDb();
  for (const g of await d.select().from(ornamentGenerations)) if (g.resultUrl) files.push(g.resultUrl);
  for (const u of files.splice(0)) await fs.rm(`${LOCAL_DIR}/${u.replace('/media/', '')}`, { force: true });
});

describe('ornament photo slots', () => {
  it('uploads into slots, keeps the product photo first, and replaces a slot', async () => {
    const d = await freshDb(); const id = await make(d);
    files.push(await setShotPhoto(d, ctx(), id, 'close', jpg));
    const p = await setShotPhoto(d, ctx(), id, 'product', jpg); files.push(p);
    let r = (await d.select().from(ornaments).where(eq(ornaments.id, id)))[0]!;
    expect(r.images[0]).toBe(p);
    expect(Object.keys(r.shots).sort()).toEqual(['close', 'product']);
    const p2 = await setShotPhoto(d, ctx(), id, 'product', jpg); files.push(p2);
    r = (await d.select().from(ornaments).where(eq(ornaments.id, id)))[0]!;
    expect(r.images).toHaveLength(2);
    expect(r.shots.product).toBe(p2);
  });

  it('prunes a slot when its photo is removed from the images list', async () => {
    const d = await freshDb(); const id = await make(d);
    files.push(await setShotPhoto(d, ctx(), id, 'product', jpg));
    await saveProduct(d, ctx(), 'ornament', { name: 'Gold Kada', slot: 'bangles', mrpRupees: 499, stock: 0, images: [] }, id);
    const r = (await d.select().from(ornaments).where(eq(ornaments.id, id)))[0]!;
    expect(r.shots).toEqual({});
  });

  it('needs a product photo before anything can be generated', async () => {
    const d = await freshDb(); const id = await make(d);
    setHfClient(fake().c);
    expect((await quoteShots(d, ctx(), id)).problem).toBeTruthy();
    await expect(startShots(d, ctx(), id)).rejects.toThrow(/product photo/);
  });

  it('quotes, generates worn + close-up, approves into the slots, and dismisses', async () => {
    const d = await freshDb(); const id = await make(d);
    files.push(await setShotPhoto(d, ctx(), id, 'product', jpg));
    const f = fake(); setHfClient(f.c);
    const q = await quoteShots(d, ctx(), id);
    expect(q.shots).toEqual(['worn', 'close']);
    expect(q.usdTotal).toBeCloseTo(0.0252, 4);
    const r = await startShots(d, ctx(), id, { maxUsd: q.usdTotal ?? undefined });
    expect(r.started).toBe(2);
    expect(f.submits).toHaveLength(2);
    expect(String(f.submits[0]!.prompt)).toContain('hand');
    // nothing left to make while they run
    expect((await quoteShots(d, ctx(), id)).views).toBe(0);
    for (const s of f.statuses.keys()) f.statuses.set(s, { status: 'completed', images: ['https://hf.example/out.png'] });
    expect(await refreshPendingShots(d)).toBe(2);
    const gens = await d.select().from(ornamentGenerations);
    expect(gens.every((g) => g.status === 'ready' && g.resultUrl)).toBe(true);
    const worn = gens.find((g) => g.shot === 'worn')!; const close = gens.find((g) => g.shot === 'close')!;
    await approveShot(d, ctx(), worn.id);
    await rejectShot(d, ctx(), close.id);
    const row = (await d.select().from(ornaments).where(eq(ornaments.id, id)))[0]!;
    expect(row.shots.worn).toBe(worn.resultUrl);
    expect(row.images).toHaveLength(2);
    expect(missingShots(row, [])).toEqual(['close']);
  });

  it('refuses to pass the daily cap and picks a prompt per ornament type', async () => {
    const d = await freshDb(); const id = await make(d, 'earrings');
    files.push(await setShotPhoto(d, ctx(), id, 'product', jpg));
    setHfClient(fake(2).c); process.env.HIGGSFIELD_DAILY_CAP_USD = '1';
    await expect(startShots(d, ctx(), id)).rejects.toThrow(/limit/);
    expect(promptFor('worn', { slot: 'earrings', name: 'Jhumka', material: 'Brass' })).toContain('ear');
  });
});
