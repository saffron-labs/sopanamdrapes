// Sakhi's AI route, served by the main app at /api/chat (same origin as the storefront).
// Calls Vercel AI Gateway's OpenAI-compatible endpoint. Auth: AI_GATEWAY_API_KEY if set, otherwise the
// deployment's OIDC token. If anything fails the page falls back to its on-device stylist, so errors stay quiet.
import { db } from '@/db/client';
import { ApiError } from '@/lib/errors';
import { errorResponse, json, readTextCapped } from '@/lib/http';
import { enforceRateLimit } from '@/lib/rate-limit';
import { clientIp, isTrustedOrigin } from '@/lib/request-context';
import { SAKHI_MODEL, SAKHI_SYSTEM } from '@/services/sakhi';

export const runtime = 'nodejs';
export const maxDuration = 30;

// Inspiration photos are sent as shrunken JPEG data URLs, so allow more than the usual 64 KB JSON cap.
const MAX_BODY_BYTES = 3 * 1024 * 1024;
const NO_STORE = { 'Cache-Control': 'no-store' };

type ChatMessage = { role?: string; content?: unknown; image?: unknown };
type ChatBody = { messages?: ChatMessage[]; profile?: unknown; page?: unknown; shown?: unknown; context?: unknown; stage?: unknown };
type GatewayContent = string | Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }>;

function extractJson(text: string): Record<string, unknown> {
  try { return JSON.parse(text); } catch { /* fall through */ }
  const m = text.match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch { /* fall through */ } }
  return { reply: text, sarees: [], chips: [] };
}

function describeContext(body: ChatBody): string {
  const shown = Array.isArray(body.shown) ? body.shown.filter((s) => typeof s === 'string').slice(0, 20) : [];
  let out = `Known customer profile so far: ${JSON.stringify(body.profile ?? {}).slice(0, 600)}.`;
  if (typeof body.page === 'string' && body.page) out += ` They opened the stylist from the "${body.page.slice(0, 60)}" page.`;
  if (shown.length) out += ` Looks already shown: ${shown.join(', ')}.`;
  if (typeof body.context === 'string' && body.context) out += ` Where they are right now: ${body.context.slice(0, 900)}`;
  else if (typeof body.stage === 'string' && body.stage) {
    out += ` The customer is in the Styling Room and is looking at this on screen right now: ${body.stage.slice(0, 400)}. When they say "this", "it" or "this look", they mean that.`;
  }
  return out;
}

function toGatewayMessages(body: ChatBody) {
  const messages: Array<{ role: string; content: GatewayContent }> = [{ role: 'system', content: `${SAKHI_SYSTEM}\n\n${describeContext(body)}` }];
  const history = Array.isArray(body.messages) ? body.messages.slice(-14) : [];
  for (const m of history) {
    if (!m || !m.content) continue;
    const role = m.role === 'assistant' ? 'assistant' : 'user';
    const text = String(m.content).slice(0, 2000);
    const image = typeof m.image === 'string' && m.image.startsWith('data:image/') ? m.image : null;
    messages.push({ role, content: image && role === 'user' ? [{ type: 'text', text }, { type: 'image_url', image_url: { url: image } }] : text });
  }
  return messages;
}

export async function GET(): Promise<Response> {
  return json({ ok: true, model: SAKHI_MODEL }, 200, NO_STORE);
}

export async function POST(req: Request): Promise<Response> {
  try {
    if (!isTrustedOrigin(req.headers)) throw new ApiError('forbidden', 'Request blocked');
    await enforceRateLimit(db(), `api:chat:${clientIp(req.headers)}`, 40, 600);

    const token = process.env.AI_GATEWAY_API_KEY || req.headers.get('x-vercel-oidc-token') || process.env.VERCEL_OIDC_TOKEN;
    if (!token) return json({ error: 'no-ai-credentials' }, 503, NO_STORE);

    let body: ChatBody;
    try { body = JSON.parse((await readTextCapped(req, MAX_BODY_BYTES)) || '{}'); } catch (e) {
      if (e instanceof ApiError) throw e;
      return json({ error: 'bad-json' }, 400, NO_STORE);
    }

    const r = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: SAKHI_MODEL, messages: toGatewayMessages(body), max_tokens: 900, temperature: 0.6 }),
    });
    if (!r.ok) {
      console.error('[sakhi] gateway', r.status, (await r.text()).slice(0, 400));
      return json({ error: `gateway-${r.status}` }, 502, NO_STORE);
    }
    const data = await r.json();
    const text = data?.choices?.[0]?.message?.content ?? '';
    return json({ ...extractJson(typeof text === 'string' ? text : JSON.stringify(text)), source: 'ai' }, 200, NO_STORE);
  } catch (e) {
    return errorResponse(e);
  }
}
