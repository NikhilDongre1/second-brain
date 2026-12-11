import { z } from 'zod';

import { createSessionCookie } from '@/auth/cookies';
import { verifyPassword } from '@/auth/password';
import { createSessionToken } from '@/auth/session';
import { env } from '@/lib/env';
import { errorResponse, handleRouteError, jsonResponse } from '@/lib/http';
import {
  hashIp,
  logError,
  logInfo,
  newRequestId,
  requestLogFields,
  type LogFields,
} from '@/lib/logger';
import { checkLoginRateLimit, type LoginRateLimitResult } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request';

const LOGIN_EVENT = 'api.auth.login';

const loginSchema = z.object({
  password: z.string().min(1).max(1024),
});

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: Request): Promise<Response> {
  const startedAt = Date.now();
  const requestId = newRequestId();
  const ip = getClientIp(request);
  const ipHash = hashIp(ip, env.SESSION_SECRET);
  const baseFields: LogFields = { requestId, ipHash, ...requestLogFields(request) };

  const log = (status: number, fields: LogFields = {}): void => {
    logInfo(LOGIN_EVENT, {
      ...baseFields,
      status,
      durationMs: Date.now() - startedAt,
      ...fields,
    });
  };

  try {
    let limit: LoginRateLimitResult;

    try {
      limit = await checkLoginRateLimit(ip);
    } catch (error) {
      logError(LOGIN_EVENT, error, {
        ...baseFields,
        status: 503,
        reason: 'rate_limit_unavailable',
        durationMs: Date.now() - startedAt,
      });

      return errorResponse('Login temporarily unavailable', 503);
    }

    if (!limit.allowed) {
      log(429, { reason: 'rate_limited' });
      return errorResponse('Too many login attempts', 429, {
        'retry-after': String(limit.retryAfterSeconds),
      });
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      log(400, { reason: 'invalid_request' });
      return errorResponse('Invalid request', 400);
    }

    const parsed = loginSchema.safeParse(body);

    if (!parsed.success) {
      log(400, { reason: 'invalid_request' });
      return errorResponse('Invalid request', 400);
    }

    const valid = await verifyPassword(parsed.data.password, env.OWNER_PASSWORD_HASH);

    if (!valid) {
      log(401, { reason: 'invalid_credentials' });
      return errorResponse('Invalid credentials', 401);
    }

    const token = await createSessionToken(env.SESSION_SECRET);
    log(200);
    return jsonResponse({ authenticated: true }, 200, {
      'set-cookie': createSessionCookie(token),
    });
  } catch (error) {
    return handleRouteError(LOGIN_EVENT, request, error, {
      fields: { ...baseFields, reason: 'unexpected_error' },
    });
  }
}
