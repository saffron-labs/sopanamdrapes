'use server';
// Server actions for the three ornament photos: manual upload, AI quote/start/refresh, and approve or dismiss.
import { redirect, unstable_rethrow } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { db } from '@/db/client';
import { SHOT_KEYS, type ShotKey } from '@/db/schema';
import { requireAdmin } from '@/admin/session';
import { ApiError } from '@/lib/errors';
import { env } from '@/lib/env';
import { hfConfig } from '@/services/higgsfield';
import { approveShot, quoteShots, refreshPendingShots, rejectShot, setShotPhoto, startShots, type ShotQuote } from '@/services/ornament-shots';
import { isUuid } from '@/services/view-generation';
import { shopView } from '@/services/ai-wallet';

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const fail = (e: unknown): { ok: false; error: string } => {
  unstable_rethrow(e);
  if (e instanceof ApiError) return { ok: false, error: e.message };
  console.error('[ornament shot action]', e instanceof Error ? e.stack : e);
  return { ok: false, error: 'Something went wrong. Please try again' };
};
const ornamentId = (v: unknown) => { const s = String(v ?? ''); if (!/^OR\d{5}$/.test(s)) throw new ApiError('bad_request', 'Invalid ornament'); return s; };
const shotOf = (v: unknown): ShotKey => { const s = String(v ?? ''); if (!(SHOT_KEYS as readonly string[]).includes(s)) throw new ApiError('bad_request', 'Unknown photo slot'); return s as ShotKey; };

async function back(target: string, fn: () => Promise<string>): Promise<never> {
  let ok = true; let msg: string;
  try { msg = await fn(); } catch (e) { ok = false; msg = fail(e).error; }
  revalidatePath('/admin/catalog');
  redirect(`${target}?${ok ? 'ok' : 'err'}=${encodeURIComponent(msg)}`);
}

/** Product page: upload into the product, worn or close-up slot. */
export async function shotUploadAction(f: FormData) {
  const ctx = await requireAdmin('catalog.write');
  const raw = String(f.get('id') ?? '');
  const file = f.get('photo');
  return back(`/admin/catalog/ornament/${/^OR\d{5}$/.test(raw) ? raw : ''}`, async () => {
    if (!(file instanceof File) || file.size === 0) throw new ApiError('bad_request', 'Choose a photo');
    await setShotPhoto(db(), ctx, ornamentId(raw), shotOf(f.get('view')), new Uint8Array(await file.arrayBuffer()));
    return 'Photo saved';
  });
}

const webhookUrl = () => {
  const origin = env().APP_ORIGIN;
  return hfConfig().webhookSecret && origin.startsWith('https://') ? `${origin}/api/v1/webhooks/higgsfield` : undefined;
};

export async function quoteShotsAction(id: string): Promise<Result<{ quote: ShotQuote & { showCost: boolean } }>> {
  try { const ctx = await requireAdmin('catalog.write'); return { ok: true, quote: shopView(await quoteShots(db(), ctx, ornamentId(id)), ctx) }; } catch (e) { return fail(e); }
}

/** `maxPaise` is the wallet total the admin agreed to; nothing runs if the price has gone up since. */
export async function startShotsAction(id: string, maxPaise: number | null): Promise<Result<{ started: number; paise: number; skipped: string[] }>> {
  try {
    const ctx = await requireAdmin('catalog.write');
    const r = await startShots(db(), ctx, ornamentId(id), { webhookUrl: webhookUrl(), maxPaise: maxPaise ?? undefined });
    revalidatePath(`/admin/catalog/ornament/${id}`); revalidatePath('/admin/wallet');
    return { ok: true, started: r.started, paise: r.paise, skipped: r.skipped };
  } catch (e) { return fail(e); }
}

/** Polled by the product page while photos are being made. */
export async function refreshShotsAction(id: string): Promise<Result<{ changed: number }>> {
  try { await requireAdmin('catalog.read'); return { ok: true, changed: await refreshPendingShots(db(), ornamentId(id)) }; } catch (e) { return fail(e); }
}

export async function shotDecisionAction(f: FormData) {
  const ctx = await requireAdmin('catalog.write');
  const gen = String(f.get('gen') ?? '');
  const decision = String(f.get('decision') ?? '');
  const raw = String(f.get('id') ?? '');
  return back(`/admin/catalog/ornament/${/^OR\d{5}$/.test(raw) ? raw : ''}`, async () => {
    if (!isUuid(gen)) throw new ApiError('bad_request', 'Invalid photo');
    if (decision === 'approve') { await approveShot(db(), ctx, gen); return 'Photo approved and saved'; }
    await rejectShot(db(), ctx, gen); return 'Photo dismissed';
  });
}
