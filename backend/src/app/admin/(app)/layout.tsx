import { Suspense, type ReactNode } from 'react';
import { requireAdmin } from '@/admin/session';
import { can, type Permission } from '@/lib/rbac';
import { db } from '@/db/client';
import { corbelData, withoutReports } from '@/services/corbel-data';
import { AdminFrame } from './frame';
import './corbel.css';

export const dynamic = 'force-dynamic';

const EXTRAS: { id: string; label: string; href: string; perm: Permission }[] = [
  { id: 'orderlist', label: 'Order list and CSV', href: '/admin/orders', perm: 'orders.read' },
  { id: 'promos', label: 'Promo codes', href: '/admin/promos', perm: 'orders.read' },
  { id: 'wallet', label: 'AI photo wallet', href: '/admin/wallet', perm: 'catalog.write' },
  { id: 'delivery', label: 'Delivery partners', href: '/admin/delivery', perm: 'settings.write' },
  { id: 'whatsapp', label: 'WhatsApp messages', href: '/admin/whatsapp', perm: 'settings.write' },
  { id: 'team', label: 'Team', href: '/admin/team', perm: 'orders.read' },
  { id: 'audit', label: 'Activity log', href: '/admin/audit', perm: 'audit.read' },
  { id: 'content', label: 'Site content', href: '/admin/content', perm: 'content.write' },
  { id: 'store', label: 'Store settings', href: '/admin/settings', perm: 'settings.write' },
];

export default async function AppLayout({ children }: { children: ReactNode }) {
  const ctx = await requireAdmin();
  const owner = ctx.email.split('@')[0]!.replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const full = await corbelData(db(), owner, ctx.email);
  const data = can(ctx.role, 'reports.read') ? full : withoutReports(full);
  const extras = EXTRAS.filter((x) => can(ctx.role, x.perm)).map(({ id, label, href }) => ({ id, label, href }));
  return (
    <Suspense fallback={null}>
      <AdminFrame data={data} owner={owner} extras={extras}>{children}</AdminFrame>
    </Suspense>
  );
}
