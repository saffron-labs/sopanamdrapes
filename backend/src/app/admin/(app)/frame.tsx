'use client';
import type { ReactNode } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import CorbelDashboard, { type CorbelData, type CorbelExtra } from '@/components/ui/corbel-sales-dashboard';
import { logoutAction } from '../actions';
import { advanceOrder } from './corbel-actions';
import { KeepTyped } from './keep-typed';

const LINKS = { products: '/admin/catalog', customers: '/admin/customers', analytics: '/admin/intelligence' };

/** Which tab or More item an address belongs to; null is the shell's own Dashboard, Orders and Settings views. */
function activeOf(path: string): string | null {
  if (path === '/admin' || path === '/admin/') return null;
  if (path.startsWith('/admin/catalog')) return 'products';
  if (path.startsWith('/admin/customers')) return 'customers';
  if (path.startsWith('/admin/intelligence')) return 'analytics';
  if (path === '/admin/orders') return 'orderlist';
  if (path.startsWith('/admin/orders/')) return 'orders';
  if (path.startsWith('/admin/promos')) return 'promos';
  if (path.startsWith('/admin/reviews')) return 'reviews';
  if (path.startsWith('/admin/wallet')) return 'wallet';
  if (path.startsWith('/admin/delivery')) return 'delivery';
  if (path.startsWith('/admin/whatsapp')) return 'whatsapp';
  if (path.startsWith('/admin/team')) return 'team';
  if (path.startsWith('/admin/audit')) return 'audit';
  if (path.startsWith('/admin/settings')) return 'store';
  if (path.startsWith('/admin/content')) return 'content';
  return 'other';
}

export function AdminFrame({ data, owner, extras, children }: { data: CorbelData; owner: string; extras: CorbelExtra[]; children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const sp = useSearchParams();
  const active = activeOf(path);
  const v = sp.get('v');
  const viewRequest = active === null && (v === 'orders' || v === 'settings' || v === 'dashboard') ? v : null;
  const notice = active === null ? sp.get('err') || sp.get('ok') : null;
  return (
    <div className="min-h-screen w-full">
      <KeepTyped />
      <CorbelDashboard
        storeName="Sopanam Drapes"
        ownerName={owner}
        palette="mono"
        theme="light"
        data={data}
        onAdvance={advanceOrder}
        links={LINKS}
        active={active}
        onNavigate={(href) => router.push(href)}
        extras={extras}
        persist
        onSignOut={() => { void logoutAction(); }}
        viewRequest={viewRequest}
        notice={notice}
      >
        {children}
      </CorbelDashboard>
    </div>
  );
}
