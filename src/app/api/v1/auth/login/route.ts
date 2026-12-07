import { z } from 'zod';

import { createSessionCookie } from '@/auth/cookies';
import { verifyPassword } from '@/auth/password';
import { createSessionToken } from '@/auth/session';
import { env } from '@/lib/env';
import { checkLoginRateLimit, type LoginRateLimitResult } from '@/lib/rate-limit';

const loginSchema = z.object({
  password: z.string().min(1).max(1024),
});

const NO_STORE = { 'cache-control': 'no-store' };

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(body, { status, headers: { ...NO_STORE, ...headers } });
}

function getClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  const firstForwarded = forwarded?.split(',')[0]?.trim();

  if (firstForwarded) {
    return firstForwarded;
  }

  return request.headers.get('x-real-ip')?.trim() || 'unknown';
}

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: Request): Promise<Response> {
  let limit: LoginRateLimitResult;

  try {
    limit = await checkLoginRateLimit(getClientIp(request));
  } catch {
    return json({ error: 'Login temporarily unavailable' }, 503);
  }

  if (!limit.allowed) {
    return json({ error: 'Too many login attempts' }, 429, {
      'retry-after': String(limit.retryAfterSeconds),
    });
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid request' }, 400);
  }

  const parsed = loginSchema.safeParse(body);

  if (!parsed.success) {
    return json({ error: 'Invalid request' }, 400);
  }

  const valid = await verifyPassword(parsed.data.password, env.OWNER_PASSWORD_HASH);

  if (!valid) {
    return json({ error: 'Invalid credentials' }, 401);
  }

  const token = await createSessionToken(env.SESSION_SECRET);
  return json({ authenticated: true }, 200, { 'set-cookie': createSessionCookie(token) });
}
