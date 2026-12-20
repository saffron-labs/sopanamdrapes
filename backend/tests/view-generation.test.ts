import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { eq } from 'drizzle-orm';
import { ornaments, sarees, viewGenerations, walletEntries } from '@/db/schema';
import type { AdminCtx } from '@/lib/audit';
import { addIntakePhoto, createIntakeDraft } from '@/services/bulk-intake';
import { buildBody, parseStatus, verifyWebhook, type HfClient, type HfStatus } from '@/services/higgsfield';
import {
  approveGeneration, handleWebhookDelivery, missingViews, quoteGeneration, refreshPending, rejectGeneration, setHfClient,
  quoteLook, sourcesFor, startGeneration, startLook,
} from '@/services/view-generation';
import { LOCAL_DIR } from '@/services/storage';
import { freshDb as emptyDb } from './helpers';
import { resetEnvCache } from '@/lib/env';
import { ornamentPhoto } from '@/lib/ornament-photo';
import sharp from 'sharp';
import { aspectFor } from '@/services/look-board';

/** A clean database whose AI photo wallet has ₹1,000, so photos can start. */
const freshDb = async () => { const d = await emptyDb(); await d.insert(walletEntries).values({ kind: 'recharge', amountPaise: 100_000, note: 'test', createdBy: 'test' }); return d; };

const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1]);
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82]);
const ctx = (role: AdminCtx['role'] = 'manager'): AdminCtx => ({ id: '00000000-0000-0000-0000-000000000001', email: 'a@b.test', role, ip: '1.1.1.1', ua: 't' });
const files: string[] = [];

/** A real 40x30 photo, so the accessory board can be drawn from it. */
const realPng = async () => new Uint8Array(await sharp({ create: { width: 40, height: 30, channels: 3, background: '#b8860b' } }).png().toBuffer());

type Fake = HfClient & { submits: { model: string; body: Record<string, unknown>; webhookUrl?: string }[]; statuses: Map<string, HfStatus>; uploads: number; uploaded: Uint8Array[] };
function fake(price: number | null = 0.0126, photo: Uint8Array = png): Fake {
  let n = 0;
  const f: Fake = {
    submits: [], statuses: new Map(), uploads: 0, uploaded: [],
    estimate: async () => price,
    submit: async (model, body, o) => { f.submits.push({ model, body, webhookUrl: o.webhookUrl }); const id = `req-${++n}`; f.statuses.set(id, { status: 'queued', images: [] }); return { requestId: id }; },
    status: async (id) => f.statuses.get(id)!,
    upload: async (bytes) => { f.uploads++; f.uploaded.push(bytes); return `https://hf.example/up/${f.uploads}.jpg`; },
    download: async () => photo,
  };
  return f;
}

async function saree(d: Awaited<ReturnType<typeof freshDb>>, views: (Parameters<typeof addIntakePhoto>[4])[]) {
  const id = await createIntakeDraft(d, ctx(), { title: 'Maroon Banarasi', batch: 'b1' });
  await d.update(sarees).set({ colour: 'Royal Maroon', fabric: 'Banarasi Silk' }).where(eq(sarees.id, id));
  for (const v of views) files.push(await addIntakePhoto(d, ctx(), id, jpg, v));
  return id;
}
const row = async (d: Awaited<ReturnType<typeof freshDb>>, id: string) => (await d.select().from(sarees).where(eq(sarees.id, id)))[0]!;

beforeEach(async () => { await freshDb(); delete process.env.HIGGSFIELD_DAILY_CAP_USD; });
afterEach(async () => {
  setHfClient(undefined);
  const d = await freshDb();
  for (const g of await d.select().from(viewGenerations)) if (g.resultUrl) files.push(g.resultUrl);
  for (const u of files.splice(0)) await fs.rm(`${LOCAL_DIR}/${u.replace('/media/', '')}`, { force: true });
});

describe('Higgsfield view generation', () => {
  it('picks 1-2 real photos and only the views that are missing', async () => {
    const d = await freshDb();
    const id = await saree(d, ['model', 'detail', 'back']);
    const r = await row(d, id);
    expect(sourcesFor(r)).toEqual([r.views.model, r.views.detail]);
    expect(missingViews(r, [])).toEqual(['close', 'pallu']);
    expect(missingViews(r, [{ view: 'close', status: 'in_progress' }])).toEqual(['pallu']);
    // the full view is never generated while a real photo can be the full view
    const only = await saree(d, [null]);
    expect(missingViews(await row(d, only), [])).toEqual(['close', 'back', 'pallu', 'detail']);
  });

  it('builds the request body for the cheapest model and keeps the saree in the prompt', () => {
    const b = buildBody('marketing-studio/image', 'p', ['https://x/1.jpg']);
    expect(b).toEqual({ prompt: 'p', image_urls: ['https://x/1.jpg'], quality: 'medium', resolution: '1k', aspect_ratio: '3:4', enhance_prompt: false });
    expect(buildBody('alibaba/qwen-image-3/edit', 'p', ['a', 'b', 'c', 'd']).image_urls).toHaveLength(3);
  });

  it('quotes before running, refuses to pass the daily cap, and refuses a changed price', async () => {
    const d = await freshDb();
    const hf = fake(0.05); setHfClient(hf);
    const id = await saree(d, ['model']);
    const q = await quoteGeneration(d, ctx(), [id]);
    expect(q).toMatchObject({ views: 4, usdEach: 0.05, usdTotal: 0.2, inrTotal: 17, spentTodayUsd: 0, capUsd: 5 });
    expect(hf.submits).toHaveLength(0);
    await expect(startGeneration(d, ctx(), [id], { maxUsd: 0.1 })).rejects.toThrow(/price changed/);
    process.env.HIGGSFIELD_DAILY_CAP_USD = '0.15';
    await expect(startGeneration(d, ctx(), [id])).rejects.toThrow(/today's AI photo limit/);
    expect(hf.submits).toHaveLength(0);
    await expect(quoteGeneration(d, ctx('staff'), [id])).rejects.toThrow();
  });

  it('runs one request per missing view, then approve puts the photo in its slot', async () => {
    const d = await freshDb();
    const hf = fake(); setHfClient(hf);
    const id = await saree(d, ['model', 'pallu']);
    const r = await startGeneration(d, ctx(), [id], { webhookUrl: 'https://shop.test/api/v1/webhooks/higgsfield' });
    expect(r).toMatchObject({ started: 3, skipped: [] });
    expect(hf.uploads).toBe(2); // local dev photos are not public, so they are uploaded to Higgsfield first
    expect(hf.submits.map((s) => (s.body.prompt as string).slice(0, 12))).toEqual(['Waist-up por', 'Full-length ', 'Close-up of ']);
    expect(hf.submits[0]!.body.prompt).toContain('Royal Maroon, Banarasi Silk');
    expect(hf.submits[0]!.webhookUrl).toContain('/webhooks/higgsfield');
    // nothing new to start while those run
    await expect(startGeneration(d, ctx(), [id])).rejects.toThrow(/already has a photo or is being generated/);

    hf.statuses.set('req-1', { status: 'completed', images: ['https://cdn.hf/1.png'] });
    hf.statuses.set('req-2', { status: 'nsfw', images: [] });
    expect(await refreshPending(d, id)).toBe(2);
    const gens = await d.select().from(viewGenerations).where(eq(viewGenerations.sareeId, id));
    const close = gens.find((g) => g.view === 'close')!;
    expect(close).toMatchObject({ status: 'ready', costUsd: '0.0126' });
    expect(close.resultUrl).toMatch(/^\/media\/saree-/);
    expect(gens.find((g) => g.view === 'back')).toMatchObject({ status: 'failed', error: expect.stringMatching(/unsafe/) });
    expect((await row(d, id)).views.close).toBeUndefined(); // not used until approved

    await approveGeneration(d, ctx(), close.id);
    const after = await row(d, id);
    expect(after.views.close).toBe(close.resultUrl);
    expect(after.images).toContain(close.resultUrl);
    await expect(approveGeneration(d, ctx(), close.id)).rejects.toThrow(/not ready/);
    await rejectGeneration(d, ctx(), gens.find((g) => g.view === 'back')!.id);
    // the failed back view can now be generated again
    expect((await quoteGeneration(d, ctx(), [id])).sarees[0]!.views).toEqual(['back']);
  });

  it('improves the Full view on request and keeps the original as an extra photo', async () => {
    const d = await freshDb();
    const hf = fake(); setHfClient(hf);
    const id = await saree(d, ['model', 'detail']);
    const original = (await row(d, id)).views.model!;
    // not offered by "Generate missing views", only when asked for
    expect((await quoteGeneration(d, ctx(), [id], ['model'])).views).toBe(0);
    expect((await quoteGeneration(d, ctx(), [id], ['model'], { redo: true })).sarees[0]!.views).toEqual(['model']);
    const r = await startGeneration(d, ctx(), [id], { only: ['model'], redo: true });
    expect(r.started).toBe(1);
    expect(hf.submits[0]!.body.prompt).toMatch(/^Remake the first reference photo/);
    expect(hf.submits[0]!.body.image_urls).toHaveLength(2);
    // one at a time
    expect((await quoteGeneration(d, ctx(), [id], ['model'], { redo: true })).views).toBe(0);
    hf.statuses.set('req-1', { status: 'completed', images: ['https://cdn.hf/1.png'] });
    await refreshPending(d, id);
    const [g] = await d.select().from(viewGenerations).where(eq(viewGenerations.sareeId, id));
    await approveGeneration(d, ctx(), g!.id);
    const after = await row(d, id);
    expect(after.views.model).toBe(g!.resultUrl);
    expect(after.images[0]).toBe(g!.resultUrl);
    expect(after.images).toContain(original);
  });

  it('makes a style suggestion photo by editing the Full view, with the accessories on one board', async () => {
    const d = await freshDb();
    const hf = fake(0.0126, await realPng()); setHfClient(hf);
    const id = await saree(d, ['model']);
    await d.insert(ornaments).values([
      { id: 'OR00001', slot: 'necklace', name: 'Temple Necklace', mrpPaise: 100, images: ['https://cdn.test/n.jpg'] },
      { id: 'OR00002', slot: 'necklace', name: 'Second Necklace', mrpPaise: 100, images: ['https://cdn.test/n2.jpg'] },
      { id: 'OR00003', slot: 'earrings', name: 'Jhumka', mrpPaise: 100, shots: { product: 'https://cdn.test/e.jpg' } },
      { id: 'OR00044', slot: 'bangles', name: 'No Photo Bangles', mrpPaise: 100 },
    ]);
    expect((await quoteLook(d, ctx(), id, 'bridal', [])).problem).toMatch(/accessory/);
    const q = await quoteLook(d, ctx(), id, 'bridal', ['OR00001', 'OR00002', 'OR00003', 'OR00044']);
    // one per type, only pieces with a photo
    expect(q.pieces.map((p) => p.id)).toEqual(['OR00001', 'OR00003']);
    // the Full view plus one accessory board
    expect(q).toMatchObject({ references: 2, views: 1, problem: undefined, model: 'marketing-studio/image/sunburst' });
    await startLook(d, ctx(), id, 'bridal', ['OR00001', 'OR00002', 'OR00003', 'OR00044']);
    const { model, body } = hf.submits[0]!;
    expect(model).toBe('marketing-studio/image/sunburst');
    expect(body).toMatchObject({ quality: 'medium', resolution: '2k', aspect_ratio: '3:4' });
    expect(body.image_urls).toEqual(['https://hf.example/up/1.jpg', 'https://hf.example/up/2.jpg']);
    // the board is a real JPEG with both accessories side by side
    const meta = await sharp(hf.uploaded[1]!).metadata();
    expect(meta).toMatchObject({ format: 'jpeg', width: 2 * 640 + 3 * 24, height: 640 + 2 * 24 });
    expect(body.prompt).toContain('Edit reference photo 1');
    expect(body.prompt).toContain('read left to right, top to bottom: 1 the necklace (Temple Necklace); 2 the earrings (Jhumka)');
    expect(body.prompt).toContain('whole head, face and hair fully in frame');
    expect(body.prompt).toContain('Full bridal');
    expect((await quoteLook(d, ctx(), id, 'bridal', ['OR00001'])).problem).toMatch(/already being made/);
    const [charge] = await d.select().from(walletEntries).where(eq(walletEntries.kind, 'charge'));
    expect(charge).toMatchObject({ label: 'Full bridal look', productId: id });

    hf.statuses.set('req-1', { status: 'completed', images: ['https://cdn.hf/look.png'] });
    await refreshPending(d, id);
    const [g] = await d.select().from(viewGenerations).where(eq(viewGenerations.sareeId, id));
    expect(g).toMatchObject({ view: 'look_bridal', status: 'ready' });
    const before = await row(d, id);
    expect(await approveGeneration(d, ctx(), g!.id)).toEqual({ view: 'look_bridal', url: g!.resultUrl });
    // a look photo does not touch the saree's own photos
    expect(await row(d, id)).toMatchObject({ views: before.views, images: before.images });
  });

  it('sends the accessory photos one by one when the board cannot be drawn, plus the weave close-up', async () => {
    const d = await freshDb();
    const hf = fake(); setHfClient(hf); // its photos are not readable images
    const id = await saree(d, ['model', 'detail']);
    await d.insert(ornaments).values([
      { id: 'OR00001', slot: 'necklace', name: 'Temple Necklace', mrpPaise: 100, images: ['https://cdn.test/n.jpg'] },
      { id: 'OR00003', slot: 'earrings', name: 'Jhumka', mrpPaise: 100, images: ['https://cdn.test/e.jpg'] },
    ]);
    expect((await quoteLook(d, ctx(), id, 'default', ['OR00001', 'OR00003'])).references).toBe(3);
    await startLook(d, ctx(), id, 'default', ['OR00001', 'OR00003']);
    const body = hf.submits[0]!.body;
    expect(body.image_urls).toEqual(['https://hf.example/up/1.jpg', 'https://cdn.test/n.jpg', 'https://cdn.test/e.jpg', 'https://hf.example/up/2.jpg']);
    expect(body.prompt).toContain('Reference photo 2 is the necklace (Temple Necklace). Reference photo 3 is the earrings (Jhumka).');
    expect(body.prompt).toContain('Reference photo 4 is a close-up of the saree fabric');
  });

  it('matches the look photo shape to the Full view, so the head is not cropped', async () => {
    const photo = (width: number, height: number) => sharp({ create: { width, height, channels: 3, background: '#fff' } }).jpeg().toBuffer().then((b) => new Uint8Array(b));
    expect(await aspectFor(await photo(687, 1024))).toBe('2:3');
    expect(await aspectFor(await photo(900, 1200))).toBe('3:4');
    expect(await aspectFor(await photo(720, 1280))).toBe('9:16');
    expect(await aspectFor(await photo(1200, 800))).toBe('1:1');
    expect(await aspectFor(jpg)).toBe('3:4'); // unreadable
  });

  it('keeps the saree views on their own model and settings', async () => {
    const d = await freshDb();
    const hf = fake(); setHfClient(hf);
    const id = await saree(d, ['model']);
    await startGeneration(d, ctx(), [id], { only: ['back'] });
    expect(hf.submits[0]).toMatchObject({ model: 'marketing-studio/image', body: { quality: 'medium', resolution: '1k' } });
  });

  it('uses the storefront photo for seeded accessories whose image is a placeholder', async () => {
    const d = await freshDb();
    const hf = fake(); setHfClient(hf);
    const id = await saree(d, ['model']);
    await d.insert(ornaments).values([{ id: 'OR00007', slot: 'earrings', name: 'Jhumka', mrpPaise: 100, images: ['/images/ornaments/OR00007.png'] }]);
    await expect(startLook(d, ctx(), id, 'light', ['OR00007'])).rejects.toThrow(/not reachable/); // APP_ORIGIN is http in tests
    process.env.APP_ORIGIN = 'https://shop.test'; resetEnvCache();
    try {
      await startLook(d, ctx(), id, 'light', ['OR00007']);
      expect(hf.submits.at(-1)!.body.image_urls).toContain('https://shop.test/img/orn/OR00007.jpg');
    } finally { process.env.APP_ORIGIN = 'http://localhost:3000'; resetEnvCache(); }
  });

  it('picks a real accessory photo, else the built-in storefront photo', () => {
    expect(ornamentPhoto({ id: 'OR00001', images: ['/images/ornaments/OR00001.png'], shots: {} }, { small: true })).toBe('/img/orn/OR00001-s.jpg');
    expect(ornamentPhoto({ id: 'OR00001', images: ['https://cdn.test/a.jpg'], shots: {} })).toBe('https://cdn.test/a.jpg');
    expect(ornamentPhoto({ id: 'OR00030', images: ['/images/x.png'], shots: {} })).toBeUndefined();
  });

  it('accepts a webhook result for a known request', async () => {
    const d = await freshDb();
    const hf = fake(); setHfClient(hf);
    const id = await saree(d, ['model']);
    await startGeneration(d, ctx(), [id], { only: ['back'] });
    const st = parseStatus({ request_id: 'req-1', status: 'completed', payload: { images: [{ url: 'https://cdn.hf/x.png', content_type: 'image/png' }] } });
    expect(await handleWebhookDelivery(d, 'req-1', st)).toBe(true);
    expect(await handleWebhookDelivery(d, 'nope', st)).toBe(false);
    const [g] = await d.select().from(viewGenerations);
    expect(g).toMatchObject({ view: 'back', status: 'ready' });
  });

  it('verifies Standard Webhooks signatures', () => {
    const secret = `whsec_${Buffer.from('topsecretkey-topsecretkey').toString('base64')}`;
    const body = '{"request_id":"r1","status":"completed"}';
    const ts = String(Math.floor(Date.now() / 1000));
    const sig = crypto.createHmac('sha256', Buffer.from(secret.slice(6), 'base64')).update(`msg_1.${ts}.${body}`).digest('base64');
    const h = (s: string, t = ts) => new Headers({ 'webhook-id': 'msg_1', 'webhook-timestamp': t, 'webhook-signature': s });
    expect(verifyWebhook(secret, h(`v1,${sig}`), body)).toBe(true);
    expect(verifyWebhook(secret, h(`v1,bad v1,${sig}`), body)).toBe(true);
    expect(verifyWebhook(secret, h(`v1,${sig}`), body + ' ')).toBe(false);
    expect(verifyWebhook(secret, h(`v1,${sig}`, String(Number(ts) - 600)), body)).toBe(false);
    expect(verifyWebhook('', h(`v1,${sig}`), body)).toBe(false);
  });
});
