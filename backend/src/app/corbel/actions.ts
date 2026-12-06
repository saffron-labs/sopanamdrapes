'use server';
import { revalidatePath } from 'next/cache';
import { db } from '@/db/client';
import { requireAdmin } from '@/admin/session';
import { adminTransition } from '@/services/admin-orders';
import { rowsOf } from '@/lib/sql-rows';
import { sql } from 'drizzle-orm';
import type { OrderStatus } from '@/db/schema';

const NEXT: Record<string, { to: OrderStatus; label: string } | undefined> = {
  placed: { to: 'confirmed', label: 'confirmed' },
  confirmed: { to: 'packed', label: 'packed' },
  packed: { to: 'shipped', label: 'shipped' },
  shipped: { to: 'delivered', label: 'delivered' },
};

export async function advanceOrder(number: string): Promise<{ ok: boolean; message: string }> {
  const ctx = await requireAdmin('orders.update');
  try {
    const row = rowsOf<{ id: string; status: string }>(await db().execute(sql`select id, status from orders where number = ${number} limit 1`))[0];
    if (!row) return { ok: false, message: `Order ${number} was not found.` };
    if (row.status === 'pending_payment') return { ok: false, message: `Order ${number} is still waiting for payment.` };
    const step = NEXT[row.status];
    if (!step) return { ok: false, message: `Order ${number} can't move any further here.` };
    await adminTransition(db(), ctx, row.id, step.to, {});
    revalidatePath('/corbel');
    return { ok: true, message: `Order ${number} marked as ${step.label}` };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : 'Could not update that order.' };
  }
}
