'use server';
// Server actions for bulk saree upload. The browser calls the first three directly (they return a result instead
// of redirecting) so it can upload many sarees with a live status per saree; the rest are plain form actions.
import { headers } from 'next/headers';
import { redirect, unstable_rethrow } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { db } from '@/db/client';
import { LOOK_KEYS, VIEW_KEYS, WORLDS, type LookKey, type ViewKey } from '@/db/schema';
import { festivalsOf } from '@/lib/festivals';
import { requireAdmin } from '@/admin/session';
import { ApiError } from '@/lib/errors';
import {
  addIntakePhoto, archiveDrafts, autofillSaree, bulkSetDetails, createIntakeDraft, gatewayVision, importPriceStockCsv, publishDrafts,
  saveIntakeRows, setPhotoView, type RowEdit,
} from '@/services/bulk-intake';
import { hfConfig } from '@/services/higgsfield';
import { approveGeneration, isUuid, quoteGeneration, quoteLook, refreshPending, rejectGeneration, startGeneration, startLook, type LookQuote, type Quote } from '@/services/view-generation';
import { saveStylingLook, type StylingLook } from '@/services/styling-looks';
import { storeProductImage } from '@/services/storage';
import { env } from '@/lib/env';
import { shopView } from '@/services/ai-wallet';

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const QUEUE = '/admin/catalog/intake';

const fail = (e: unknown): { ok: false; error: string } => {
  unstable_rethrow(e); // a signed-out admin is sent to the login page, not shown an error
  if (e instanceof ApiError) return { ok: false, error: e.message };
  console.error('[intake action]', e instanceof Error ? e.stack : e);
  return { ok: false, error: 'Something went wrong. Please try again' };
};
const viewOf = (v: unknown): ViewKey | null => (typeof v === 'string' && (VIEW_KEYS as readonly string[]).includes(v) ? (v as ViewKey) : null);
const productId = (v: unknown) => { const s = String(v ?? ''); if (!/^SA\d{5}$/.test(s)) throw new ApiError('bad_request', 'Invalid saree'); return s; };

async function aiToken(): Promise<string | undefined> {
  return process.env.AI_GATEWAY_API_KEY || (await headers()).get('x-vercel-oidc-token') || process.env.VERCEL_OIDC_TOKEN || undefined;
}

export async function intakeCreateDraft(input: { title: string; source: string; batch: string; ai?: boolean }): Promise<Result<{ id: string }>> {
  try { const ctx = await requireAdmin('catalog.write'); return { ok: true, id: await createIntakeDraft(db(), ctx, input) }; } catch (e) { return fail(e); }
}

export async function intakeUploadPhoto(f: FormData): Promise<Result<{ url: string }>> {
  try {
    const ctx = await requireAdmin('catalog.write');
    const file = f.get('photo');
    if (!(file instanceof File) || file.size === 0) throw new ApiError('bad_request', 'Choose a photo');
    const url = await addIntakePhoto(db(), ctx, productId(f.get('id')), new Uint8Array(await file.arrayBuffer()), viewOf(f.get('view')));
    return { ok: true, url };
  } catch (e) { return fail(e); }
}

export async function intakeAutofill(id: string): Promise<Result<{ filled: string[] }>> {
  try {
    const ctx = await requireAdmin('catalog.write');
    const token = await aiToken();
    const r = await autofillSaree(db(), ctx, productId(id), token ? gatewayVision(token) : undefined);
    return { ok: true, ...r };
  } catch (e) { return fail(e); }
}

/** Product page → Style suggestions: saves one of the three Styling Room looks (photo and accessories). */
export async function stylingLookAction(f: FormData): Promise<Result<{ look: StylingLook | null }>> {
  try {
    const ctx = await requireAdmin('catalog.write');
    const id = productId(f.get('id'));
    const file = f.get('photo');
    const kept = String(f.get('photoUrl') ?? '');
    const photo = file instanceof File && file.size > 0 ? await storeProductImage('saree', id, new Uint8Array(await file.arrayBuffer())) : kept || undefined;
    const look = await saveStylingLook(db(), ctx, id, String(f.get('look') ?? ''), { photo, ornaments: f.getAll('ornament').map(String) });
    revalidatePath(`/admin/catalog/saree/${id}`);
    return { ok: true, look };
  } catch (e) { return fail(e); }
}

// ───────── form actions (redirect back with a message) ─────────

async function back(target: string, fn: () => Promise<string>): Promise<never> {
  let ok = true; let msg: string;
  try { msg = await fn(); } catch (e) { ok = false; msg = fail(e).error; }
  revalidatePath(QUEUE);
  const t = /^\/admin\/catalog(\/[A-Za-z0-9_/-]*)?$/.test(target) ? target : QUEUE;
  redirect(`${t}?${ok ? 'ok' : 'err'}=${encodeURIComponent(msg)}`);
}

const intOrUndef = (v: FormDataEntryValue | null) => { const s = String(v ?? '').replace(/[₹,\s]/g, ''); return s === '' ? undefined : Number(s); };

const textOrUndef = (v: FormDataEntryValue | null) => (v === null ? undefined : String(v).trim());
const blouseOf = (v: FormDataEntryValue | null) => { const s = String(v ?? ''); return s === 'unstitched' || s === 'stitched' || s === 'none' ? s : undefined; };
const festivalsIn = (vs: FormDataEntryValue[]) => festivalsOf(vs.map(String));
const worldsOf = (vs: FormDataEntryValue[]) => [...new Set(vs.map(String).filter((s): s is (typeof WORLDS)[number] => (WORLDS as readonly string[]).includes(s)))];

/** The drafts form: Save, Set for ticked, Publish ticked, or Archive ticked (the button pressed is `op`). */
export async function intakeQueueAction(f: FormData) {
  const ctx = await requireAdmin('catalog.write');
  const op = String(f.get('op') ?? 'save');
  const ids = f.getAll('row').map(String).filter((s) => /^SA\d{5}$/.test(s));
  const selected = f.getAll('sel').map(String);
  return back(QUEUE, async () => {
    const edits: RowEdit[] = ids.map((id) => ({
      id,
      name: String(f.get(`name.${id}`) ?? '').trim() || undefined,
      mrpRupees: intOrUndef(f.get(`mrp.${id}`)),
      discountPercent: intOrUndef(f.get(`disc.${id}`)),
      stock: intOrUndef(f.get(`stock.${id}`)),
      colour: textOrUndef(f.get(`colour.${id}`)),
      fabric: textOrUndef(f.get(`fabric.${id}`)),
      worlds: f.get(`pages.${id}`) ? worldsOf(f.getAll(`worlds.${id}`)) : undefined,
      festivals: f.get(`fests.${id}`) ? festivalsIn(f.getAll(`festivals.${id}`)) : undefined,
    }));
    if (op === 'remove') return `${await archiveDrafts(db(), ctx, selected)} moved to Archived`;
    const changed = await saveIntakeRows(db(), ctx, edits);
    if (op === 'bulk') {
      const n = await bulkSetDetails(db(), ctx, selected, {
        colour: textOrUndef(f.get('set.colour')), fabric: textOrUndef(f.get('set.fabric')), blouseType: blouseOf(f.get('set.blouse')),
        worlds: worldsOf(f.getAll('set.worlds')), festivals: festivalsIn(f.getAll('set.festivals')), mrpRupees: intOrUndef(f.get('set.mrp')), discountPercent: intOrUndef(f.get('set.disc')), stock: intOrUndef(f.get('set.stock')),
      });
      return `Updated ${n} ticked saree${n === 1 ? '' : 's'}`;
    }
    if (op !== 'publish') return changed ? `Saved ${changed} saree${changed === 1 ? '' : 's'}` : 'Nothing to save';
    const r = await publishDrafts(db(), ctx, selected);
    const parts = [`Published ${r.published.length}`];
    if (r.blocked.length) parts.push(`Not yet: ${r.blocked.slice(0, 6).map((b) => `${b.id} (${b.problems.join(', ')})`).join('; ')}${r.blocked.length > 6 ? '…' : ''}`);
    return parts.join('. ');
  });
}

export async function intakeCsvAction(f: FormData) {
  const ctx = await requireAdmin('catalog.write');
  const file = f.get('sheet');
  return back(QUEUE, async () => {
    if (!(file instanceof File) || file.size === 0) throw new ApiError('bad_request', 'Choose a CSV file');
    const r = await importPriceStockCsv(db(), ctx, await file.text());
    const parts = [`Updated ${r.updated} saree${r.updated === 1 ? '' : 's'}`];
    if (r.unmatched.length) parts.push(`no match for ${r.unmatched.slice(0, 5).join(', ')}${r.unmatched.length > 5 ? '…' : ''}`);
    if (r.errors.length) parts.push(r.errors.slice(0, 3).join('; '));
    return parts.join('. ');
  });
}

/** Product page: upload into one Styling Room slot. */
export async function slotUploadAction(f: FormData) {
  const ctx = await requireAdmin('catalog.write');
  const id = String(f.get('id') ?? '');
  const file = f.get('photo');
  return back(`/admin/catalog/saree/${id}`, async () => {
    if (!(file instanceof File) || file.size === 0) throw new ApiError('bad_request', 'Choose a photo');
    const view = viewOf(f.get('view'));
    await addIntakePhoto(db(), ctx, productId(id), new Uint8Array(await file.arrayBuffer()), view);
    return view ? 'Photo added to the view' : 'Photo added';
  });
}

/** Product page / queue: move a photo to another slot, make it an extra, or remove it. */
export async function slotSetAction(f: FormData) {
  const ctx = await requireAdmin('catalog.write');
  const id = String(f.get('id') ?? '');
  const raw = String(f.get('view') ?? '');
  const target = String(f.get('back') ?? '') || `/admin/catalog/saree/${id}`;
  return back(target, async () => {
    await setPhotoView(db(), ctx, productId(id), String(f.get('url') ?? ''), raw === 'remove' ? 'remove' : viewOf(raw));
    return raw === 'remove' ? 'Photo removed' : 'Photo moved';
  });
}

/** Product page: re-run AI on one saree (fills only empty fields). */
export async function autofillAction(f: FormData) {
  await requireAdmin('catalog.write');
  const id = String(f.get('id') ?? '');
  const target = String(f.get('back') ?? '') || `/admin/catalog/saree/${id}`;
  return back(target, async () => {
    const r = await intakeAutofill(id);
    if (!r.ok) throw new ApiError('bad_request', r.error);
    return r.filled.length ? `AI filled: ${r.filled.join(', ')}` : 'Nothing was empty, so nothing changed';
  });
}

// ───────── Higgsfield: generate missing views ─────────

const webhookUrl = () => {
  const origin = env().APP_ORIGIN;
  return hfConfig().webhookSecret && origin.startsWith('https://') ? `${origin}/api/v1/webhooks/higgsfield` : undefined;
};
const viewList = (only?: string[]) => (only ?? []).map(viewOf).filter((v): v is ViewKey => !!v);

/** `redo` remakes the views in `only` even if they have a photo (the Full view's "Improve with AI"). */
export async function quoteViewsAction(ids: string[], only?: string[], redo = false): Promise<Result<{ quote: Quote & { showCost: boolean } }>> {
  try { const ctx = await requireAdmin('catalog.write'); return { ok: true, quote: shopView(await quoteGeneration(db(), ctx, ids, viewList(only), { redo: redo === true }), ctx) }; } catch (e) { return fail(e); }
}

/** `maxPaise` is the wallet total the admin agreed to; nothing runs if the price has gone up since. */
export async function startViewsAction(ids: string[], maxPaise: number | null, only?: string[], redo = false): Promise<Result<{ started: number; paise: number; skipped: string[] }>> {
  try {
    const ctx = await requireAdmin('catalog.write');
    const r = await startGeneration(db(), ctx, ids, { only: viewList(only), redo: redo === true, webhookUrl: webhookUrl(), maxPaise: maxPaise ?? undefined });
    revalidatePath(QUEUE); revalidatePath('/admin/wallet');
    return { ok: true, started: r.started, paise: r.paise, skipped: r.skipped };
  } catch (e) { return fail(e); }
}

/** Polled by the admin page while generations run (in case the webhook is not set up or is slow). */
export async function refreshViewsAction(sareeId?: string): Promise<Result<{ changed: number }>> {
  try {
    await requireAdmin('catalog.read');
    if (sareeId !== undefined) productId(sareeId);
    return { ok: true, changed: await refreshPending(db(), sareeId) };
  } catch (e) { return fail(e); }
}

export async function generationDecisionAction(f: FormData) {
  const ctx = await requireAdmin('catalog.write');
  const gen = String(f.get('gen') ?? '');
  const decision = String(f.get('decision') ?? '');
  const target = String(f.get('back') ?? '') || QUEUE;
  return back(target, async () => {
    if (!isUuid(gen)) throw new ApiError('bad_request', 'Invalid photo');
    if (decision === 'approve') { await approveGeneration(db(), ctx, gen); return 'Photo approved and added to its view'; }
    await rejectGeneration(db(), ctx, gen); return 'Photo dismissed';
  });
}

// ───────── Higgsfield: style suggestion look photos ─────────

const lookOf = (v: unknown): LookKey => { if (typeof v === 'string' && (LOOK_KEYS as readonly string[]).includes(v)) return v as LookKey; throw new ApiError('bad_request', 'Unknown look'); };
const ornamentList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 20) : []);

export async function quoteLookAction(sareeId: string, look: string, ornamentIds: string[]): Promise<Result<{ quote: LookQuote & { showCost: boolean } }>> {
  try { const ctx = await requireAdmin('catalog.write'); return { ok: true, quote: shopView(await quoteLook(db(), ctx, productId(sareeId), lookOf(look), ornamentList(ornamentIds)), ctx) }; } catch (e) { return fail(e); }
}

export async function startLookAction(sareeId: string, look: string, ornamentIds: string[], maxPaise: number | null): Promise<Result<{ paise: number }>> {
  try {
    const ctx = await requireAdmin('catalog.write');
    const id = productId(sareeId);
    const r = await startLook(db(), ctx, id, lookOf(look), ornamentList(ornamentIds), { webhookUrl: webhookUrl(), maxPaise: maxPaise ?? undefined });
    revalidatePath(`/admin/catalog/saree/${id}`); revalidatePath('/admin/wallet');
    return { ok: true, paise: r.paise };
  } catch (e) { return fail(e); }
}

/** "Use this photo" / "Dismiss" on a look photo. Approving returns its URL so the look box can keep it. */
export async function lookDecisionAction(gen: string, decision: 'approve' | 'reject'): Promise<Result<{ url?: string }>> {
  try {
    const ctx = await requireAdmin('catalog.write');
    if (!isUuid(gen)) throw new ApiError('bad_request', 'Invalid photo');
    if (decision === 'approve') { const r = await approveGeneration(db(), ctx, gen); return { ok: true, url: r.url }; }
    await rejectGeneration(db(), ctx, gen);
    return { ok: true };
  } catch (e) { return fail(e); }
}
