// POST /api/v1/ops/wallet/recharges { amountRupees, reference, recordedBy } → adds money. A reused reference is not added twice.
import { db } from '@/db/client';
import { opsRecharge } from '@/services/ai-wallet';
import { body, fail, ok, opsAuth } from '../auth';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const denied = opsAuth(req); if (denied) return denied;
  try { const r = await opsRecharge(db(), await body(req)); return ok(r, r.duplicate ? 200 : 201); } catch (e) { return fail(e); }
}
