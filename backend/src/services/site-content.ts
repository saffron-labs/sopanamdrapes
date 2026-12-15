import type { Db } from '@/db/client';
import { audit, type AdminCtx } from '@/lib/audit';
import { badRequest } from '@/lib/errors';
import { assertCan } from '@/lib/rbac';
import { discardDraft, getSiteState, historyVersion, publish, saveDraft, siteContentSchema, type SiteContent } from '@/lib/site-content';
import { storeSiteImage } from './storage';

function parseContent(raw: unknown): SiteContent {
  const parsed = siteContentSchema.safeParse(raw);
  if (!parsed.success) throw badRequest(parsed.error.issues.slice(0, 3).map((i) => `${i.path.join(' › ')}: ${i.message}`).join('; '));
  return parsed.data;
}

export async function adminSiteState(db: Db, ctx: AdminCtx) {
  assertCan(ctx.role, 'content.write');
  return getSiteState(db);
}

export async function adminSaveSiteDraft(db: Db, ctx: AdminCtx, raw: unknown) {
  assertCan(ctx.role, 'content.write');
  await saveDraft(db, parseContent(raw), ctx.email);
}

/** Publishes what was sent (the editor always sends its full copy), recording before and after in the activity log. */
export async function adminPublishSite(db: Db, ctx: AdminCtx, raw: unknown) {
  assertCan(ctx.role, 'content.write');
  const next = parseContent(raw);
  await db.transaction(async (tx) => {
    const { before, after } = await publish(tx, next, ctx.email);
    await audit(tx, ctx, 'site.publish', 'site_content', '', before, after);
  });
}

export async function adminDiscardSiteDraft(db: Db, ctx: AdminCtx) {
  assertCan(ctx.role, 'content.write');
  await discardDraft(db);
}

/** Undo: puts an earlier version back live. The version it replaces is kept too, so an undo can itself be undone. */
export async function adminRestoreSite(db: Db, ctx: AdminCtx, index: number) {
  assertCan(ctx.role, 'content.write');
  if (!Number.isInteger(index) || index < 0) throw badRequest('Unknown version');
  await db.transaction(async (tx) => {
    const version = await historyVersion(tx, index).catch(() => { throw badRequest('That version is no longer kept'); });
    const { before, after } = await publish(tx, version, ctx.email);
    await audit(tx, ctx, 'site.restore', 'site_content', String(index), before, after);
  });
}

export async function adminUploadSitePhoto(ctx: AdminCtx, slot: string, bytes: Uint8Array): Promise<string> {
  assertCan(ctx.role, 'content.write');
  return storeSiteImage(slot, bytes);
}
