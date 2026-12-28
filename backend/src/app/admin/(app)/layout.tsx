import { Suspense, type ReactNode } from 'react';
import { requireAdmin } from '@/admin/session';
import { can, type Permission } from '@/lib/rbac';
import { db } from '@/db/client';
import { corbelData, withoutReports } from '@/services/corbel-data';
import { walletCard } from '@/services/ai-wallet';
import { AdminFrame } from './frame';
import './corbel.css';

export const dynamic = 'force-dynamic';

const EXTRAS: { id: string; label: string; href: string; perm: Permission }[] = [
  { id: 'orderlist', label: 'Order list and CSV', href: '/admin/orders', perm: 'orders.read' },
  { id: 'reviews', label: 'Ratings and reviews', href: '/admin/reviews', perm: 'reviews.moderate' },
  { id: 'promos', label: 'Promo codes', href: '/admin/promos', perm: 'orders.read' },
  { id: 'wallet', label: 'AI photo wallet', href: '/admin/wallet', perm: 'catalog.write' },
  { id: 'delivery', label: 'Delivery partners', href: '/admin/delivery', perm: 'settings.write' },
  { id: 'whatsapp', label: 'WhatsApp messages', href: '/admin/whatsapp', perm: 'settings.write' },
  { id: 'team', label: 'Team', href: '/admin/team', perm: 'orders.read' },
  { id: 'audit', label: 'Activity log', href: '/admin/audit', perm: 'audit.read' },
  { id: 'festive', label: 'Festivals & offers', href: '/admin/content?tab=festivals', perm: 'content.write' },
  { id: 'content', label: 'Site content', href: '/admin/content', perm: 'content.write' },
  { id: 'store', label: 'Store settings', href: '/admin/settings', perm: 'settings.write' },
];

export default async function AppLayout({ children }: { children: ReactNode }) {
  const ctx = await requireAdmin();
  const owner = ctx.email.split('@')[0]!.replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const full = await corbelData(db(), owner, ctx.email);
  const data = can(ctx.role, 'reports.read') ? full : withoutReports(full);
  // The AI photo wallet card is for people who can make AI photos. A missing wallet table must not break the dashboard.
  if (can(ctx.role, 'catalog.write')) data.wallet = await walletCard(db()).catch(() => undefined);
  const extras = EXTRAS.filter((x) => can(ctx.role, x.perm)).map(({ id, label, href }) => ({ id, label, href }));
  return (
    <Suspense fallback={null}>
      <AdminFrame data={data} owner={owner} extras={extras}>{children}</AdminFrame>
    </Suspense>
  );
}
