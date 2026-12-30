'use server';
// AI photo wallet: Saffron Labs records recharges and corrections and sets the per-photo prices.
import { redirect, unstable_rethrow } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { db } from '@/db/client';
import { requireAdmin } from '@/admin/session';
import { ApiError } from '@/lib/errors';
import { formatINR } from '@/lib/money';
import { recordAdjustment, recordRecharge, setWalletPrices } from '@/services/ai-wallet';

const PAGE = '/admin/wallet';
const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const num = (f: FormData, k: string) => { const v = str(f, k).replace(/[₹,\s]/g, ''); return v === '' ? NaN : Number(v); };

async function run(fn: () => Promise<string>): Promise<never> {
  let ok = true; let msg: string;
  try { msg = await fn(); } catch (e) {
    unstable_rethrow(e);
    ok = false;
    if (e instanceof ApiError) msg = e.message;
    else { console.error('[wallet action]', e instanceof Error ? e.stack : e); msg = 'Something went wrong. Nothing was changed'; }
  }
  revalidatePath(PAGE);
  redirect(`${PAGE}?${ok ? 'ok' : 'err'}=${encodeURIComponent(msg)}`);
}

export async function rechargeAction(f: FormData) {
  const ctx = await requireAdmin('catalog.write');
  return run(async () => `Added ${formatINR(await recordRecharge(db(), ctx, num(f, 'amount'), str(f, 'note')))} to the wallet`);
}

export async function adjustAction(f: FormData) {
  const ctx = await requireAdmin('catalog.write');
  return run(async () => { const p = await recordAdjustment(db(), ctx, num(f, 'amount'), str(f, 'note')); return `Balance corrected by ${p < 0 ? '-' : '+'}${formatINR(Math.abs(p))}`; });
}

export async function walletPricesAction(f: FormData) {
  const ctx = await requireAdmin('catalog.write');
  return run(async () => { const changed = await setWalletPrices(db(), ctx, { sareeRupees: num(f, 'saree'), ornamentRupees: num(f, 'ornament'), lowRupees: num(f, 'low') }); return changed ? 'Photo prices saved' : 'Nothing was changed, because these are already the stored prices'; });
}
