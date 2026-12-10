import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db/client';
import { customers, sessions } from '@/db/schema';
import { getSession, loginWithGoogle } from '@/services/auth';
import { setGoogleVerifier } from '@/services/google';
import { badRequest } from '@/lib/errors';
import { POST as googleLogin } from '@/app/api/v1/auth/google/route';
import { GET as meGet } from '@/app/api/v1/me/route';
import { freshDb } from './helpers';

let d: Db;
const meta = { ip: '1.2.3.4', ua: 'vitest' };
const asha = { sub: 'g-111', email: 'asha@example.com', name: 'Asha Nair' };
const ORIGIN = 'http://localhost:3000';
const TOKEN = 'x'.repeat(40);

const post = (body: unknown) => googleLogin(new Request(`${ORIGIN}/api/v1/auth/google`, {
  method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN }, body: JSON.stringify(body),
}));

beforeEach(async () => {
  d = await freshDb();
  setGoogleVerifier(undefined);
});

describe('loginWithGoogle', () => {
  it('signs a new customer up with no phone, and the session works', async () => {
    const s = await loginWithGoogle(d, asha, meta);
    expect(s.isNew).toBe(true);
    expect(s.customer).toMatchObject({ phone: null, email: 'asha@example.com', name: 'Asha Nair' });
    const live = await getSession(d, s.token);
    expect(live?.customerId).toBe(s.customer.id);
    expect(live?.phone).toBeNull();
  });

  it('signs the same Google account back into the same customer', async () => {
    const a = await loginWithGoogle(d, asha, meta);
    const b = await loginWithGoogle(d, asha, meta);
    expect(b.isNew).toBe(false);
    expect(b.customer.id).toBe(a.customer.id);
    expect(await d.select().from(customers)).toHaveLength(1);
  });

  it('keeps a name the customer chose themselves', async () => {
    const a = await loginWithGoogle(d, asha, meta);
    await d.update(customers).set({ name: 'Asha N.' }).where(eq(customers.id, a.customer.id));
    const b = await loginWithGoogle(d, { ...asha, name: 'Someone Else' }, meta);
    expect(b.customer.name).toBe('Asha N.');
  });

  it('does NOT take over a phone customer who typed the same email into their profile', async () => {
    await d.insert(customers).values({ phone: '+919876543210', email: 'asha@example.com', name: 'Phone Asha' });
    const s = await loginWithGoogle(d, asha, meta);
    expect(s.isNew).toBe(true);
    expect(s.customer.phone).toBeNull();
    expect(await d.select().from(customers)).toHaveLength(2);
  });

  it('refuses a blocked customer and creates no session', async () => {
    const a = await loginWithGoogle(d, asha, meta);
    await d.update(customers).set({ status: 'blocked' }).where(eq(customers.id, a.customer.id));
    await expect(loginWithGoogle(d, asha, meta)).rejects.toThrow();
    await d.delete(sessions);
    await expect(loginWithGoogle(d, asha, meta)).rejects.toThrow();
    expect(await d.select().from(sessions)).toHaveLength(0);
  });

  it('a customer must have a phone or a Google id', async () => {
    await expect(d.insert(customers).values({ name: 'Nobody' })).rejects.toThrow();
  });
});

describe('POST /api/v1/auth/google', () => {
  it('sets an HttpOnly session cookie, keeps the token out of the body, and /me works with it', async () => {
    setGoogleVerifier(async () => asha);
    const r = await post({ credential: TOKEN });
    expect(r.status).toBe(200);
    const cookie = r.headers.get('set-cookie')!;
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(await r.clone().text()).not.toContain(cookie.split(';')[0]!.split('=')[1]!);
    expect((await r.json()).customer.email).toBe('asha@example.com');
    const me = await meGet(new Request(`${ORIGIN}/api/v1/me`, { headers: { cookie: cookie.split(';')[0]! } }));
    expect(me.status).toBe(200);
    expect((await me.json()).customer.phone).toBeNull();
  });

  it('rejects a token Google would not accept, with no cookie', async () => {
    setGoogleVerifier(async () => { throw badRequest('Google sign-in failed. Please try again'); });
    const r = await post({ credential: TOKEN });
    expect(r.status).toBe(400);
    expect(r.headers.get('set-cookie')).toBeNull();
  });

  it('is off (404) when no Google client id is configured', async () => {
    delete process.env.GOOGLE_CLIENT_ID;
    const r = await post({ credential: TOKEN });
    expect(r.status).toBe(404);
  });

  it('rejects a forged token on the real verifier path (bad signature)', async () => {
    process.env.GOOGLE_CLIENT_ID = 'test-client.apps.googleusercontent.com';
    const { resetEnvCache } = await import('@/lib/env');
    resetEnvCache();
    const fake = `${Buffer.from('{"alg":"RS256","kid":"x"}').toString('base64url')}.${Buffer.from('{"sub":"1"}').toString('base64url')}.sig`;
    const r = await post({ credential: fake });
    expect(r.status).toBe(400);
    expect(r.headers.get('set-cookie')).toBeNull();
    delete process.env.GOOGLE_CLIENT_ID;
    resetEnvCache();
  });

  it('refuses requests from another origin', async () => {
    const r = await googleLogin(new Request(`${ORIGIN}/api/v1/auth/google`, {
      method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://evil.example' }, body: JSON.stringify({ credential: TOKEN }),
    }));
    expect(r.status).toBe(403);
  });
});
