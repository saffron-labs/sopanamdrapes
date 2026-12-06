import type { ReactNode } from 'react';
import { requireAdmin } from '@/admin/session';
import { can, type Permission } from '@/lib/rbac';
import { logoutAction } from '../actions';
import { Dock } from './nav';

const LINKS: { href: string; label: string; perm: Permission }[] = [
  { href: '/corbel', label: 'Dashboard', perm: 'reports.read' },
  { href: '/admin/intelligence', label: 'Intelligence room', perm: 'reports.read' },
  { href: '/admin/orders', label: 'Orders', perm: 'orders.read' },
  { href: '/admin/catalog', label: 'Catalogue', perm: 'catalog.read' },
  { href: '/admin/customers', label: 'Customers', perm: 'customers.read' },
  { href: '/admin/promos', label: 'Promo codes', perm: 'orders.read' },
  { href: '/admin/settings', label: 'Settings', perm: 'settings.write' },
  { href: '/admin/team', label: 'Team', perm: 'orders.read' },
  { href: '/admin/audit', label: 'Activity log', perm: 'audit.read' },
];

export default async function AppLayout({ children }: { children: ReactNode }) {
  const ctx = await requireAdmin();
  const links = LINKS.filter((l) => can(ctx.role, l.perm));
  return (
    <div className="shell">
      <Dock links={links.map(({ href, label }) => ({ href, label }))} signOut={logoutAction} who={`${ctx.email} (${ctx.role})`} />
      <main>{children}</main>
    </div>
  );
}
