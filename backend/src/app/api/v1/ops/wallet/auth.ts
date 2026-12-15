// The Saffron Labs console calls these routes server-to-server with `Authorization: Bearer $WALLET_OPS_KEY`.
// With no key set the routes do not exist (404). Every answer is no-store.
import { NextResponse } from 'next/server';
import { env } from '@/lib/env';
import { safeEqual } from '@/lib/crypto';
import { ApiError } from '@/lib/errors';

const headers = { 'cache-control': 'no-store' };

export function opsAuth(req: Request): Response | null {
  const key = env().WALLET_OPS_KEY;
  if (!key) return new Response('Not found', { status: 404, headers });
  const given = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!given || !safeEqual(given, key)) return NextResponse.json({ error: 'unauthorized' }, { status: 401, headers });
  return null;
}

export const ok = (data: unknown, status = 200) => NextResponse.json(data, { status, headers });

export function fail(e: unknown): Response {
  if (e instanceof ApiError) return NextResponse.json({ error: e.code, message: e.message }, { status: e.status, headers });
  console.error('[ops wallet]', e instanceof Error ? e.stack : e);
  return NextResponse.json({ error: 'internal', message: 'Something went wrong' }, { status: 500, headers });
}

export async function body(req: Request): Promise<Record<string, unknown>> {
  try { const j = await req.json(); return j && typeof j === 'object' && !Array.isArray(j) ? j : {}; } catch { return {}; }
}
