import { createRemoteJWKSet, jwtVerify } from 'jose';
import { env } from '@/lib/env';
import { ApiError, badRequest } from '@/lib/errors';
import type { GoogleProfile } from './auth';

const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
const certs = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

export type GoogleVerifier = (credential: string) => Promise<GoogleProfile>;

/**
 * Checks a Google ID token the browser got from "Sign in with Google": signature against Google's published keys,
 * issuer, expiry, and that it was issued for OUR client id (so a token minted for some other app is rejected).
 */
const verifyWithGoogle: GoogleVerifier = async (credential) => {
  const clientId = env().GOOGLE_CLIENT_ID;
  if (!clientId) throw new ApiError('not_found', 'Google sign-in is not available');
  try {
    const { payload } = await jwtVerify(credential, certs, { issuer: GOOGLE_ISSUERS, audience: clientId, clockTolerance: 5 });
    if (typeof payload.sub !== 'string' || !payload.sub) throw new Error('no sub');
    // An unverified address could belong to someone else; only a verified one is stored.
    if (typeof payload.email !== 'string' || payload.email_verified !== true) throw badRequest('Your Google account email is not verified');
    return { sub: payload.sub, email: payload.email.toLowerCase(), name: typeof payload.name === 'string' ? payload.name.trim() : '' };
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw badRequest('Google sign-in failed. Please try again');
  }
};

let verifier: GoogleVerifier = verifyWithGoogle;
/** Tests swap this so no network call is made. Pass undefined to restore the real check. */
export const setGoogleVerifier = (v: GoogleVerifier | undefined) => { verifier = v ?? verifyWithGoogle; };
export const verifyGoogleCredential: GoogleVerifier = (c) => verifier(c);
