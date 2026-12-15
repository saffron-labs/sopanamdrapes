// "Generate missing views": makes Styling Room photos (Close-up, Back, Pallu, The weave, Full view) of a saree from
// 1-2 of its real photos with Higgsfield. Cost is quoted before anything runs, every run is capped per day, results
// are copied into our own storage, and a generated photo is used only after an admin approves it.
import fs from 'node:fs/promises';
import path from 'node:path';
import { and, desc, eq, gte, inArray, isNotNull, lt, sql } from 'drizzle-orm';
import type { Db } from '@/db/client';
import { sarees, VIEW_KEYS, VIEW_LABELS, viewGenerations, type ViewKey } from '@/db/schema';
import { audit, type AdminCtx } from '@/lib/audit';
import { badRequest, notFound } from '@/lib/errors';
import { assertCan } from '@/lib/rbac';
import { fullViewOf, orderImages, pruneViews } from './bulk-intake';
import { buildBody, hfConfig, hfConfigured, httpClient, type HfClient, type HfStatus } from './higgsfield';
import { LOCAL_DIR, MEDIA_NAME, storeProductImage } from './storage';
import { chargePhoto, notEnoughMessage, refundFailed, walletQuote, type WalletQuote } from './ai-wallet';

type Row = typeof sarees.$inferSelect;
type Gen = typeof viewGenerations.$inferSelect;

let override: HfClient | undefined;
export const setHfClient = (c: HfClient | undefined) => { override = c; };
const client = (): HfClient => {
  if (override) return override;
  if (!hfConfigured()) throw badRequest('Higgsfield is not set up on this server. Add HIGGSFIELD_API_KEY_ID and HIGGSFIELD_API_KEY_SECRET');
  return httpClient();
};

const PENDING = ['queued', 'in_progress'] as const;
const MAX_RESULT_BYTES = 15 * 1024 * 1024;

// ───────── prompts ─────────

const KEEP = 'This is a product photo for a saree shop. Use the reference photo(s) of this exact saree and keep it identical: the same colours, the same border width and zari pattern, the same motifs and their spacing, the same pallu design, the same fabric and sheen, and the same blouse. Keep the same model (face, skin tone, hairstyle, jewellery), the same setting and the same natural light as the reference. Photorealistic fashion catalogue photograph, sharp focus, true-to-life colour. Do not invent, add or change any design element. No text, no watermark, no logos.';

const VIEW_PROMPTS: Record<ViewKey, string> = {
  model: 'Full-length front view: the model stands naturally facing the camera, the whole saree visible from shoulder to hem, pleats neat and the pallu over the left shoulder.',
  close: 'Waist-up portrait of the same model facing the camera, showing the blouse, the pleated pallu across the shoulder and the border near the face. The saree fabric fills the lower half of the frame.',
  back: 'Full-length view from behind: the model faces away from the camera, showing the back of the blouse and how the pallu falls down the back to below the waist.',
  pallu: 'The model holds out and spreads the pallu with both hands, turned slightly towards the camera, so the full pallu design and its end border are clearly visible.',
  detail: 'Close-up of the fabric only, no face and no hands: the weave, the zari border and the motifs fill the frame, shown flat in soft daylight with crisp thread detail.',
};

export const promptFor = (view: ViewKey, row: Pick<Row, 'name' | 'colour' | 'fabric'>) =>
  `${VIEW_PROMPTS[view]} The saree: ${[row.colour, row.fabric, row.name].filter(Boolean).join(', ') || 'see the reference'}. ${KEEP}`;

// ───────── which photos to send, which views to make ─────────

/** 1-2 real photos: the full view first, then the most informative other view (weave, pallu, close-up, back). */
export function sourcesFor(row: Pick<Row, 'views' | 'images'>, generated: Set<string> = new Set()): string[] {
  const real = (u?: string) => !!u && !generated.has(u);
  const main = fullViewOf(row);
  const second = (['detail', 'pallu', 'close', 'back'] as ViewKey[]).map((k) => row.views[k]).find((u) => real(u) && u !== main);
  return [main, second].filter((u): u is string => real(u)).slice(0, 2);
}

/** Views with no photo and no generation already running or waiting for approval. The full view needs a real photo. */
export function missingViews(row: Pick<Row, 'views' | 'images'>, open: Pick<Gen, 'view' | 'status'>[]): ViewKey[] {
  const busy = new Set(open.filter((g) => g.status === 'queued' || g.status === 'in_progress' || g.status === 'ready').map((g) => g.view));
  const hasMain = !!fullViewOf(row);
  return VIEW_KEYS.filter((k) => !row.views[k] && !busy.has(k) && !(k === 'model' && hasMain));
}

export async function spentTodayUsd(db: Db): Promise<number> {
  // "Today" in India, where the shop is.
  const IST = 5.5 * 3600_000;
  const d = new Date(Date.now() + IST); d.setUTCHours(0, 0, 0, 0);
  const start = new Date(d.getTime() - IST);
  const [r] = await db.select({ s: sql<string | null>`coalesce(sum(${viewGenerations.costUsd}), 0)` }).from(viewGenerations)
    .where(and(gte(viewGenerations.createdAt, start), isNotNull(viewGenerations.requestId)));
  return Number(r?.s ?? 0);
}

export type Quote = { sarees: { id: string; name: string; views: ViewKey[]; problem?: string }[]; views: number; usdEach: number | null; usdTotal: number | null; inrTotal: number | null; spentTodayUsd: number; capUsd: number; overCap: boolean; model: string; configured: boolean; wallet: WalletQuote };

/** What "Generate missing views" would make for these sarees, and what it would cost. Nothing is run. */
export async function quoteGeneration(db: Db, ctx: AdminCtx, ids: string[], only?: ViewKey[]): Promise<Quote> {
  assertCan(ctx.role, 'catalog.write');
  const unique = [...new Set(ids)].filter((i) => /^SA\d{5}$/.test(i)).slice(0, 100);
  const rows = unique.length ? await db.select().from(sarees).where(inArray(sarees.id, unique)) : [];
  const open = rows.length ? await db.select({ sareeId: viewGenerations.sareeId, view: viewGenerations.view, status: viewGenerations.status, resultUrl: viewGenerations.resultUrl }).from(viewGenerations).where(inArray(viewGenerations.sareeId, rows.map((r) => r.id))) : [];
  const c = hfConfig();
  const out: Quote['sarees'] = rows.map((r) => {
    const mine = open.filter((g) => g.sareeId === r.id);
    let views = missingViews(r, mine);
    if (only?.length) views = views.filter((v) => only.includes(v));
    const problem = sourcesFor(r).length === 0 ? 'needs a real photo first' : undefined;
    return { id: r.id, name: r.name, views: problem ? [] : views, problem };
  });
  const count = out.reduce((n, s) => n + s.views.length, 0);
  let usdEach: number | null = null;
  const sample = rows.find((r) => sourcesFor(r).length);
  if (count && sample && (override || hfConfigured())) {
    usdEach = await client().estimate(c.model, buildBody(c.model, promptFor('back', sample), sourcesFor(sample).map(() => 'https://example.com/reference.jpg')));
  }
  const usdTotal = usdEach == null ? null : Math.round(usdEach * count * 10000) / 10000;
  const spent = await spentTodayUsd(db);
  return {
    sarees: out, views: count, usdEach, usdTotal, inrTotal: usdTotal == null ? null : Math.round(usdTotal * c.usdToInr), spentTodayUsd: spent, capUsd: c.dailyCapUsd,
    overCap: usdTotal != null && spent + usdTotal > c.dailyCapUsd + 1e-9, model: c.model, configured: !!override || hfConfigured(), wallet: await walletQuote(db, 'saree', count),
  };
}

/** Higgsfield needs public https URLs. Photos on this server's own disk (local dev) are uploaded to Higgsfield first. */
async function publicUrl(hf: HfClient, url: string): Promise<string> {
  if (/^https:\/\//.test(url)) return url;
  const m = url.match(/^\/media\/(.+)$/);
  if (!m || !MEDIA_NAME.test(m[1]!)) throw badRequest('A reference photo is not reachable');
  const bytes = await fs.readFile(path.join(LOCAL_DIR, m[1]!));
  return hf.upload(new Uint8Array(bytes), m[1]!.endsWith('.png') ? 'image/png' : m[1]!.endsWith('.webp') ? 'image/webp' : 'image/jpeg');
}

/**
 * Starts one Higgsfield request per missing view for each saree. Refuses to go over the daily spend cap.
 * `webhookUrl` is where Higgsfield reports back; without one, the admin page and the cron poll for results.
 */
export async function startGeneration(db: Db, ctx: AdminCtx, ids: string[], opts: { only?: ViewKey[]; webhookUrl?: string; maxUsd?: number; maxPaise?: number } = {}): Promise<{ started: number; usd: number; paise: number; skipped: string[] }> {
  const q = await quoteGeneration(db, ctx, ids, opts.only);
  if (!q.views) throw badRequest(q.sarees.find((s) => s.problem) ? `Nothing to generate: ${q.sarees.filter((s) => s.problem).map((s) => `${s.id} ${s.problem}`).join('; ')}` : 'Every view already has a photo or is being generated');
  const each = q.usdEach ?? 0;
  if (opts.maxUsd != null && q.usdTotal != null && q.usdTotal > opts.maxUsd + 1e-9) throw badRequest(`The price changed to $${q.usdTotal.toFixed(2)}. Check it and try again`);
  if (opts.maxPaise != null && q.wallet.totalPaise > opts.maxPaise) throw badRequest('The photo price changed. Check it and try again');
  if (!q.wallet.enough) throw badRequest(notEnoughMessage(q.wallet, q.views));
  if (q.spentTodayUsd + each * q.views > q.capUsd + 1e-9) throw badRequest("That would pass today's AI photo limit. Try fewer sarees, or try again tomorrow");
  const hf = client();
  const c = hfConfig();
  let started = 0; let paise = 0; let broke = false; const skipped: string[] = [];
  for (const s of q.sarees) {
    if (broke) break;
    if (!s.views.length) continue;
    const [row] = await db.select().from(sarees).where(eq(sarees.id, s.id));
    if (!row) continue;
    let refs: string[];
    try { refs = await Promise.all(sourcesFor(row).map((u) => publicUrl(hf, u))); } catch (e) { skipped.push(`${s.id}: ${e instanceof Error ? e.message : 'photo not reachable'}`); continue; }
    for (const view of s.views) {
      const prompt = promptFor(view, row);
      // The photo row and its wallet charge are made together: no photo is ever made without being paid for.
      let g: Gen; let price = 0;
      try {
        g = await db.transaction(async (tx) => {
          const [ins] = await tx.insert(viewGenerations).values({ sareeId: s.id, view, model: c.model, prompt, sourceUrls: sourcesFor(row), createdBy: ctx.email, costUsd: q.usdEach == null ? null : String(q.usdEach) }).returning();
          price = await chargePhoto(tx, { item: 'saree', generationId: ins!.id, productId: s.id, label: VIEW_LABELS[view], costUsd: q.usdEach, by: ctx.email });
          return ins!;
        });
      } catch (e) {
        skipped.push(`${s.id} ${VIEW_LABELS[view]}: ${e instanceof Error ? e.message : 'could not charge the wallet'}`);
        broke = true; break;
      }
      try {
        const { requestId } = await hf.submit(c.model, buildBody(c.model, prompt, refs), { webhookUrl: opts.webhookUrl, idempotencyKey: g!.id });
        await db.update(viewGenerations).set({ requestId, updatedAt: new Date() }).where(eq(viewGenerations.id, g!.id));
        started++; paise += price;
      } catch (e) {
        const msg = e instanceof Error ? e.message.slice(0, 200) : 'could not start';
        await db.update(viewGenerations).set({ status: 'failed', error: msg, costUsd: null, updatedAt: new Date() }).where(eq(viewGenerations.id, g!.id));
        skipped.push(`${s.id} ${VIEW_LABELS[view]}: ${msg}`);
        if (/API key|out of credits/.test(msg)) { broke = true; break; } // the rest would fail the same way
      }
    }
    await audit(db, ctx, 'saree.views_generate', 'saree', s.id, null, { views: s.views, model: c.model, usdEach: q.usdEach });
  }
  await refundFailed(db);
  return { started, usd: Math.round(each * started * 10000) / 10000, paise, skipped };
}

// ───────── results ─────────

/** Applies a Higgsfield status to a job: on success the photo is copied into our storage and waits for approval. */
export async function applyStatus(db: Db, g: Gen, st: HfStatus, hf?: HfClient): Promise<Gen['status']> {
  if (g.status !== 'queued' && g.status !== 'in_progress') return g.status;
  if (st.status === 'queued' || st.status === 'in_progress') {
    if (st.status !== g.status) await db.update(viewGenerations).set({ status: st.status, updatedAt: new Date() }).where(eq(viewGenerations.id, g.id));
    return st.status;
  }
  if (st.status !== 'completed' || !st.images[0]) {
    const error = st.status === 'nsfw' ? 'Higgsfield flagged the result as unsafe' : st.status === 'canceled' ? 'Cancelled' : st.error || 'Generation failed';
    await db.update(viewGenerations).set({ status: 'failed', error, updatedAt: new Date() }).where(eq(viewGenerations.id, g.id));
    await refundFailed(db);
    return 'failed';
  }
  try {
    const bytes = await (hf ?? client()).download(st.images[0]);
    const url = await storeProductImage('saree', g.sareeId, bytes, MAX_RESULT_BYTES);
    const [done] = await db.update(viewGenerations).set({ status: 'ready', resultUrl: url, updatedAt: new Date() })
      .where(and(eq(viewGenerations.id, g.id), inArray(viewGenerations.status, [...PENDING]))).returning({ id: viewGenerations.id });
    return done ? 'ready' : g.status;
  } catch (e) {
    await db.update(viewGenerations).set({ status: 'failed', error: e instanceof Error ? e.message.slice(0, 200) : 'Could not save the result', updatedAt: new Date() }).where(eq(viewGenerations.id, g.id));
    await refundFailed(db);
    return 'failed';
  }
}

/** Asks Higgsfield about running jobs (all, or one saree's). Jobs older than 2 hours are given up on. */
export async function refreshPending(db: Db, sareeId?: string, limit = 20): Promise<number> {
  const conds = [inArray(viewGenerations.status, [...PENDING]), isNotNull(viewGenerations.requestId)];
  if (sareeId) conds.push(eq(viewGenerations.sareeId, sareeId));
  const jobs = await db.select().from(viewGenerations).where(and(...conds)).orderBy(viewGenerations.createdAt).limit(limit);
  if (!jobs.length) return 0;
  await db.update(viewGenerations).set({ status: 'failed', error: 'Timed out', updatedAt: new Date() })
    .where(and(inArray(viewGenerations.status, [...PENDING]), lt(viewGenerations.createdAt, new Date(Date.now() - 2 * 3600_000))));
  await refundFailed(db);
  const hf = client();
  let changed = 0;
  for (const g of jobs) {
    try { const st = await hf.status(g.requestId!); if ((await applyStatus(db, g, st, hf)) !== g.status) changed++; }
    catch (e) { console.error('[views] status', g.id, e instanceof Error ? e.message : e); }
  }
  return changed;
}

/** A verified webhook delivery from Higgsfield. Unknown request ids are ignored. */
export async function handleWebhookDelivery(db: Db, requestId: string, st: HfStatus): Promise<boolean> {
  const [g] = await db.select().from(viewGenerations).where(eq(viewGenerations.requestId, requestId));
  if (!g) return false;
  await applyStatus(db, g, st);
  return true;
}

export async function listGenerations(db: Db, ctx: AdminCtx, sareeIds: string[]) {
  assertCan(ctx.role, 'catalog.read');
  if (!sareeIds.length) return [];
  return db.select().from(viewGenerations).where(and(inArray(viewGenerations.sareeId, sareeIds), inArray(viewGenerations.status, ['queued', 'in_progress', 'ready', 'failed'])))
    .orderBy(desc(viewGenerations.createdAt)).limit(200);
}

/** Uses an approved generated photo in its view slot (replacing what was there) and as part of the saree's photos. */
export async function approveGeneration(db: Db, ctx: AdminCtx, genId: string): Promise<void> {
  assertCan(ctx.role, 'catalog.write');
  await db.transaction(async (tx) => {
    const [g] = await tx.select().from(viewGenerations).where(eq(viewGenerations.id, genId)).for('update');
    if (!g) throw notFound('Generated photo not found');
    if (g.status !== 'ready' || !g.resultUrl) throw badRequest('That photo is not ready to approve');
    const [cur] = await tx.select({ images: sarees.images, views: sarees.views }).from(sarees).where(eq(sarees.id, g.sareeId)).for('update');
    if (!cur) throw notFound('Saree not found');
    const old = cur.views[g.view];
    const views = { ...cur.views, [g.view]: g.resultUrl };
    const images = orderImages(views, [...cur.images.filter((u) => u !== old), g.resultUrl]);
    if (!images.includes(g.resultUrl)) throw badRequest('A saree can have up to 8 photos. Remove one first');
    await tx.update(sarees).set({ images, views: pruneViews(views, images), updatedAt: new Date() }).where(eq(sarees.id, g.sareeId));
    await tx.update(viewGenerations).set({ status: 'approved', updatedAt: new Date() }).where(eq(viewGenerations.id, g.id));
    await audit(tx, ctx, 'saree.view_approve', 'saree', g.sareeId, { [g.view]: old ?? null }, { [g.view]: g.resultUrl, generation: g.id });
  });
}

export async function rejectGeneration(db: Db, ctx: AdminCtx, genId: string): Promise<void> {
  assertCan(ctx.role, 'catalog.write');
  const [g] = await db.update(viewGenerations).set({ status: 'rejected', updatedAt: new Date() })
    .where(and(eq(viewGenerations.id, genId), inArray(viewGenerations.status, ['ready', 'failed']))).returning();
  if (!g) throw badRequest('That photo cannot be dismissed');
  await audit(db, ctx, 'saree.view_reject', 'saree', g.sareeId, null, { view: g.view, generation: g.id });
}

export const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
