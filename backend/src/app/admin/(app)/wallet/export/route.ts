import { db } from '@/db/client';
import { currentAdmin } from '@/admin/session';
import { ApiError } from '@/lib/errors';
import { walletCsv } from '@/services/ai-wallet';

export const dynamic = 'force-dynamic';

/** Monthly wallet statement: /admin/wallet/export?month=2026-12 */
export async function GET(req: Request) {
  const ctx = await currentAdmin();
  if (!ctx) return new Response('Unauthorized', { status: 401 });
  const month = new URL(req.url).searchParams.get('month') ?? '';
  try {
    const csv = await walletCsv(db(), ctx, month);
    return new Response('﻿' + csv, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="ai-photo-wallet-${month}.csv"`, 'cache-control': 'no-store' } });
  } catch (e) {
    if (e instanceof ApiError) return new Response(e.message, { status: e.status });
    throw e;
  }
}
