// Bulk saree upload: drafts made from dropped photos, Styling Room view slots, AI auto-fill,
// the review queue (price + stock), CSV import and publishing.
import fs from 'node:fs/promises';
import path from 'node:path';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from '@/db/client';
import { sarees, SHOP_PAGES, shopPagesOf, stockMovements, VIEW_KEYS, VIEW_LABELS, WORLDS, type Intake, type ViewKey } from '@/db/schema';
import { FESTIVALS, festivalOf, festivalsOf, withFestivals, type Festival } from '@/lib/festivals';
import { audit, type AdminCtx } from '@/lib/audit';
import { badRequest, notFound } from '@/lib/errors';
import { parseCsv } from '@/lib/intake-grouping';
import { assertCan, can } from '@/lib/rbac';
import { nextId } from './admin-catalog';
import { LOCAL_DIR, MEDIA_NAME, storeProductImage } from './storage';

type Row = typeof sarees.$inferSelect;
type Views = Partial<Record<ViewKey, string>>;

const MAX_IMAGES = 8;
const isView = (v: string): v is ViewKey => (VIEW_KEYS as readonly string[]).includes(v);

/**
 * The full view first (the main photo on cards), then the other views in Styling Room order, then extra photos.
 * Without a chosen full view, the first photo not used by another view stays first, so a weave close-up or an
 * AI-made view never becomes the main photo by accident.
 */
export function orderImages(views: Views, images: string[]): string[] {
  const placed = new Set(Object.values(views));
  const main = views.model ?? images.find((u) => !placed.has(u));
  const fromViews = VIEW_KEYS.map((k) => views[k]).filter((u): u is string => !!u);
  return [...new Set([...(main ? [main] : []), ...fromViews, ...images])].slice(0, MAX_IMAGES);
}

/** Drops view entries whose photo is no longer in the product's images (e.g. removed in the Images list). */
export function pruneViews(views: Views, images: string[]): Views {
  const keep = new Set(images);
  return Object.fromEntries(Object.entries(views).filter(([k, u]) => isView(k) && typeof u === 'string' && keep.has(u))) as Views;
}

/** The photo that will be the full view: the one placed there, else the first photo not used by another view. */
export function fullViewOf(r: { views: Views; images: string[] }): string | undefined {
  if (r.views.model) return r.views.model;
  const placed = new Set(Object.values(r.views));
  return r.images.find((u) => !placed.has(u));
}

// ───────── drafts ─────────

const createInput = z.object({ title: z.string().trim().max(120).default(''), source: z.string().trim().max(200).default(''), ai: z.boolean().default(true), batch: z.string().trim().regex(/^[A-Za-z0-9_-]{1,40}$/) });

/** One draft saree per photo group. It has no price yet, so it cannot go live until reviewed. */
export async function createIntakeDraft(db: Db, ctx: AdminCtx, raw: unknown): Promise<string> {
  assertCan(ctx.role, 'catalog.write');
  const p = createInput.safeParse(raw);
  if (!p.success) throw badRequest('Invalid upload batch');
  const nameFromFile = p.data.title.length >= 2;
  return db.transaction(async (tx) => {
    const id = await nextId(tx as unknown as Db, 'saree');
    const intake: Intake = { batch: p.data.batch, source: p.data.source || p.data.title, nameFromFile, ...(p.data.ai ? { ai: 'pending' as const } : {}) };
    await tx.insert(sarees).values({ id, name: nameFromFile ? p.data.title : `New saree ${id}`, mrpPaise: 0, stock: 0, status: 'draft', intake });
    await audit(tx, ctx, 'saree.intake_create', 'saree', id, null, intake);
    return id;
  });
}

/** Stores a photo and puts it in a view slot (replacing what was there) or among the extra photos. */
export async function addIntakePhoto(db: Db, ctx: AdminCtx, id: string, bytes: Uint8Array, view: ViewKey | null): Promise<string> {
  assertCan(ctx.role, 'catalog.write');
  const [row] = await db.select({ images: sarees.images, views: sarees.views }).from(sarees).where(eq(sarees.id, id));
  if (!row) throw notFound('Saree not found');
  if (!view && row.images.length >= MAX_IMAGES) throw badRequest('A saree can have up to 8 photos. Remove one first');
  const url = await storeProductImage('saree', id, bytes);
  await db.transaction(async (tx) => {
    const [cur] = await tx.select({ images: sarees.images, views: sarees.views }).from(sarees).where(eq(sarees.id, id)).for('update');
    if (!cur) throw notFound('Saree not found');
    let images = cur.images; const views: Views = { ...cur.views };
    if (view) {
      const old = views[view];
      if (old) images = images.filter((u) => u !== old); // the replaced photo leaves the saree
      views[view] = url;
    }
    images = orderImages(views, [...images, url]);
    if (!images.includes(url)) throw badRequest('A saree can have up to 8 photos. Remove one first');
    await tx.update(sarees).set({ images, views: pruneViews(views, images), updatedAt: new Date() }).where(eq(sarees.id, id));
    await audit(tx, ctx, 'saree.image_add', 'saree', id, null, { url, view });
  });
  return url;
}

/** Moves one of the saree's photos into a view slot, or out of the slots (view null), or off the saree (remove). */
export async function setPhotoView(db: Db, ctx: AdminCtx, id: string, url: string, view: ViewKey | null | 'remove') {
  assertCan(ctx.role, 'catalog.write');
  await db.transaction(async (tx) => {
    const [cur] = await tx.select({ images: sarees.images, views: sarees.views }).from(sarees).where(eq(sarees.id, id)).for('update');
    if (!cur) throw notFound('Saree not found');
    if (!cur.images.includes(url)) throw badRequest('That photo is not on this saree');
    const views: Views = Object.fromEntries(Object.entries(cur.views).filter(([, u]) => u !== url));
    let images = cur.images;
    if (view === 'remove') images = images.filter((u) => u !== url);
    else if (view) views[view] = url; // a photo already in that slot stays on the saree as an extra
    images = orderImages(views, images);
    await tx.update(sarees).set({ images, views: pruneViews(views, images), updatedAt: new Date() }).where(eq(sarees.id, id));
    await audit(tx, ctx, 'saree.view_set', 'saree', id, cur.views, { url, view });
  });
}

/** Drafts waiting for review, newest first. */
export async function listIntakeDrafts(db: Db, ctx: AdminCtx) {
  assertCan(ctx.role, 'catalog.read');
  return db.select().from(sarees).where(eq(sarees.status, 'draft')).orderBy(desc(sarees.createdAt), desc(sarees.id)).limit(300);
}

// ───────── AI auto-fill ─────────

const aiOut = z.object({
  name: z.string().trim().min(2).max(120).optional().catch(undefined),
  colour: z.string().trim().max(60).optional().catch(undefined),
  fabric: z.string().trim().max(80).optional().catch(undefined),
  description: z.string().trim().max(2000).optional().catch(undefined),
  highlights: z.array(z.string().trim().min(1).max(160)).max(8).optional().catch(undefined),
  blouseType: z.enum(['unstitched', 'stitched', 'none']).optional().catch(undefined),
  worlds: z.array(z.string()).max(5).optional().catch(undefined),
  tags: z.array(z.string().trim().min(1).max(40)).max(15).optional().catch(undefined),
  views: z.record(z.string(), z.string()).optional().catch(undefined),
});
export type AiSuggestion = z.infer<typeof aiOut>;

export type VisionImage = { url: string };
/** Sends a prompt with photos to a vision model and returns its raw text answer. Swapped out in tests. */
export type VisionClient = (prompt: string, images: VisionImage[]) => Promise<string>;

let visionOverride: VisionClient | undefined;
export const setVisionClient = (c: VisionClient | undefined) => { visionOverride = c; };

export const INTAKE_MODEL = () => process.env.INTAKE_MODEL || 'anthropic/claude-sonnet-5.5';

/** Vercel AI Gateway (OpenAI-compatible), the same route Sakhi uses. The key never leaves the server. */
export function gatewayVision(token: string): VisionClient {
  return async (prompt, images) => {
    const models = [...new Set([INTAKE_MODEL(), process.env.STYLIST_MODEL || 'anthropic/claude-haiku-5.5'])];
    let last = '';
    for (const model of models) {
      const r = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, max_tokens: 1200, temperature: 0.3, messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, ...images.map((i) => ({ type: 'image_url', image_url: { url: i.url } }))] }] }),
        signal: AbortSignal.timeout(45_000),
      });
      if (r.ok) {
        const j = (await r.json()) as { choices?: { message?: { content?: string } }[] };
        return j.choices?.[0]?.message?.content ?? '';
      }
      last = `AI service answered ${r.status}`;
      console.error('[intake] gateway', model, r.status, (await r.text()).slice(0, 300));
      if (r.status !== 400 && r.status !== 404) break; // only a model problem is worth trying the next model
    }
    throw new Error(last || 'AI service unavailable');
  };
}

/** Photos as the model can read them: https links as-is, uploads on this server's disk as data URLs. */
async function readableImage(url: string): Promise<VisionImage | null> {
  if (/^https:\/\//.test(url)) return { url };
  const m = url.match(/^\/media\/(.+)$/);
  if (m && MEDIA_NAME.test(m[1]!)) {
    try {
      const bytes = await fs.readFile(path.join(LOCAL_DIR, m[1]!));
      const mime = m[1]!.endsWith('.png') ? 'image/png' : m[1]!.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
      return { url: `data:${mime};base64,${bytes.toString('base64')}` };
    } catch { return null; }
  }
  return null;
}

function promptFor(row: Row, photoNotes: string[]): string {
  return `You are cataloguing a saree for Sopanam Drapes, a premium Indian store selling ready-to-wear sarees and fashion jewellery.
Look at the photos and write the product listing. Be accurate: describe only what you can see. If you cannot tell the fabric for sure, give the most likely common trade name (e.g. "Art Silk", "Georgette", "Banarasi Silk", "Kanjivaram Silk", "Cotton", "Organza", "Chiffon", "Tussar Silk", "Kasavu Cotton").
${row.intake.source ? `The photo file was named "${row.intake.source}", which may hint at the colour or type.` : ''}

Photos, in order:
${photoNotes.join('\n')}

Answer with JSON only, no other text, in this shape:
{
  "name": "2-5 words, shop-style, e.g. \\"Banarasi Silk Saree\\" or \\"Kanjivaram Temple Border Saree\\"",
  "colour": "the main colour as a shopper would say it, e.g. \\"Royal Maroon\\", \\"Emerald Green\\", \\"Ivory & Gold\\"",
  "fabric": "fabric trade name",
  "description": "2-3 warm, elegant sentences (40-70 words) about the look, weave, border and pallu, and when to wear it. No prices, no claims of handloom or hand-made, no made-up history.",
  "highlights": ["3-5 short bullet facts a shopper cares about, e.g. \\"Gold zari border\\", \\"Lightweight drape\\""],
  "blouseType": "unstitched" | "stitched" | "none" (use "unstitched" unless a stitched blouse is clearly shown),
  "worlds": subset of ${JSON.stringify(SHOP_PAGES)} where it fits (bridal = heavy wedding silks; festive = festivals, celebrations and temple visits; occasions = parties, guest wear and functions; everyday = office and daily wear),
  "tags": ["3-8 search words, e.g. occasions like Onam, Deepavali, Wedding, or motifs like Peacock, Temple border"],
  "views": { "<photo number>": "model" | "close" | "back" | "pallu" | "detail" | "other" } for the photos marked "view unknown" only. model = full-length front, close = waist-up portrait, back = from behind, pallu = the pallu held or spread, detail = fabric/weave/border close-up with no face.
}`;
}

/**
 * Drafts the listing from the saree's photos. Only empty fields are filled (and the name, while it is still the
 * filename), so anything the admin already typed is kept. Unknown photos are sorted into empty view slots.
 */
export async function autofillSaree(db: Db, ctx: AdminCtx, id: string, client?: VisionClient): Promise<{ filled: string[] }> {
  assertCan(ctx.role, 'catalog.write');
  const vision = visionOverride ?? client;
  const [row] = await db.select().from(sarees).where(eq(sarees.id, id));
  if (!row) throw notFound('Saree not found');
  const setAi = (patch: Partial<Intake>) => db.update(sarees).set({ intake: sql`${sarees.intake} || ${JSON.stringify(patch)}::jsonb` }).where(eq(sarees.id, id));
  if (!vision) { await setAi({ ai: 'failed', aiError: 'AI is not set up on this server (AI_GATEWAY_API_KEY)' }); throw badRequest('AI auto-fill is not set up on this server. Fill the details by hand, or add AI_GATEWAY_API_KEY'); }
  if (row.images.length === 0) throw badRequest('Add a photo first');

  const urlToView = new Map(Object.entries(row.views).map(([k, u]) => [u, k as ViewKey]));
  const picked = row.images.slice(0, 6);
  const imgs: VisionImage[] = []; const notes: string[] = []; const used: string[] = [];
  for (const url of picked) {
    const im = await readableImage(url);
    if (!im) continue;
    imgs.push(im); used.push(url);
    const v = urlToView.get(url);
    notes.push(`${imgs.length}. ${v ? VIEW_LABELS[v] : 'view unknown'}`);
  }
  if (!imgs.length) throw badRequest('The photos could not be read. Upload them again');

  let out: AiSuggestion;
  try {
    const text = await vision(promptFor(row, notes), imgs);
    const m = text.match(/\{[\s\S]*\}/);
    out = aiOut.parse(JSON.parse(m ? m[0] : text));
  } catch (e) {
    const msg = e instanceof Error ? e.message.slice(0, 200) : 'AI auto-fill failed';
    await setAi({ ai: 'failed', aiError: msg, aiAt: new Date().toISOString() });
    throw badRequest(`AI auto-fill failed: ${msg}. Try again, or fill the details by hand`);
  }

  return db.transaction(async (tx) => {
    const [cur] = await tx.select().from(sarees).where(eq(sarees.id, id)).for('update');
    if (!cur) throw notFound('Saree not found');
    const patch: Partial<typeof sarees.$inferInsert> = {};
    const filled: string[] = [];
    const take = <K extends keyof typeof patch>(k: K, v: (typeof patch)[K] | undefined, empty: boolean) => { if (v !== undefined && empty) { patch[k] = v; filled.push(k); } };
    take('name', out.name, cur.intake.nameFromFile !== false || cur.name.startsWith('New saree '));
    take('colour', out.colour, !cur.colour);
    take('fabric', out.fabric, !cur.fabric);
    take('description', out.description, !cur.description);
    take('highlights', out.highlights, cur.highlights.length === 0);
    take('blouseType', out.blouseType, cur.status === 'draft' && cur.intake.ai !== 'done');
    take('worlds', out.worlds && shopPagesOf(out.worlds), cur.worlds.length === 0);
    take('tags', out.tags, cur.tags.length === 0);

    // Sort unknown photos into empty slots; never move a photo the admin (or a filename) already placed.
    const views: Views = { ...cur.views };
    for (const [num, v] of Object.entries(out.views ?? {})) {
      const url = used[Number(num) - 1];
      if (!url || !isView(v) || views[v] || Object.values(views).includes(url)) continue;
      views[v] = url;
    }
    if (!views.model) { const first = fullViewOf({ views, images: cur.images }); if (first) views.model = first; }
    const images = orderImages(views, cur.images);
    if (JSON.stringify(views) !== JSON.stringify(cur.views)) { patch.views = pruneViews(views, images); patch.images = images; filled.push('views'); }

    patch.intake = { ...cur.intake, ai: 'done', aiError: undefined, aiAt: new Date().toISOString(), nameFromFile: patch.name ? false : cur.intake.nameFromFile };
    patch.updatedAt = new Date();
    await tx.update(sarees).set(patch).where(eq(sarees.id, id));
    await audit(tx, ctx, 'saree.autofill', 'saree', id, null, { filled, model: INTAKE_MODEL() });
    return { filled };
  });
}

// ───────── review queue: price, stock, publish ─────────

const rowEdit = z.object({
  id: z.string().regex(/^SA\d{5}$/),
  name: z.string().trim().min(2).max(120).optional(),
  mrpRupees: z.number().int().min(1).max(10_000_000).optional(),
  discountPercent: z.number().int().min(0).max(90).optional(),
  stock: z.number().int().min(0).max(100_000).optional(),
  colour: z.string().trim().max(60).optional(),
  fabric: z.string().trim().max(80).optional(),
  description: z.string().trim().max(2000).optional(),
  blouseType: z.enum(['unstitched', 'stitched', 'none']).optional(),
  worlds: z.array(z.enum(WORLDS)).max(5).optional(),
  /** Replaces the saree's festival tags (Onam, Vishu, ...); its other tags stay. */
  festivals: z.array(z.enum(FESTIVALS)).max(FESTIVALS.length).optional(),
});
export type RowEdit = z.infer<typeof rowEdit>;

/** Saves the queue's quick edits. Stock goes through the ledger like every other stock change. */
export async function saveIntakeRows(db: Db, ctx: AdminCtx, edits: unknown[], reason = 'Opening stock (bulk upload)'): Promise<number> {
  assertCan(ctx.role, 'catalog.write');
  let changed = 0;
  for (const raw of edits) {
    const p = rowEdit.safeParse(raw);
    if (!p.success) throw badRequest(`${(raw as { id?: string })?.id ?? 'Row'}: ${p.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`);
    const e = p.data;
    const did = await db.transaction(async (tx) => {
      const [cur] = await tx.select().from(sarees).where(eq(sarees.id, e.id)).for('update');
      if (!cur) throw notFound(`${e.id} not found`);
      const patch: Partial<typeof sarees.$inferInsert> = {};
      if (e.name !== undefined && e.name !== cur.name) { patch.name = e.name; patch.intake = { ...cur.intake, nameFromFile: false }; }
      if (e.mrpRupees !== undefined && e.mrpRupees * 100 !== cur.mrpPaise) patch.mrpPaise = e.mrpRupees * 100;
      if (e.discountPercent !== undefined && e.discountPercent !== cur.discountPercent) patch.discountPercent = e.discountPercent;
      if (e.colour !== undefined && e.colour !== cur.colour) patch.colour = e.colour;
      if (e.fabric !== undefined && e.fabric !== cur.fabric) patch.fabric = e.fabric;
      if (e.description !== undefined && e.description !== cur.description) patch.description = e.description;
      if (e.blouseType !== undefined && e.blouseType !== cur.blouseType) patch.blouseType = e.blouseType;
      // A festival puts the saree on the Festive page, where the festival cards filter to it.
      const festive = e.festivals?.length ? ['festive' as const] : [];
      if (e.worlds !== undefined || festive.length) {
        const w = shopPagesOf([...(e.worlds ?? cur.worlds), ...festive]);
        if ([...w].sort().join() !== [...cur.worlds].sort().join()) patch.worlds = w;
      }
      if (e.festivals !== undefined) { const t = withFestivals(cur.tags, e.festivals); if (t.join() !== cur.tags.join()) patch.tags = t; }
      const stockDelta = e.stock !== undefined ? e.stock - cur.stock : 0;
      if (stockDelta !== 0) {
        patch.stock = e.stock;
        if (!can(ctx.role, 'stock.adjust')) throw badRequest('You cannot change stock');
        await tx.insert(stockMovements).values({ productKind: 'saree', productId: e.id, delta: stockDelta, reason: cur.stock === 0 && cur.status === 'draft' ? 'initial' : 'adjust', actor: `admin:${ctx.email}`, note: reason.slice(0, 200) });
      }
      if (!Object.keys(patch).length) return false;
      await tx.update(sarees).set({ ...patch, updatedAt: new Date() }).where(eq(sarees.id, e.id));
      await audit(tx, ctx, 'saree.intake_edit', 'saree', e.id, Object.fromEntries(Object.keys(patch).filter((k) => k !== 'intake').map((k) => [k, cur[k as keyof Row]])), patch);
      return true;
    });
    if (did) changed++;
  }
  return changed;
}

export type BulkDetails = { colour?: string; fabric?: string; blouseType?: RowEdit['blouseType']; addWorld?: (typeof WORLDS)[number]; worlds?: (typeof WORLDS)[number][]; festivals?: Festival[]; mrpRupees?: number; discountPercent?: number; stock?: number };

/** "Set for ticked": the same colour, fabric, blouse, pages (`worlds` replaces, `addWorld` adds one), festivals (replace), price, discount or stock on many drafts at once. Blank fields are left alone. */
export async function bulkSetDetails(db: Db, ctx: AdminCtx, ids: string[], set: BulkDetails): Promise<number> {
  assertCan(ctx.role, 'catalog.write');
  const unique = [...new Set(ids)].filter((i) => /^SA\d{5}$/.test(i)).slice(0, 300);
  if (!unique.length) throw badRequest('Tick the sarees to change');
  const has = (v: unknown) => v !== undefined && v !== '';
  if (set.worlds && !set.worlds.length) delete set.worlds;
  if (set.festivals && !set.festivals.length) delete set.festivals;
  if (!Object.values(set).some(has)) throw badRequest('Fill at least one box to set on the ticked sarees');
  const rows = set.addWorld ? await db.select({ id: sarees.id, worlds: sarees.worlds }).from(sarees).where(inArray(sarees.id, unique)) : [];
  const edits = unique.map((id) => ({
    id,
    ...(has(set.colour) ? { colour: set.colour } : {}),
    ...(has(set.fabric) ? { fabric: set.fabric } : {}),
    ...(set.blouseType ? { blouseType: set.blouseType } : {}),
    ...(set.worlds ? { worlds: set.worlds } : {}),
    ...(set.festivals ? { festivals: set.festivals } : {}),
    ...(!set.worlds && set.addWorld ? { worlds: [...new Set([...(rows.find((r) => r.id === id)?.worlds ?? []), set.addWorld])] } : {}),
    ...(set.mrpRupees !== undefined ? { mrpRupees: set.mrpRupees } : {}),
    ...(set.discountPercent !== undefined ? { discountPercent: set.discountPercent } : {}),
    ...(set.stock !== undefined ? { stock: set.stock } : {}),
  }));
  return saveIntakeRows(db, ctx, edits);
}

/** What still stops a draft from going live, in the admin's words. Empty means it can be published. */
export function publishProblems(r: Pick<Row, 'name' | 'mrpPaise' | 'stock' | 'images' | 'views' | 'intake'>): string[] {
  const out: string[] = [];
  if (r.mrpPaise <= 0) out.push('add a price');
  if (r.stock <= 0) out.push('add stock');
  if (!r.images.length) out.push('add a photo');
  if (r.name.startsWith('New saree ')) out.push('give it a name');
  return out;
}

/** Publishes every selected draft that is ready and reports the rest with what each still needs. */
export async function publishDrafts(db: Db, ctx: AdminCtx, ids: string[]): Promise<{ published: string[]; blocked: { id: string; problems: string[] }[] }> {
  assertCan(ctx.role, 'catalog.write');
  const unique = [...new Set(ids)].filter((i) => /^SA\d{5}$/.test(i)).slice(0, 300);
  if (!unique.length) throw badRequest('Select the sarees to publish');
  const published: string[] = []; const blocked: { id: string; problems: string[] }[] = [];
  await db.transaction(async (tx) => {
    const rows = await tx.select().from(sarees).where(inArray(sarees.id, unique)).for('update');
    for (const r of rows) {
      if (r.status === 'active') continue;
      const problems = publishProblems(r);
      if (problems.length) { blocked.push({ id: r.id, problems }); continue; }
      const model = fullViewOf(r);
      const views = model ? { ...r.views, model } : r.views;
      await tx.update(sarees).set({ status: 'active', views, images: orderImages(views, r.images), updatedAt: new Date() }).where(eq(sarees.id, r.id));
      await audit(tx, ctx, 'saree.status', 'saree', r.id, { status: r.status }, { status: 'active', via: 'bulk' });
      published.push(r.id);
    }
  });
  return { published, blocked };
}

/** Moves selected drafts out of the queue without deleting anything (they can be restored from the catalogue). */
export async function archiveDrafts(db: Db, ctx: AdminCtx, ids: string[]): Promise<number> {
  assertCan(ctx.role, 'catalog.write');
  const unique = [...new Set(ids)].filter((i) => /^SA\d{5}$/.test(i)).slice(0, 300);
  if (!unique.length) throw badRequest('Select the sarees to remove');
  return db.transaction(async (tx) => {
    const rows = await tx.update(sarees).set({ status: 'archived', updatedAt: new Date() }).where(and(inArray(sarees.id, unique), eq(sarees.status, 'draft'))).returning({ id: sarees.id });
    for (const r of rows) await audit(tx, ctx, 'saree.status', 'saree', r.id, { status: 'draft' }, { status: 'archived', via: 'bulk' });
    return rows.length;
  });
}

// ───────── CSV: price and stock for many sarees at once ─────────

type Col = 'code' | 'file' | 'name' | 'mrp' | 'discount' | 'stock' | 'colour' | 'fabric' | 'occasion' | 'festival' | 'blouse' | 'description';
const HEADERS: Record<string, Col> = {
  code: 'code', id: 'code', sku: 'code', 'product code': 'code',
  file: 'file', photo: 'file', filename: 'file', folder: 'file', source: 'file',
  name: 'name', title: 'name',
  mrp: 'mrp', price: 'mrp', 'mrp (₹)': 'mrp', 'mrp (rs)': 'mrp', rupees: 'mrp',
  discount: 'discount', 'discount %': 'discount', off: 'discount',
  stock: 'stock', qty: 'stock', quantity: 'stock', 'opening stock': 'stock',
  colour: 'colour', color: 'colour',
  fabric: 'fabric', type: 'fabric', 'saree type': 'fabric', material: 'fabric',
  occasion: 'occasion', occasions: 'occasion', 'shown in': 'occasion', 'shown on': 'occasion', pages: 'occasion', worlds: 'occasion',
  festival: 'festival', festivals: 'festival',
  blouse: 'blouse', 'blouse type': 'blouse',
  description: 'description', details: 'description',
};
const DETAIL_COLS: Col[] = ['mrp', 'stock', 'discount', 'colour', 'fabric', 'occasion', 'festival', 'blouse', 'description'];

const listOf = (v: string) => v.split(/[,;/|]+/).map((x) => x.trim()).filter(Boolean);
/** "Bridal, festive" → ['bridal', 'festive'] (old "celebrations" → festive); words that are not one of the shop's pages are reported. */
function worldsOf(v: string): { worlds: (typeof WORLDS)[number][]; bad: string[] } {
  const parts = listOf(v).map((x) => x.toLowerCase());
  const ok = (x: string) => (WORLDS as readonly string[]).includes(x);
  return { worlds: shopPagesOf(parts.filter(ok)), bad: parts.filter((x) => !ok(x)) };
}
/** "Onam, diwali" → ['Onam', 'Deepavali']; words that are not a festival are reported. */
function festivalsIn(v: string): { festivals: Festival[]; bad: string[] } {
  const parts = listOf(v);
  return { festivals: festivalsOf(parts), bad: parts.filter((x) => !festivalOf(x)) };
}
function blouseOf(v: string): RowEdit['blouseType'] | null {
  const s = v.trim().toLowerCase();
  if (!s) return undefined;
  if (/^(none|no|no blouse|without)$/.test(s)) return 'none';
  if (/stitched/.test(s) && !/un/.test(s)) return 'stitched';
  if (/unstitched|piece|yes|with/.test(s)) return 'unstitched';
  return null;
}

const norm = (s: string) => s.toLowerCase().replace(/\.[a-z]{3,4}$/, '').replace(/[^a-z0-9]+/g, ' ').trim();
const money = (v: string) => { const n = Number(v.replace(/[₹,\s]|rs\.?/gi, '')); return v.trim() === '' ? undefined : Number.isFinite(n) ? Math.round(n) : NaN; };

/**
 * Applies a sheet of prices and stock. Each row is matched by product code, else by the photo/folder name it was
 * uploaded from, else by exact name. Returns what was updated and which rows could not be matched.
 */
export async function importPriceStockCsv(db: Db, ctx: AdminCtx, text: string): Promise<{ updated: number; unmatched: string[]; errors: string[] }> {
  assertCan(ctx.role, 'catalog.write');
  if (text.length > 512 * 1024) throw badRequest('That sheet is too big (max 512 KB)');
  const rows = parseCsv(text);
  if (rows.length < 2) throw badRequest('The sheet needs a header row and at least one saree');
  const cols = rows[0]!.map((h) => HEADERS[h.toLowerCase().trim()]);
  if (!DETAIL_COLS.some((c) => cols.includes(c))) throw badRequest('Add a column named MRP, Stock, Discount, Colour, Fabric, Occasion, Festival, Blouse or Description');
  if (!cols.includes('code') && !cols.includes('file') && !cols.includes('name')) throw badRequest('Add a column named Code, File or Name so each row can be matched to a saree');

  const all = await db.select({ id: sarees.id, name: sarees.name, intake: sarees.intake, status: sarees.status }).from(sarees);
  const byCode = new Map(all.map((s) => [s.id.toUpperCase(), s.id]));
  const bySource = new Map<string, string>(); const byName = new Map<string, string>();
  for (const s of all) {
    if (s.intake.source) bySource.set(norm(s.intake.source), s.id);
    if (s.status !== 'archived') byName.set(norm(s.name), s.id);
  }

  const edits: RowEdit[] = []; const unmatched: string[] = []; const errors: string[] = [];
  rows.slice(1).forEach((r, i) => {
    const get = (c: string) => { const idx = cols.indexOf(c as never); return idx >= 0 ? (r[idx] ?? '') : ''; };
    const label = get('code') || get('file') || get('name') || `row ${i + 2}`;
    const id = (get('code') && byCode.get(get('code').toUpperCase())) || (get('file') && bySource.get(norm(get('file')))) || (get('name') && byName.get(norm(get('name'))));
    if (!id) { unmatched.push(label); return; }
    const mrp = money(get('mrp')); const disc = money(get('discount').replace('%', '')); const stock = money(get('stock'));
    if ([mrp, disc, stock].some((n) => Number.isNaN(n))) { errors.push(`${label}: not a number`); return; }
    const edit: RowEdit = { id, mrpRupees: mrp, discountPercent: disc, stock };
    const text = (c: Col, max: number) => { const v = get(c).trim(); return v ? v.slice(0, max) : undefined; };
    edit.colour = text('colour', 60); edit.fabric = text('fabric', 80); edit.description = text('description', 2000);
    // A name in a sheet matched by code or file renames the draft (filenames are often only a rough name).
    if ((get('code') || get('file')) && get('name').trim().length >= 2) edit.name = get('name').trim().slice(0, 120);
    if (get('occasion').trim()) {
      const w = worldsOf(get('occasion'));
      if (w.bad.length) errors.push(`${label}: occasion "${w.bad.join(', ')}" is not one of ${SHOP_PAGES.join(', ')}`);
      if (w.worlds.length) edit.worlds = w.worlds;
    }
    if (get('festival').trim()) {
      const fe = festivalsIn(get('festival'));
      if (fe.bad.length) errors.push(`${label}: festival "${fe.bad.join(', ')}" is not one of ${FESTIVALS.join(', ')}`);
      if (fe.festivals.length) edit.festivals = fe.festivals;
    }
    const bl = blouseOf(get('blouse'));
    if (bl === null) errors.push(`${label}: blouse should be unstitched, stitched or none`); else if (bl) edit.blouseType = bl;
    edits.push(edit);
  });
  let updated = 0;
  for (const e of edits) {
    try { updated += await saveIntakeRows(db, ctx, [e], 'Stock from sheet import'); }
    catch (err) { errors.push(`${e.id}: ${err instanceof Error ? err.message : 'could not save'}`); }
  }
  return { updated, unmatched, errors };
}

// ───────── the drafts as a sheet, to fill in Excel / Google Sheets and import back ─────────

const csvCell = (v: string | number) => { const s = String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

/** Every draft in the queue as a CSV with the columns the import reads back. */
export async function draftsSheetCsv(db: Db, ctx: AdminCtx): Promise<string> {
  const rows = await listIntakeDrafts(db, ctx);
  const head = ['Code', 'File', 'Name', 'Colour', 'Fabric', 'Occasion', 'Festival', 'Blouse', 'MRP', 'Discount', 'Stock', 'Description'];
  const lines = rows.map((r) => [r.id, r.intake.source ?? '', r.name.startsWith('New saree ') ? '' : r.name, r.colour, r.fabric, shopPagesOf(r.worlds).join(', '), festivalsOf(r.tags).join(', '), r.blouseType,
    r.mrpPaise > 0 ? r.mrpPaise / 100 : '', r.discountPercent || '', r.stock || '', r.description].map(csvCell).join(','));
  return [head.join(','), ...lines].join('\r\n') + '\r\n';
}
