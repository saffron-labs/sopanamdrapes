// Higgsfield reports finished generations here (Standard Webhooks signature, secret HIGGSFIELD_WEBHOOK_SECRET).
import { db } from '@/db/client';
import { readTextCapped } from '@/lib/http';
import { hfConfig, parseStatus, verifyWebhook } from '@/services/higgsfield';
import { handleWebhookDelivery } from '@/services/view-generation';
import { handleShotWebhook } from '@/services/ornament-shots';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req: Request): Promise<Response> {
  const secret = hfConfig().webhookSecret;
  if (!secret) return new Response('Not configured', { status: 404 });
  let raw: string;
  try { raw = await readTextCapped(req, 256 * 1024); } catch { return new Response('Too large', { status: 413 }); }
  if (!verifyWebhook(secret, req.headers, raw)) return new Response('Bad signature', { status: 401 });
  let body: Record<string, unknown>;
  try { body = JSON.parse(raw); } catch { return new Response('Bad JSON', { status: 400 }); }
  const requestId = typeof body.request_id === 'string' ? body.request_id : '';
  if (requestId) {
    const st = parseStatus(body);
    if (!(await handleWebhookDelivery(db(), requestId, st))) await handleShotWebhook(db(), requestId, st);
  }
  return new Response(null, { status: 204 });
}
