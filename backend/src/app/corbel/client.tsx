'use client';
import CorbelDashboard, { type CorbelData } from '@/components/ui/corbel-sales-dashboard';
import { advanceOrder } from './actions';

const LINKS = { products: '/admin/catalog', customers: '/admin/customers', analytics: '/admin/intelligence' };

export function CorbelClient({ data, owner }: { data: CorbelData; owner: string }) {
  return (
    <div className="min-h-screen w-full">
      <CorbelDashboard storeName="Sopanam Drapes" ownerName={owner} palette="mono" theme="light" data={data} onAdvance={advanceOrder} links={LINKS} />
    </div>
  );
}
