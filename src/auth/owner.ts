import { env } from '@/lib/env';

import { getCookie, SESSION_COOKIE_NAME } from './cookies';
import { verifySessionToken, type OwnerSession } from './session';

export type OwnerAuthorization =
  { authorized: true; session: OwnerSession } | { authorized: false; response: Response };

function unauthorized(): OwnerAuthorization {
  return {
    authorized: false,
    response: Response.json(
      { error: 'Unauthorized' },
      { status: 401, headers: { 'cache-control': 'no-store' } },
    ),
  };
}

export async function requireOwner(request: Request): Promise<OwnerAuthorization> {
  const token = getCookie(request, SESSION_COOKIE_NAME);

  if (!token) {
    return unauthorized();
  }

  const session = await verifySessionToken(token, env.SESSION_SECRET);
  return session ? { authorized: true, session } : unauthorized();
}
