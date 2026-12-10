import { currentAdmin } from '@/admin/session';
import { db } from '@/db/client';
import { can } from '@/lib/rbac';
import { liveSnapshot } from '@/services/analytics';

export async function GET() {
  const admin = await currentAdmin();
  if (!admin || !can(admin.role, 'reports.read')) return new Response('Unauthorized', { status: 401 });
  return Response.json(await liveSnapshot(db()), { headers: { 'Cache-Control': 'no-store' } });
}
