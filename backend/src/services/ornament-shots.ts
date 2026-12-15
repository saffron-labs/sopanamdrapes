// Three photos per ornament: the product shot (uploaded by hand) and two more (worn, close-up) that are uploaded
// by hand or made by Higgsfield from the product photo. Same rules as saree views: the price is quoted first, daily
// spend is capped, results are copied into our storage, and a generated photo is used only after an admin approves it.
import fs from 'node:fs/promises';
import path from 'node:path';
import { and, desc, eq, gte, inArray, isNotNull, lt, sql } from 'drizzle-orm';
import type { Db } from '@/db/client';
import { ornamentGenerations, ornaments, SHOT_KEYS, viewGenerations, type ShotKey, type Slot } from '@/db/schema';
import { audit, type AdminCtx } from '@/lib/audit';
import { badRequest, notFound } from '@/lib/errors';
import { assertCan } from '@/lib/rbac';
import { buildBody, hfConfig, hfConfigured, httpClient, type HfClient, type HfStatus } from './higgsfield';
import { LOCAL_DIR, MEDIA_NAME, storeProductImage } from './storage';
import { chargePhoto, notEnoughMessage, refundFailed, walletQuote, type WalletQuote } from './ai-wallet';
import { spentTodayUsd } from './view-generation';

type Row = typeof ornaments.$inferSelect;
type Gen = typeof ornamentGenerations.$inferSelect;
export type Shots = Partial<Record<ShotKey, string>>;

const MAX_IMAGES = 8;
const PENDING = ['queued', 'in_progress'] as const;
const MAX_RESULT_BYTES = 15 * 1024 * 1024;
export const GENERATED_SHOTS: ShotKey[] = ['worn', 'close'];

let override: HfClient | undefined;
export const setHfClient = (c: HfClient | undefined) => { override = c; };
const client = (): HfClient => {
  if (override) return override;
  if (!hfConfigured()) throw badRequest('Higgsfield is not set up on this server. Add HIGGSFIELD_API_KEY_ID and HIGGSFIELD_API_KEY_SECRET');
  return httpClient();
};

// ───────── what each photo is, per kind of ornament ─────────

const WORN: Record<Slot, { label: string; scene: string }> = {
  necklace: { label: 'Worn on the neck', scene: 'An Indian woman wearing this necklace, shown from the chin to the collarbone, the necklace resting naturally on her neckline.' },
  bangles: { label: 'On a hand', scene: 'A graceful woman’s hand and forearm wearing these bangles, resting naturally, manicured nails, soft focus background.' },
  earrings: { label: 'Worn on the ear', scene: 'A side profile of an Indian woman from the jaw to the temple, wearing this earring on her ear, hair tucked back.' },
  ring: { label: 'On a finger', scene: 'A graceful woman’s hand with this ring worn on one finger, fingers softly curved, manicured nails.' },
  anklet: { label: 'On an ankle', scene: 'A woman’s ankle and foot wearing this anklet, standing on a plain light floor.' },
  bracelet: { label: 'On a wrist', scene: 'A graceful woman’s wrist and hand wearing this bracelet, resting naturally.' },
  waistband: { label: 'On the waist', scene: 'A woman’s waist and hips wearing this waistband over a silk saree, three-quarter view from the side.' },
};

export const shotLabel = (slot: Slot, shot: ShotKey): string =>
  shot === 'product' ? 'Product photo' : shot === 'worn' ? WORN[slot].label : 'Close-up';

const KEEP = 'This is a product photo for an Indian jewellery shop. Use the reference photo of this exact piece and keep it identical: the same shape, colours, stones, metal finish, motifs and proportions. Do not invent, add or change any design element. Photorealistic catalogue photograph, sharp focus, true-to-life colour, soft natural light. No text, no watermark, no logos.';

export const promptFor = (shot: ShotKey, row: Pick<Row, 'slot' | 'name' | 'material'>): string => {
  const piece = [row.material, row.name].filter(Boolean).join(', ');
  const scene = shot === 'close'
    ? `A macro close-up of this piece on a plain soft neutral surface, filling the frame so the craftsmanship, stones and metalwork can be seen clearly.`
    : WORN[row.slot].scene;
  return `${scene} The piece: ${piece || 'see the reference'}. ${KEEP}`;
};

// ───────── photos on the ornament ─────────

/** Product shot first, then worn, then close-up, then any other photos; at most 8. */
export function orderShotImages(shots: Shots, images: string[]): string[] {
  const placed = SHOT_KEYS.map((k) => shots[k]).filter((u): u is string => !!u);
  return [...new Set([...placed, ...images])].slice(0, MAX_IMAGES);
}

/** Drops shot entries whose photo is no longer in the ornament's images. */
export function pruneShots(shots: Shots, images: string[]): Shots {
  const keep = new Set(images);
  return Object.fromEntries(Object.entries(shots).filter(([k, u]) => (SHOT_KEYS as readonly string[]).includes(k) && typeof u === 'string' && keep.has(u))) as Shots;
}

/** The real product photo that generated shots are made from. */
export const sourceFor = (r: Pick<Row, 'shots' | 'images'>): string | undefined => r.shots.product ?? r.images.find((u) => !Object.values(r.shots).includes(u));

/** Puts an uploaded photo in one of the three slots, replacing what was there. */
export async function setShotPhoto(db: Db, ctx: AdminCtx, id: string, shot: ShotKey, bytes: Uint8Array): Promise<string> {
  assertCan(ctx.role, 'catalog.write');
  if (!/^OR\d{5}$/.test(id)) throw badRequest('Invalid ornament');
  const [row] = await db.select({ id: ornaments.id }).from(ornaments).where(eq(ornaments.id, id));
  if (!row) throw notFound('Ornament not found');
  const url = await storeProductImage('ornament', id, bytes);
  await db.transaction(async (tx) => {
    const [cur] = await tx.select({ images: ornaments.images, shots: ornaments.shots }).from(ornaments).where(eq(ornaments.id, id)).for('update');
    if (!cur) throw notFound('Ornament not found');
    const old = cur.shots[shot];
    const shots: Shots = { ...cur.shots, [shot]: url };
    const images = orderShotImages(shots, [...cur.images.filter((u) => u !== old), url]);
    if (!images.includes(url)) throw badRequest('An ornament can have up to 8 photos. Remove one first');
    await tx.update(ornaments).set({ images, shots: pruneShots(shots, images), updatedAt: new Date() }).where(eq(ornaments.id, id));
    await audit(tx, ctx, 'ornament.image_add', 'ornament', id, null, { url, shot });
  });
  return url;
}

// ───────── quote and start ─────────

/** Shots with no photo and no generation already running or waiting for approval. Needs a product photo first. */
export function missingShots(row: Pick<Row, 'shots' | 'images'>, open: Pick<Gen, 'shot' | 'status'>[]): ShotKey[] {
  if (!sourceFor(row)) return [];
  const busy = new Set(open.filter((g) => g.status === 'queued' || g.status === 'in_progress' || g.status === 'ready').map((g) => g.shot));
  return GENERATED_SHOTS.filter((k) => !row.shots[k] && !busy.has(k));
}

export type ShotQuote = { id: string; name: string; shots: ShotKey[]; problem?: string; views: number; usdEach: number | null; usdTotal: number | null; inrTotal: number | null; spentTodayUsd: number; capUsd: number; overCap: boolean; model: string; configured: boolean; wallet: WalletQuote };

async function spentToday(db: Db): Promise<number> {
  const IST = 5.5 * 3600_000;
  const d = new Date(Date.now() + IST); d.setUTCHours(0, 0, 0, 0);
  const start = new Date(d.getTime() - IST);
  const [r] = await db.select({ s: sql<string | null>`coalesce(sum(${ornamentGenerations.costUsd}), 0)` }).from(ornamentGenerations)
    .where(and(gte(ornamentGenerations.createdAt, start), isNotNull(ornamentGenerations.requestId)));
  return (await spentTodayUsd(db)) + Number(r?.s ?? 0);
}

/** What "Generate the other photos" would make for one ornament, and what it would cost. Nothing is run. */
export async function quoteShots(db: Db, ctx: AdminCtx, id: string): Promise<ShotQuote> {
  assertCan(ctx.role, 'catalog.write');
  const [row] = await db.select().from(ornaments).where(eq(ornaments.id, id));
  if (!row) throw notFound('Ornament not found');
  const open = await db.select({ shot: ornamentGenerations.shot, status: ornamentGenerations.status }).from(ornamentGenerations).where(eq(ornamentGenerations.ornamentId, id));
  const c = hfConfig();
  const configured = !!override || hfConfigured();
  const problem = sourceFor(row) ? undefined : 'needs a product photo first';
  const shots = missingShots(row, open);
  let usdEach: number | null = null;
  if (shots.length && configured) usdEach = await client().estimate(c.model, buildBody(c.model, promptFor(shots[0]!, row), ['https://example.com/reference.jpg']));
  const usdTotal = usdEach == null ? null : Math.round(usdEach * shots.length * 10000) / 10000;
  const spent = await spentToday(db);
  return {
    id, name: row.name, shots, problem, views: shots.length, usdEach, usdTotal, inrTotal: usdTotal == null ? null : Math.round(usdTotal * c.usdToInr), spentTodayUsd: spent, capUsd: c.dailyCapUsd,
    overCap: usdTotal != null && spent + usdTotal > c.dailyCapUsd + 1e-9, model: c.model, configured, wallet: await walletQuote(db, 'ornament', shots.length),
  };
}

async function publicUrl(hf: HfClient, url: string): Promise<string> {
  if (/^https:\/\//.test(url)) return url;
  const m = url.match(/^\/media\/(.+)$/);
  if (!m || !MEDIA_NAME.test(m[1]!)) throw badRequest('The product photo is not reachable');
  const bytes = await fs.readFile(path.join(LOCAL_DIR, m[1]!));
  return hf.upload(new Uint8Array(bytes), m[1]!.endsWith('.png') ? 'image/png' : m[1]!.endsWith('.webp') ? 'image/webp' : 'image/jpeg');
}

/** Starts one Higgsfield request per missing shot. Refuses to go over the daily spend cap. */
export async function startShots(db: Db, ctx: AdminCtx, id: string, opts: { webhookUrl?: string; maxUsd?: number; maxPaise?: number } = {}): Promise<{ started: number; usd: number; paise: number; skipped: string[] }> {
  const q = await quoteShots(db, ctx, id);
  if (q.problem) throw badRequest(`Nothing to generate: ${q.problem}`);
  if (!q.views) throw badRequest('Both photos already exist or are being made');
  const each = q.usdEach ?? 0;
  if (opts.maxUsd != null && q.usdTotal != null && q.usdTotal > opts.maxUsd + 1e-9) throw badRequest(`The price changed to $${q.usdTotal.toFixed(2)}. Check it and try again`);
  if (opts.maxPaise != null && q.wallet.totalPaise > opts.maxPaise) throw badRequest('The photo price changed. Check it and try again');
  if (!q.wallet.enough) throw badRequest(notEnoughMessage(q.wallet, q.views));
  if (q.spentTodayUsd + each * q.views > q.capUsd + 1e-9) throw badRequest("That would pass today's AI photo limit. Try again tomorrow");
  const [row] = await db.select().from(ornaments).where(eq(ornaments.id, id));
  if (!row) throw notFound('Ornament not found');
  const hf = client();
  const c = hfConfig();
  const source = sourceFor(row)!;
  const skipped: string[] = [];
  let started = 0; let paise = 0;
  let ref: string;
  try { ref = await publicUrl(hf, source); } catch (e) { throw badRequest(e instanceof Error ? e.message : 'The product photo is not reachable'); }
  for (const shot of q.shots) {
    const prompt = promptFor(shot, row);
    // The photo row and its wallet charge are made together: no photo is ever made without being paid for.
    let g: Gen; let price = 0;
    try {
      g = await db.transaction(async (tx) => {
        const [ins] = await tx.insert(ornamentGenerations).values({ ornamentId: id, shot, model: c.model, prompt, sourceUrls: [source], createdBy: ctx.email, costUsd: q.usdEach == null ? null : String(q.usdEach) }).returning();
        price = await chargePhoto(tx, { item: 'ornament', generationId: ins!.id, productId: id, label: shotLabel(row.slot, shot), costUsd: q.usdEach, by: ctx.email });
        return ins!;
      });
    } catch (e) {
      skipped.push(`${shotLabel(row.slot, shot)}: ${e instanceof Error ? e.message : 'could not charge the wallet'}`);
      break;
    }
    try {
      const { requestId } = await hf.submit(c.model, buildBody(c.model, prompt, [ref]), { webhookUrl: opts.webhookUrl, idempotencyKey: g!.id });
      await db.update(ornamentGenerations).set({ requestId, updatedAt: new Date() }).where(eq(ornamentGenerations.id, g!.id));
      started++; paise += price;
    } catch (e) {
      const msg = e instanceof Error ? e.message.slice(0, 200) : 'could not start';
      await db.update(ornamentGenerations).set({ status: 'failed', error: msg, costUsd: null, updatedAt: new Date() }).where(eq(ornamentGenerations.id, g!.id));
      skipped.push(`${shotLabel(row.slot, shot)}: ${msg}`);
      if (/API key|out of credits/.test(msg)) break;
    }
  }
  await audit(db, ctx, 'ornament.shots_generate', 'ornament', id, null, { shots: q.shots, model: c.model, usdEach: q.usdEach });
  await refundFailed(db);
  return { started, usd: Math.round(each * started * 10000) / 10000, paise, skipped };
}

// ───────── results ─────────

export async function applyShotStatus(db: Db, g: Gen, st: HfStatus, hf?: HfClient): Promise<Gen['status']> {
  if (g.status !== 'queued' && g.status !== 'in_progress') return g.status;
  if (st.status === 'queued' || st.status === 'in_progress') {
    if (st.status !== g.status) await db.update(ornamentGenerations).set({ status: st.status, updatedAt: new Date() }).where(eq(ornamentGenerations.id, g.id));
    return st.status;
  }
  if (st.status !== 'completed' || !st.images[0]) {
    const error = st.status === 'nsfw' ? 'Higgsfield flagged the result as unsafe' : st.status === 'canceled' ? 'Cancelled' : st.error || 'Generation failed';
    await db.update(ornamentGenerations).set({ status: 'failed', error, updatedAt: new Date() }).where(eq(ornamentGenerations.id, g.id));
    await refundFailed(db);
    return 'failed';
  }
  try {
    const bytes = await (hf ?? client()).download(st.images[0]);
    const url = await storeProductImage('ornament', g.ornamentId, bytes, MAX_RESULT_BYTES);
    const [done] = await db.update(ornamentGenerations).set({ status: 'ready', resultUrl: url, updatedAt: new Date() })
      .where(and(eq(ornamentGenerations.id, g.id), inArray(ornamentGenerations.status, [...PENDING]))).returning({ id: ornamentGenerations.id });
    return done ? 'ready' : g.status;
  } catch (e) {
    await db.update(ornamentGenerations).set({ status: 'failed', error: e instanceof Error ? e.message.slice(0, 200) : 'Could not save the result', updatedAt: new Date() }).where(eq(ornamentGenerations.id, g.id));
    await refundFailed(db);
    return 'failed';
  }
}

/** Asks Higgsfield about running ornament jobs (all, or one ornament's). Jobs older than 2 hours are given up on. */
export async function refreshPendingShots(db: Db, ornamentId?: string, limit = 20): Promise<number> {
  const conds = [inArray(ornamentGenerations.status, [...PENDING]), isNotNull(ornamentGenerations.requestId)];
  if (ornamentId) conds.push(eq(ornamentGenerations.ornamentId, ornamentId));
  const jobs = await db.select().from(ornamentGenerations).where(and(...conds)).orderBy(ornamentGenerations.createdAt).limit(limit);
  if (!jobs.length) return 0;
  await db.update(ornamentGenerations).set({ status: 'failed', error: 'Timed out', updatedAt: new Date() })
    .where(and(inArray(ornamentGenerations.status, [...PENDING]), lt(ornamentGenerations.createdAt, new Date(Date.now() - 2 * 3600_000))));
  await refundFailed(db);
  const hf = client();
  let changed = 0;
  for (const g of jobs) {
    try { const st = await hf.status(g.requestId!); if ((await applyShotStatus(db, g, st, hf)) !== g.status) changed++; }
    catch (e) { console.error('[ornament-shots] status', g.id, e instanceof Error ? e.message : e); }
  }
  return changed;
}

/** A verified Higgsfield webhook delivery for an ornament job. Unknown request ids are ignored. */
export async function handleShotWebhook(db: Db, requestId: string, st: HfStatus): Promise<boolean> {
  const [g] = await db.select().from(ornamentGenerations).where(eq(ornamentGenerations.requestId, requestId));
  if (!g) return false;
  await applyShotStatus(db, g, st);
  return true;
}

export async function listShotGenerations(db: Db, ctx: AdminCtx, ornamentId: string) {
  assertCan(ctx.role, 'catalog.read');
  return db.select().from(ornamentGenerations).where(and(eq(ornamentGenerations.ornamentId, ornamentId), inArray(ornamentGenerations.status, ['queued', 'in_progress', 'ready', 'failed'])))
    .orderBy(desc(ornamentGenerations.createdAt)).limit(50);
}

export async function approveShot(db: Db, ctx: AdminCtx, genId: string): Promise<void> {
  assertCan(ctx.role, 'catalog.write');
  await db.transaction(async (tx) => {
    const [g] = await tx.select().from(ornamentGenerations).where(eq(ornamentGenerations.id, genId)).for('update');
    if (!g) throw notFound('Generated photo not found');
    if (g.status !== 'ready' || !g.resultUrl) throw badRequest('That photo is not ready to approve');
    const [cur] = await tx.select({ images: ornaments.images, shots: ornaments.shots }).from(ornaments).where(eq(ornaments.id, g.ornamentId)).for('update');
    if (!cur) throw notFound('Ornament not found');
    const old = cur.shots[g.shot];
    const shots: Shots = { ...cur.shots, [g.shot]: g.resultUrl };
    const images = orderShotImages(shots, [...cur.images.filter((u) => u !== old), g.resultUrl]);
    if (!images.includes(g.resultUrl)) throw badRequest('An ornament can have up to 8 photos. Remove one first');
    await tx.update(ornaments).set({ images, shots: pruneShots(shots, images), updatedAt: new Date() }).where(eq(ornaments.id, g.ornamentId));
    await tx.update(ornamentGenerations).set({ status: 'approved', updatedAt: new Date() }).where(eq(ornamentGenerations.id, g.id));
    await audit(tx, ctx, 'ornament.shot_approve', 'ornament', g.ornamentId, { [g.shot]: old ?? null }, { [g.shot]: g.resultUrl, generation: g.id });
  });
}

export async function rejectShot(db: Db, ctx: AdminCtx, genId: string): Promise<void> {
  assertCan(ctx.role, 'catalog.write');
  const [g] = await db.update(ornamentGenerations).set({ status: 'rejected', updatedAt: new Date() })
    .where(and(eq(ornamentGenerations.id, genId), inArray(ornamentGenerations.status, ['ready', 'failed']))).returning();
  if (!g) throw badRequest('That photo cannot be dismissed');
  await audit(db, ctx, 'ornament.shot_reject', 'ornament', g.ornamentId, null, { shot: g.shot, generation: g.id });
}
