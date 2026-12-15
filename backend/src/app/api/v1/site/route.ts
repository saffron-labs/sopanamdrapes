import { route, json } from '@/lib/http';
import { currentAdmin } from '@/admin/session';
import { can } from '@/lib/rbac';
import { unauthorized } from '@/lib/errors';
import { getLiveSite, getSiteState } from '@/lib/site-content';

export const dynamic = 'force-dynamic';

/**
 * The storefront's words, photos and contact details (set on /admin/content).
 * ?draft=1 returns the unpublished draft, only to a signed-in admin who may edit content (the Preview button).
 */
export const GET = route({ limit: { name: 'site', max: 120, windowSec: 60 } }, async ({ db, query }) => {
  if (query.get('draft') === '1') {
    const ctx = await currentAdmin();
    if (!ctx || !can(ctx.role, 'content.write')) throw unauthorized();
    const { draft } = await getSiteState(db);
    return json({ content: draft, draft: true }, 200, { 'Cache-Control': 'private, no-store' });
  }
  return json({ content: await getLiveSite(db) }, 200, { 'Cache-Control': 'public, s-maxage=20, stale-while-revalidate=60' });
});
