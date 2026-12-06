import { redirect } from 'next/navigation';
import { requireAdmin } from '@/admin/session';
import { can } from '@/lib/rbac';
import { db } from '@/db/client';
import { corbelData } from '@/services/corbel-data';
import { CorbelClient } from './client';

export const dynamic = 'force-dynamic';

export default async function CorbelPage() {
  const ctx = await requireAdmin();
  if (!can(ctx.role, 'reports.read')) redirect(can(ctx.role, 'orders.read') ? '/admin/orders' : '/admin/catalog');
  const owner = ctx.email.split('@')[0]!.replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const data = await corbelData(db(), owner, ctx.email);
  return <CorbelClient data={data} owner={owner} />;
}
