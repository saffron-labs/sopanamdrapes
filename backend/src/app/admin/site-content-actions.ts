'use server';
import { redirect } from 'next/navigation';
import { ZodError } from 'zod';
import { db } from '@/db/client';
import { requireAdmin } from '@/admin/session';
import { ApiError } from '@/lib/errors';
import { adminDiscardSiteDraft, adminPublishSite, adminRestoreSite, adminSaveSiteDraft, adminUploadSitePhoto } from '@/services/site-content';

const BACK = '/admin/content';
const TABS = /^(home|collections|menu|contact|promises|policies|seo|festivals|history)$/;

function messageOf(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  if (e instanceof ZodError) return e.issues.map((i) => `${i.path.join(' › ') || 'field'}: ${i.message}`).join('; ');
  if (e instanceof SyntaxError) return 'The page sent something unreadable. Reload and try again';
  console.error('[site content action]', e instanceof Error ? e.stack : e);
  return 'Something went wrong. Nothing was changed';
}

async function run(f: FormData, fn: () => Promise<string>): Promise<never> {
  const tab = String(f.get('tab') ?? '');
  const base = TABS.test(tab) ? `${BACK}?tab=${tab}` : `${BACK}?tab=home`;
  let ok = true; let msg = '';
  try { msg = await fn(); } catch (e) { ok = false; msg = messageOf(e); }
  redirect(`${base}&${ok ? 'ok' : 'err'}=${encodeURIComponent(msg)}`);
}

const content = (f: FormData) => JSON.parse(String(f.get('content') ?? '')) as unknown;

export async function saveSiteDraftAction(f: FormData) {
  const ctx = await requireAdmin('content.write');
  return run(f, async () => { await adminSaveSiteDraft(db(), ctx, content(f)); return 'Draft saved. Press Preview to see it on the site, then Publish when it looks right'; });
}

export async function publishSiteAction(f: FormData) {
  const ctx = await requireAdmin('content.write');
  return run(f, async () => { await adminPublishSite(db(), ctx, content(f)); return 'Published. The site shows the new content within a minute'; });
}

export async function discardSiteDraftAction(f: FormData) {
  const ctx = await requireAdmin('content.write');
  return run(f, async () => { await adminDiscardSiteDraft(db(), ctx); return 'Draft discarded. The editor shows what is live'; });
}

export async function restoreSiteAction(f: FormData) {
  const ctx = await requireAdmin('content.write');
  return run(f, async () => { await adminRestoreSite(db(), ctx, Number(f.get('index'))); return 'That version is live again. The one it replaced is kept in the list'; });
}

/** Called straight from the photo picker; returns the stored photo's address rather than redirecting. */
export async function uploadSitePhotoAction(f: FormData): Promise<{ url?: string; error?: string }> {
  const ctx = await requireAdmin('content.write');
  const file = f.get('photo');
  const slot = String(f.get('slot') ?? '');
  try {
    if (!(file instanceof File) || file.size === 0) throw new ApiError('bad_request', 'Choose a photo to upload');
    return { url: await adminUploadSitePhoto(ctx, slot, new Uint8Array(await file.arrayBuffer())) };
  } catch (e) {
    return { error: messageOf(e) };
  }
}
