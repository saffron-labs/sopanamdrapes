// GET /api/v1/ops/wallet?month=2026-12 → balance, prices and that month's totals (default: this month).
import { db } from '@/db/client';
import { opsSummary } from '@/services/ai-wallet';
import { fail, ok, opsAuth } from './auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const denied = opsAuth(req); if (denied) return denied;
  try { return ok(await opsSummary(db(), new URL(req.url).searchParams.get('month') || undefined)); } catch (e) { return fail(e); }
}
