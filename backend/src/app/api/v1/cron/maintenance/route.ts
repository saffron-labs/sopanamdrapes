import { db } from '@/db/client';
import { env } from '@/lib/env';
import { safeEqual } from '@/lib/crypto';
import { purgeRateLimits } from '@/lib/rate-limit';
import { closeSettledOrders, expireStaleOrders } from '@/services/orders';
import { purgeExpiredAuth } from '@/services/auth';
import { purgeExpiredAdminSessions } from '@/services/admin-auth';
import { hfConfigured } from '@/services/higgsfield';
import { refreshPending } from '@/services/view-generation';
import { refreshPendingShots } from '@/services/ornament-shots';
import { refundFailed } from '@/services/ai-wallet';

export const dynamic = 'force-dynamic';

/** Called every few minutes by the scheduler with `Authorization: Bearer $CRON_SECRET` (Vercel Cron does this automatically). */
export async function GET(req: Request) {
  const secret = env().CRON_SECRET;
  const given = (req.headers.get('authorization') ?? '').replace(/^Bearer /, '');
  if (!secret || !safeEqual(given, secret)) return new Response('Unauthorized', { status: 401 });
  const d = db();
  const expired = await expireStaleOrders(d);
  const closed = await closeSettledOrders(d);
  await Promise.all([purgeExpiredAuth(d), purgeExpiredAdminSessions(d), purgeRateLimits(d)]);
  // Generated Styling Room views: pick up results the webhook missed.
  const views = hfConfigured() ? await refreshPending(d).catch((e) => { console.error('[cron] views', e); return 0; }) : 0;
  const shots = hfConfigured() ? await refreshPendingShots(d).catch((e) => { console.error('[cron] ornament shots', e); return 0; }) : 0;
  // AI photo wallet: return the money for any photo that failed (each is refunded once).
  const refunds = await refundFailed(d).catch((e) => { console.error('[cron] wallet refunds', e); return 0; });
  return Response.json({ ok: true, expired, closed, views, shots, refunds });
}
