import { db } from '@/db/client';
import { currentAdmin } from '@/admin/session';
import { ApiError } from '@/lib/errors';
import { draftsSheetCsv } from '@/services/bulk-intake';

export const dynamic = 'force-dynamic';

/** The drafts waiting in New stock as a CSV, to fill in a spreadsheet and import back. */
export async function GET() {
  const ctx = await currentAdmin();
  if (!ctx) return new Response('Unauthorized', { status: 401 });
  try {
    const csv = await draftsSheetCsv(db(), ctx);
    return new Response('\uFEFF' + csv, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="new-stock-drafts.csv"', 'cache-control': 'no-store' } });
  } catch (e) {
    if (e instanceof ApiError) return new Response(e.message, { status: e.status });
    throw e;
  }
}
