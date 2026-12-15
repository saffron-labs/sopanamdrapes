import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from '@/app/api/chat/route';
import { freshDb } from './helpers';

const ORIGIN = 'http://localhost:3000';
const post = (body: unknown, origin = ORIGIN, ip = '9.9.9.9') => POST(new Request(`${ORIGIN}/api/chat`, {
  method: 'POST', headers: { 'content-type': 'application/json', origin, 'x-real-ip': ip }, body: JSON.stringify(body),
}));

beforeEach(async () => {
  await freshDb();
  process.env.AI_GATEWAY_API_KEY = 'test-key';
});
afterEach(() => {
  delete process.env.AI_GATEWAY_API_KEY;
  delete process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_MODEL;
  vi.unstubAllGlobals();
});

describe('Sakhi /api/chat', () => {
  it('answers a health check', async () => {
    const r = await GET();
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ ok: true });
  });

  it('sends the stylist prompt plus context and returns the parsed reply', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: '{"reply":"Try the Kasavu.","sarees":["SA00007"],"chips":[]}' } }] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const r = await post({ messages: [{ role: 'user', content: 'Onam look?' }], page: 'home', context: 'On the home page' });
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ reply: 'Try the Kasavu.', sarees: ['SA00007'], source: 'ai' });
    const sent = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(sent.messages[0].content).toContain('You are Sakhi');
    expect(sent.messages[0].content).toContain('On the home page');
    expect(sent.messages.at(-1)).toEqual({ role: 'user', content: 'Onam look?' });
  });

  it('blocks other sites', async () => {
    const r = await post({ messages: [] }, 'https://evil.example');
    expect(r.status).toBe(403);
  });

  it('reports gateway failures so the page falls back to on-device answers', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('no card', { status: 403 })));
    const r = await post({ messages: [{ role: 'user', content: 'hi' }] });
    expect(r.status).toBe(502);
    expect(await r.json()).toEqual({ error: 'gateway-403' });
  });

  it('rate limits one visitor', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: '{"reply":"ok"}' } }] }))));
    for (let i = 0; i < 40; i++) expect((await post({ messages: [] }, ORIGIN, '7.7.7.7')).status).toBe(200);
    expect((await post({ messages: [] }, ORIGIN, '7.7.7.7')).status).toBe(429);
  });

  it('uses a Gemini key instead of the gateway when one is set', async () => {
    process.env.GEMINI_API_KEY = 'gem-key';
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: '{"reply":"Hello from Gemini"}' } }] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const r = await post({ messages: [{ role: 'user', content: 'hi' }] });
    expect(await r.json()).toMatchObject({ reply: 'Hello from Gemini', source: 'ai' });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/openai/chat/completions');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer gem-key');
    expect(JSON.parse(String(init.body)).model).toBe('gemini-flash-latest');
    expect(await (await GET()).json()).toMatchObject({ provider: 'gemini' });
  });

  it('gives Gemini room to think and reports an empty answer instead of passing it on', async () => {
    process.env.GEMINI_API_KEY = 'gem-key';
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: null }, finish_reason: 'length' }] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const r = await post({ messages: [{ role: 'user', content: 'hi' }] });
    expect(r.status).toBe(502);
    expect(await r.json()).toEqual({ error: 'gemini-200' });
    const sent = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(sent).toMatchObject({ max_tokens: 4096, reasoning_effort: 'low' });
  });

  it('runs a set-up check on /api/chat?check=1', async () => {
    process.env.GEMINI_API_KEY = 'gem-key';
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"error":{"message":"API key not valid"}}', { status: 400 })));
    const r = await GET(new Request(`${ORIGIN}/api/chat?check=1`, { headers: { 'x-real-ip': '5.5.5.5' } }));
    expect(await r.json()).toMatchObject({ provider: 'gemini', check: { ok: false, status: 400 } });
  });
});
