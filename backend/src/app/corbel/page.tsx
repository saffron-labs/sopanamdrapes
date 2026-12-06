import { requireAdmin } from '@/admin/session';
import { CorbelClient } from './client';

export default async function CorbelPage() {
  await requireAdmin();
  return <CorbelClient />;
}
