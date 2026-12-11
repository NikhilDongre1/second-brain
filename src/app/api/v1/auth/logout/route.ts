import { clearSessionCookie } from '@/auth/cookies';
import { jsonResponse } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function POST(): Promise<Response> {
  return jsonResponse({ authenticated: false }, 200, {
    'set-cookie': clearSessionCookie(),
  });
}
