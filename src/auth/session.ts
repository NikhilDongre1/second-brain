import { SignJWT, jwtVerify } from 'jose';

import { config } from '@/lib/config';

const ALGORITHM = 'HS256';
const ISSUER = 'second-brain';
const AUDIENCE = 'owner';
const SUBJECT = 'owner';

export interface OwnerSession {
  subject: 'owner';
}

function secretKey(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

export async function createSessionToken(secret: string, now = new Date()): Promise<string> {
  const expiresAt = new Date(now.getTime() + config.auth.sessionTtlSeconds * 1000);

  return new SignJWT({ role: 'owner' })
    .setProtectedHeader({ alg: ALGORITHM })
    .setSubject(SUBJECT)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt(now)
    .setExpirationTime(expiresAt)
    .sign(secretKey(secret));
}

export async function verifySessionToken(
  token: string,
  secret: string,
): Promise<OwnerSession | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey(secret), {
      algorithms: [ALGORITHM],
      issuer: ISSUER,
      audience: AUDIENCE,
    });

    if (payload.sub !== SUBJECT || payload.role !== 'owner') {
      return null;
    }

    return { subject: 'owner' };
  } catch {
    return null;
  }
}
