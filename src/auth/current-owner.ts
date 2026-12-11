import 'server-only';

import { cookies } from 'next/headers';

import { env } from '@/lib/env';

import { SESSION_COOKIE_NAME } from './cookies';
import { verifySessionToken, type OwnerSession } from './session';

export async function getCurrentOwnerSession(): Promise<OwnerSession | null> {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;

  if (!token) {
    return null;
  }

  return verifySessionToken(token, env.SESSION_SECRET);
}
