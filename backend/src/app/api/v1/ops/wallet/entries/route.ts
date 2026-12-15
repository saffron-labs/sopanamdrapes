// GET /api/v1/ops/wallet/entries?month=2026-12 → every ledger entry that month, oldest first, with Higgsfield cost.
import { db } from '@/db/client';
import { opsEntries } from '@/services/ai-wallet';
import { fail, ok, opsAuth } from '../auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const denied = opsAuth(req); if (denied) return denied;
  try { return ok({ entries: await opsEntries(db(), new URL(req.url).searchParams.get('month') ?? '') }); } catch (e) { return fail(e); }
}
