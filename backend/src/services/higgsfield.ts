// Higgsfield API client (https://docs.higgsfield.ai). Server-only: the key never reaches the browser.
// Requests are asynchronous: submit → request_id → status (or webhook) → images[].url, kept by Higgsfield for 7 days.
import crypto from 'node:crypto';

const API = () => process.env.HIGGSFIELD_API_BASE || 'https://api.higgsfield.ai';

export type HfStatus = { status: 'queued' | 'in_progress' | 'completed' | 'failed' | 'nsfw' | 'canceled'; images: string[]; error?: string };

export type HfClient = {
  /** USD for one run with these params, or null when the estimate is unavailable. Free. */
  estimate(model: string, body: Record<string, unknown>): Promise<number | null>;
  submit(model: string, body: Record<string, unknown>, opts: { webhookUrl?: string; idempotencyKey: string }): Promise<{ requestId: string }>;
  status(requestId: string): Promise<HfStatus>;
  /** Puts a private image somewhere Higgsfield can read it; returns its public URL. */
  upload(bytes: Uint8Array, contentType: string): Promise<string>;
  download(url: string): Promise<Uint8Array>;
};

/** All settings come from the environment so the model and quality can be changed without a release. */
export function hfConfig() {
  const e = process.env;
  const [idFromPair, secretFromPair] = (e.HIGGSFIELD_API_KEY ?? '').split(':');
  return {
    keyId: (e.HIGGSFIELD_API_KEY_ID || idFromPair || '').trim(),
    // Higgsfield shows "<id>:<secret>" together; if that whole string was pasted as the secret, keep only the part after the colon.
    keySecret: (e.HIGGSFIELD_API_KEY_SECRET || secretFromPair || '').trim().split(':').pop() ?? '',
    // Cheapest image model on the Higgsfield API that edits from reference photos (Dec 2026 price list: about $0.013/image).
    // It takes up to 16 reference photos (image_urls) with enhance_prompt off, enough for a look: saree + up to 6 accessories.
    model: e.HIGGSFIELD_IMAGE_MODEL || 'marketing-studio/image',
    quality: e.HIGGSFIELD_QUALITY || 'medium',
    resolution: e.HIGGSFIELD_RESOLUTION || '1k',
    // Styling Room look photos have their own settings: jewellery needs a stronger model and more pixels than the saree views.
    // /marketing-studio/image is the older 2.0 Alpha model; /sunburst is GPT Image 2.5 (16 references, quality up to max).
    look: {
      model: e.HIGGSFIELD_LOOK_MODEL || 'marketing-studio/image/sunburst',
      quality: e.HIGGSFIELD_LOOK_QUALITY || 'medium',
      resolution: e.HIGGSFIELD_LOOK_RESOLUTION || '2k',
    },
    extra: safeJson(e.HIGGSFIELD_EXTRA_PARAMS),
    dailyCapUsd: Number(e.HIGGSFIELD_DAILY_CAP_USD || 5),
    usdToInr: Number(e.USD_INR || 85),
    webhookSecret: e.HIGGSFIELD_WEBHOOK_SECRET || '',
  };
}
export const hfConfigured = () => { const c = hfConfig(); return !!(c.keyId && c.keySecret); };

function safeJson(v: string | undefined): Record<string, unknown> {
  if (!v) return {};
  try { const o = JSON.parse(v); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; }
}

/** The request body for the configured model. Each model family names its fields a little differently. */
/** `settings` replaces the saree-view quality and resolution (the look photos pass their own); HIGGSFIELD_EXTRA_PARAMS is then left out too. */
export function buildBody(model: string, prompt: string, imageUrls: string[], settings: { quality?: string; resolution?: string; aspectRatio?: string } = {}): Record<string, unknown> {
  const c = hfConfig();
  const quality = settings.quality ?? c.quality; const resolution = settings.resolution ?? c.resolution; const aspect_ratio = settings.aspectRatio ?? '3:4';
  let body: Record<string, unknown>;
  if (model.startsWith('marketing-studio/image')) body = { prompt, image_urls: imageUrls, quality, resolution, aspect_ratio, enhance_prompt: false };
  else if (model.includes('qwen-image')) body = { prompt, image_urls: imageUrls.slice(0, 3), resolution, aspect_ratio, enable_thinking: false, prompt_extend: false };
  else body = { prompt, image_urls: imageUrls, resolution, aspect_ratio };
  return settings.quality || settings.resolution ? body : { ...body, ...c.extra };
}

class HfError extends Error {}

/** Lengths and odd characters only, never the key itself: enough to spot a swapped, truncated or padded paste. */
function keyShape(id: string, secret: string): string {
  const odd = (v: string) => (/\s/.test(v) ? ' has spaces or line breaks' : v.includes(':') ? ' contains a colon' : '');
  return `Check Vercel: ID is ${id.length} characters${odd(id)}, secret is ${secret.length} characters${odd(secret)}.`;
}

export function httpClient(): HfClient {
  const c = hfConfig();
  const auth = { Authorization: `Key ${c.keyId}:${c.keySecret}`, Accept: 'application/json' };
  const call = async (path: string, init: RequestInit = {}) => {
    const r = await fetch(`${API()}${path}`, { ...init, headers: { ...auth, ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...(init.headers as Record<string, string> | undefined) }, signal: AbortSignal.timeout(30_000) });
    const text = await r.text();
    if (!r.ok) {
      console.error('[higgsfield]', path, r.status, text.slice(0, 300));
      throw new HfError(r.status === 401 || r.status === 403 ? `Higgsfield refused the API key. ${keyShape(c.keyId, c.keySecret)}` : r.status === 402 ? 'Higgsfield account is out of credits' : r.status === 422 || r.status === 400 ? `Higgsfield rejected the request (${text.slice(0, 160)})` : `Higgsfield answered ${r.status}`);
    }
    return text ? JSON.parse(text) : {};
  };
  return {
    async estimate(model, body) {
      try { const j = await call(`/estimate/${model}`, { method: 'POST', body: JSON.stringify(body) }); const n = Number(j.usd); return Number.isFinite(n) ? n : null; } catch { return null; }
    },
    async submit(model, body, { webhookUrl, idempotencyKey }) {
      const q = webhookUrl ? `?hf_webhook=${encodeURIComponent(webhookUrl)}` : '';
      const j = await call(`/${model}${q}`, { method: 'POST', body: JSON.stringify(body), headers: { 'Idempotency-Key': idempotencyKey } });
      if (typeof j.request_id !== 'string') throw new HfError('Higgsfield did not return a request id');
      return { requestId: j.request_id };
    },
    async status(requestId) {
      return parseStatus(await call(`/requests/${encodeURIComponent(requestId)}/status`));
    },
    async upload(bytes, contentType) {
      const j = await call('/files/generate-upload-url', { method: 'POST', body: JSON.stringify({ content_type: contentType }) });
      const put = await fetch(j.upload_url, { method: 'PUT', headers: j.upload_headers ?? { 'Content-Type': contentType }, body: Buffer.from(bytes), signal: AbortSignal.timeout(30_000) });
      if (!put.ok) throw new HfError(`Photo upload to Higgsfield failed (${put.status})`);
      return String(j.public_url);
    },
    async download(url) {
      if (!/^https:\/\//.test(url) && !process.env.HIGGSFIELD_API_BASE) throw new HfError('Unexpected image URL from Higgsfield');
      const r = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (!r.ok) throw new HfError(`Could not download the generated photo (${r.status})`);
      return new Uint8Array(await r.arrayBuffer());
    },
  };
}

/** Status responses and webhook deliveries carry the same fields (the webhook nests results in `payload`). */
export function parseStatus(j: Record<string, unknown>): HfStatus {
  const src = (j.payload && typeof j.payload === 'object' ? j.payload : j) as Record<string, unknown>;
  const images = Array.isArray(src.images) ? src.images.map((i) => (i && typeof i === 'object' ? String((i as { url?: unknown }).url ?? '') : '')).filter(Boolean) : [];
  const status = String(j.status ?? 'failed') as HfStatus['status'];
  const err = typeof j.error === 'string' ? j.error : j.error && typeof j.error === 'object' ? JSON.stringify(j.error).slice(0, 200) : undefined;
  return { status: ['queued', 'in_progress', 'completed', 'failed', 'nsfw', 'canceled'].includes(status) ? status : 'failed', images, error: err };
}

/** Standard Webhooks signature check: HMAC-SHA256 over "id.timestamp.body" with the whsec_ secret, ±5 minutes. */
export function verifyWebhook(secret: string, headers: Headers, rawBody: string, now = Date.now()): boolean {
  const id = headers.get('webhook-id'); const ts = headers.get('webhook-timestamp'); const sig = headers.get('webhook-signature');
  if (!secret || !id || !ts || !sig) return false;
  if (!/^\d+$/.test(ts) || Math.abs(now / 1000 - Number(ts)) > 300) return false;
  const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
  const expected = crypto.createHmac('sha256', key).update(`${id}.${ts}.${rawBody}`).digest();
  return sig.split(' ').some((part) => {
    const [v, b64] = part.split(',');
    if (v !== 'v1' || !b64) return false;
    const given = Buffer.from(b64, 'base64');
    return given.length === expected.length && crypto.timingSafeEqual(given, expected);
  });
}
