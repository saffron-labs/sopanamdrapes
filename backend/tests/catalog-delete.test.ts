import { beforeEach, describe, expect, it } from 'vitest';
import { and, eq, sql } from 'drizzle-orm';
import type { Db } from '@/db/client';
import type { AdminCtx } from '@/lib/audit';
import { auditLog, defaultLooks, sarees, stockMovements, viewGenerations, wishlist } from '@/db/schema';
import { createOrder } from '@/services/orders';
import { adjustStock, deleteProducts, nextId } from '@/services/admin-catalog';
import { freshDb } from './helpers';
import { makeCustomer, seedCatalogue } from './fixtures';

let d: Db;
const owner: AdminCtx = { id: '00000000-0000-0000-0000-000000000001', email: 'owner@test.dev', role: 'owner', ip: '1.1.1.1', ua: 'test' };
const manager: AdminCtx = { ...owner, role: 'manager' };

beforeEach(async () => { d = await freshDb(); await seedCatalogue(d); });

describe('deleting products', () => {
  it('deletes a test saree with its looks, wishlist rows and AI photo rows, audits it, and never reuses its code', async () => {
    const me = await makeCustomer(d, '+919876543210');
    await d.insert(wishlist).values({ customerId: me.customer.id, sareeId: 'SA00002' });
    await d.insert(viewGenerations).values({ sareeId: 'SA00002', view: 'close', model: 'm', prompt: 'p', status: 'approved', createdBy: 'owner@test.dev' });
    await adjustStock(d, owner, 'saree', 'SA00002', { mode: 'add', amount: 2, reason: 'test' });
    const r = await deleteProducts(d, owner, 'saree', ['SA00002']);
    expect(r.deleted.map((x) => x.id)).toEqual(['SA00002']);
    expect(r.blocked).toEqual([]);
    expect(await d.select().from(sarees).where(eq(sarees.id, 'SA00002'))).toHaveLength(0);
    expect(await d.select().from(defaultLooks).where(eq(defaultLooks.sareeId, 'SA00002'))).toHaveLength(0);
    expect(await d.select().from(wishlist).where(eq(wishlist.sareeId, 'SA00002'))).toHaveLength(0);
    expect(await d.select().from(viewGenerations).where(eq(viewGenerations.sareeId, 'SA00002'))).toHaveLength(0);
    expect(await d.select().from(stockMovements).where(and(eq(stockMovements.productKind, 'saree'), eq(stockMovements.productId, 'SA00002')))).not.toHaveLength(0);
    const [a] = await d.select().from(auditLog).where(eq(auditLog.action, 'saree.delete'));
    expect(a?.entityId).toBe('SA00002');
    await deleteProducts(d, owner, 'saree', ['SA00099']);
    expect(await nextId(d, 'saree')).toBe('SA00100');
  });

  it('keeps a saree that is in an order and still deletes the rest of the batch', async () => {
    const me = await makeCustomer(d, '+919876543210');
    await createOrder(d, { customer: me.customer, addressId: me.addressId, paymentMethod: 'cod', looks: [{ sareeId: 'SA00007', ornamentIds: [], qty: 1 }] });
    const r = await deleteProducts(d, owner, 'saree', ['SA00007', 'SA00006']);
    expect(r.deleted.map((x) => x.id)).toEqual(['SA00006']);
    expect(r.blocked).toEqual([expect.objectContaining({ id: 'SA00007', why: 'it is in an order' })]);
    expect(await d.select().from(sarees).where(eq(sarees.id, 'SA00007'))).toHaveLength(1);
  });

  it('keeps a saree while an AI photo for it is being made', async () => {
    await d.insert(viewGenerations).values({ sareeId: 'SA00001', view: 'back', model: 'm', prompt: 'p', status: 'in_progress', createdBy: 'owner@test.dev' });
    const r = await deleteProducts(d, owner, 'saree', ['SA00001']);
    expect(r.deleted).toEqual([]);
    expect(r.blocked[0]?.why).toBe('an AI photo is still being made');
  });

  it('works on a database that does not have the reviews table yet (migration 0011 not run)', async () => {
    await d.execute(sql`alter table reviews rename to reviews_hidden`);
    try {
      const r = await deleteProducts(d, owner, 'saree', ['SA00098']);
      expect(r.deleted.map((x) => x.id)).toEqual(['SA00098']);
    } finally {
      await d.execute(sql`alter table reviews_hidden rename to reviews`);
    }
  });

  it('only the owner can delete', async () => {
    await expect(deleteProducts(d, manager, 'saree', ['SA00002'])).rejects.toMatchObject({ code: 'forbidden' });
  });
});
