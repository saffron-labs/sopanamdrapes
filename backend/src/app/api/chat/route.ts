// Sakhi's AI route, served by the main app at /api/chat (same origin as the storefront).
// Calls Vercel AI Gateway's OpenAI-compatible endpoint. Auth: AI_GATEWAY_API_KEY if set, otherwise the
// deployment's OIDC token. If anything fails the page falls back to its on-device stylist, so errors stay quiet.
import { db } from '@/db/client';
import { sakhiAiOn } from '@/lib/env';
import { ApiError } from '@/lib/errors';
import { errorResponse, json, readTextCapped } from '@/lib/http';
import { enforceRateLimit } from '@/lib/rate-limit';
import { clientIp, isTrustedOrigin } from '@/lib/request-context';
import { getPublicCatalogue } from '@/services/catalogue';
import { SAKHI_MODEL, SAKHI_SYSTEM, sakhiSystem } from '@/services/sakhi';

export const runtime = 'nodejs';
export const maxDuration = 30;

// Messages may carry a shrunken JPEG data URL, so allow more than the usual 64 KB JSON cap.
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

/** Sakhi's prompt with today's shop in it. If the catalogue can't be read she still answers, from the built-in list. */
async function stylistPrompt(): Promise<string> {
  try {
    const { sarees, rules } = await getPublicCatalogue(db());
    return sakhiSystem({ sarees, onlinePayments: rules.onlinePayments });
  } catch (e) {
    console.error('[sakhi] catalogue', e);
    return SAKHI_SYSTEM;
  }
}

function toGatewayMessages(body: ChatBody, prompt: string) {
  const messages: Array<{ role: string; content: GatewayContent }> = [{ role: 'system', content: `${prompt}\n\n${describeContext(body)}` }];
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

type AiTarget = { provider: 'gemini' | 'gateway'; url: string; token: string; model: string };

/**
 * Where Sakhi's questions go. A GEMINI_API_KEY (Google AI Studio) wins, for testing on Gemini's free tier;
 * otherwise Vercel AI Gateway, signed in with AI_GATEWAY_API_KEY or the deployment's own Vercel token.
 * Both speak the OpenAI chat-completions format, so the request is the same.
 */
function aiTarget(oidcHeader?: string | null): AiTarget | null {
  const gemini = process.env.GEMINI_API_KEY?.trim();
  if (gemini) {
    return {
      provider: 'gemini',
      url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
      token: gemini,
      model: process.env.GEMINI_MODEL?.trim() || 'gemini-flash-latest',
    };
  }
  const token = process.env.AI_GATEWAY_API_KEY || oidcHeader || process.env.VERCEL_OIDC_TOKEN;
  if (!token) return null;
  return { provider: 'gateway', url: 'https://ai-gateway.vercel.sh/v1/chat/completions', token, model: SAKHI_MODEL };
}

type AiResult = { ok: true; text: string } | { ok: false; status: number; detail: string };

/** One chat-completions call. Gemini's newer models think before answering and that thinking counts
 *  against max_tokens, so Gemini gets a low reasoning effort and more room, or the answer comes back empty. */
async function callAi(target: AiTarget, messages: ReturnType<typeof toGatewayMessages>): Promise<AiResult> {
  const extra = target.provider === 'gemini' ? { max_tokens: 4096, reasoning_effort: 'low' } : { max_tokens: 900 };
  const r = await fetch(target.url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${target.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: target.model, messages, temperature: 0.6, ...extra }),
  });
  if (!r.ok) return { ok: false, status: r.status, detail: (await r.text()).slice(0, 400) };
  const data = await r.json();
  const content = data?.choices?.[0]?.message?.content;
  const text = typeof content === 'string' ? content : content ? JSON.stringify(content) : '';
  if (!text.trim()) return { ok: false, status: 200, detail: `empty answer (finish_reason ${data?.choices?.[0]?.finish_reason ?? 'unknown'})` };
  return { ok: true, text };
}

export async function GET(req?: Request): Promise<Response> {
  if (!sakhiAiOn()) return json({ ok: true, provider: 'off' }, 200, NO_STORE);
  const target = aiTarget();
  const info = { ok: true, model: target?.model ?? SAKHI_MODEL, provider: target?.provider ?? 'none' };
  // /api/chat?check=1 sends one tiny test question, so a set-up problem shows without digging in logs.
  if (!req || new URL(req.url).searchParams.get('check') !== '1' || !target) return json(info, 200, NO_STORE);
  try {
    await enforceRateLimit(db(), `api:chat-check:${clientIp(req.headers)}`, 5, 600);
    const res = await callAi(target, [{ role: 'user', content: 'Reply with exactly this JSON: {"reply":"Sakhi is connected."}' }]);
    return json({ ...info, check: res.ok ? { ok: true, answer: res.text.slice(0, 200) } : { ok: false, status: res.status, error: res.detail } }, 200, NO_STORE);
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: Request): Promise<Response> {
  try {
    if (!isTrustedOrigin(req.headers)) throw new ApiError('forbidden', 'Request blocked');
    if (!sakhiAiOn()) return json({ error: 'ai-off' }, 503, NO_STORE); // the simple Sakhi: no AI call at all
    await enforceRateLimit(db(), `api:chat:${clientIp(req.headers)}`, 40, 600);

    const target = aiTarget(req.headers.get('x-vercel-oidc-token'));
    if (!target) return json({ error: 'no-ai-credentials' }, 503, NO_STORE);

    let body: ChatBody;
    try { body = JSON.parse((await readTextCapped(req, MAX_BODY_BYTES)) || '{}'); } catch (e) {
      if (e instanceof ApiError) throw e;
      return json({ error: 'bad-json' }, 400, NO_STORE);
    }

    const res = await callAi(target, toGatewayMessages(body, await stylistPrompt()));
    if (!res.ok) {
      console.error(`[sakhi] ${target.provider}`, res.status, res.detail);
      return json({ error: `${target.provider === 'gemini' ? 'gemini' : 'gateway'}-${res.status}` }, 502, NO_STORE);
    }
    return json({ ...extractJson(res.text), source: 'ai' }, 200, NO_STORE);
  } catch (e) {
    return errorResponse(e);
  }
}
