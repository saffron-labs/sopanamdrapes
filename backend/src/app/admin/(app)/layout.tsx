import type { ReactNode } from 'react';
import { requireAdmin } from '@/admin/session';
import { can, type Permission } from '@/lib/rbac';
import { logoutAction } from '../actions';
import { Nav } from './nav';

const LINKS: { href: string; label: string; perm: Permission }[] = [
  { href: '/admin', label: 'Dashboard', perm: 'reports.read' },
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
      <aside className="side">
        <div className="brand">
          <svg width="34" height="34" viewBox="0 0 34 34" fill="none" aria-hidden="true"><path d="M3 31h28M7 31V23h6M13 23v-8h6M19 15V7h8" stroke="#dcbc78" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"/></svg>
          <div><b>Sopanam Drapes</b><small>Store admin</small></div>
        </div>
        <Nav links={links.map(({ href, label }) => ({ href, label }))} />
        <div className="who"><b>{ctx.email}</b><span>{ctx.role}</span>
          <form action={logoutAction}><button className="btn ghost sm" type="submit">Sign out</button></form>
        </div>
      </aside>
      <main>{children}</main>
    </div>
  );
}
