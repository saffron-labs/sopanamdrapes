import { z } from 'zod';
import { route, json, sessionCookie } from '@/lib/http';
import { loginWithGoogle } from '@/services/auth';
import { verifyGoogleCredential } from '@/services/google';

// `credential` is the signed ID token from Google's button. The session token only ever travels in the HttpOnly cookie.
export const POST = route({ body: z.object({ credential: z.string().min(20).max(4096) }).strict(), limit: { name: 'google-login', max: 40, windowSec: 900 } },
  async ({ db, body, ip, ua }) => {
    const profile = await verifyGoogleCredential(body.credential);
    const s = await loginWithGoogle(db, profile, { ip, ua });
    return json({ customer: s.customer, isNew: s.isNew }, 200, { 'Set-Cookie': sessionCookie(s.token, s.expiresAt) });
  });
