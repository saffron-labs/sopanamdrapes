// PUT /api/v1/ops/wallet/prices { sareePhotoRupees, ornamentPhotoRupees, lowBalanceRupees, recordedBy } → sets the per-photo prices.
import { db } from '@/db/client';
import { opsSetPrices } from '@/services/ai-wallet';
import { body, fail, ok, opsAuth } from '../auth';

export const dynamic = 'force-dynamic';

export async function PUT(req: Request) {
  const denied = opsAuth(req); if (denied) return denied;
  try { return ok(await opsSetPrices(db(), await body(req))); } catch (e) { return fail(e); }
}
