'use server';
// Server actions for bulk saree upload. The browser calls the first three directly (they return a result instead
// of redirecting) so it can upload many sarees with a live status per saree; the rest are plain form actions.
import { headers } from 'next/headers';
import { redirect, unstable_rethrow } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { db } from '@/db/client';
import { VIEW_KEYS, type ViewKey } from '@/db/schema';
import { requireAdmin } from '@/admin/session';
import { ApiError } from '@/lib/errors';
import {
  addIntakePhoto, archiveDrafts, autofillSaree, createIntakeDraft, gatewayVision, importPriceStockCsv, publishDrafts,
  saveIntakeRows, setPhotoView, type RowEdit,
} from '@/services/bulk-intake';
import { hfConfig } from '@/services/higgsfield';
import { isLookKey, saveStylingLook } from '@/services/styling-looks';
import { approveGeneration, isUuid, quoteGeneration, refreshPending, rejectGeneration, startGeneration, type Quote } from '@/services/view-generation';
import { env } from '@/lib/env';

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

export async function intakeCreateDraft(input: { title: string; source: string; batch: string }): Promise<Result<{ id: string }>> {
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

// ───────── form actions (redirect back with a message) ─────────

async function back(target: string, fn: () => Promise<string>): Promise<never> {
  let ok = true; let msg: string;
  try { msg = await fn(); } catch (e) { ok = false; msg = fail(e).error; }
  revalidatePath(QUEUE);
  const t = /^\/admin\/catalog(\/[A-Za-z0-9_/-]*)?$/.test(target) ? target : QUEUE;
  redirect(`${t}?${ok ? 'ok' : 'err'}=${encodeURIComponent(msg)}`);
}

const intOrUndef = (v: FormDataEntryValue | null) => { const s = String(v ?? '').replace(/[₹,\s]/g, ''); return s === '' ? undefined : Number(s); };

/** The review queue's one form: Save, Publish selected, or Remove selected (the button pressed is `op`). */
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
    }));
    if (op === 'remove') return `${await archiveDrafts(db(), ctx, selected)} moved to Archived`;
    const changed = await saveIntakeRows(db(), ctx, edits);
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

export async function quoteViewsAction(ids: string[], only?: string[]): Promise<Result<{ quote: Quote }>> {
  try { const ctx = await requireAdmin('catalog.write'); return { ok: true, quote: await quoteGeneration(db(), ctx, ids, viewList(only)) }; } catch (e) { return fail(e); }
}

export async function startViewsAction(ids: string[], maxUsd: number | null, only?: string[]): Promise<Result<{ started: number; usd: number; skipped: string[] }>> {
  try {
    const ctx = await requireAdmin('catalog.write');
    const r = await startGeneration(db(), ctx, ids, { only: viewList(only), webhookUrl: webhookUrl(), maxUsd: maxUsd ?? undefined });
    revalidatePath(QUEUE);
    return { ok: true, ...r };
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

/** Product page: save one Styling Room look (its photo and accessories). `clear=1` empties it so the storefront default shows. */
export async function stylingLookAction(f: FormData) {
  const ctx = await requireAdmin('catalog.write');
  const id = String(f.get('id') ?? '');
  const key = f.get('look');
  return back(`/admin/catalog/saree/${id}`, async () => {
    if (!isLookKey(key)) throw new ApiError('bad_request', 'Unknown look');
    const clear = f.get('clear') === '1';
    const file = f.get('photo');
    await saveStylingLook(db(), ctx, productId(id), key, {
      ornaments: clear ? [] : f.getAll('ornaments').map(String),
      photo: !clear && file instanceof File && file.size > 0 ? new Uint8Array(await file.arrayBuffer()) : undefined,
      removePhoto: clear || f.get('removePhoto') === '1',
    });
    return clear ? 'Look cleared. The Styling Room shows its own pairing again' : 'Look saved';
  });
}
