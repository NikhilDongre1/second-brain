import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { hashPassword } from '@/auth/password';

const PASSWORD = 'correct horse battery staple';
const IP = '203.0.113.10';

const { env, checkLoginRateLimit } = vi.hoisted(() => ({
  env: {
    NODE_ENV: 'test',
    DATABASE_URL: 'postgresql://user:password@localhost:5432/second_brain',
    OWNER_PASSWORD_HASH: '',
    SESSION_SECRET: 'test-session-secret-with-at-least-32-characters',
    UPSTASH_REDIS_REST_URL: 'https://example.upstash.io',
    UPSTASH_REDIS_REST_TOKEN: 'token',
  },
  checkLoginRateLimit: vi.fn(),
}));

vi.mock('@/lib/env', () => ({ env }));
vi.mock('@/lib/rate-limit', () => ({ checkLoginRateLimit }));

import { GET as getSession } from '@/app/api/v1/auth/session/route';
import { POST as login } from '@/app/api/v1/auth/login/route';
import { POST as logout } from '@/app/api/v1/auth/logout/route';
import { SESSION_COOKIE_NAME } from '@/auth/cookies';
import { createSessionToken, verifySessionToken } from '@/auth/session';

function loginRequest(body: string, ip = IP): Request {
  return new Request('http://localhost/api/v1/auth/login', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-forwarded-for': ip,
    },
    body,
  });
}

beforeAll(async () => {
  env.OWNER_PASSWORD_HASH = await hashPassword(PASSWORD);
});

beforeEach(() => {
  checkLoginRateLimit.mockReset();
  checkLoginRateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 900 });
});

describe('POST /api/v1/auth/login', () => {
  it('rejects malformed JSON', async () => {
    const response = await login(loginRequest('{'));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: 'Invalid request' });
  });

  it('rejects a missing password', async () => {
    const response = await login(loginRequest(JSON.stringify({})));

    expect(response.status).toBe(400);
  });

  it('returns 429 when the login rate limit is exceeded', async () => {
    checkLoginRateLimit.mockResolvedValue({ allowed: false, retryAfterSeconds: 900 });

    const response = await login(loginRequest(JSON.stringify({ password: PASSWORD })));

    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBe('900');
    expect(response.headers.get('set-cookie')).toBeNull();
    expect(checkLoginRateLimit).toHaveBeenCalledWith(IP);
  });

  it('returns 503 when the rate limiter is unavailable', async () => {
    checkLoginRateLimit.mockRejectedValue(new Error('Redis unavailable'));

    const response = await login(loginRequest(JSON.stringify({ password: PASSWORD })));

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({ error: 'Login temporarily unavailable' });
  });

  it('rejects a wrong password without setting a cookie', async () => {
    const response = await login(loginRequest(JSON.stringify({ password: 'wrong password' })));

    expect(response.status).toBe(401);
    expect(response.headers.get('set-cookie')).toBeNull();
    await expect(response.json()).resolves.toEqual({ error: 'Invalid credentials' });
  });

  it('sets a signed owner cookie for the correct password', async () => {
    const response = await login(loginRequest(JSON.stringify({ password: PASSWORD })));
    const cookie = response.headers.get('set-cookie') ?? '';
    const match = cookie.match(new RegExp(`${SESSION_COOKIE_NAME}=([^;]+)`));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ authenticated: true });
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
    expect(cookie).toContain('Secure');

    if (!match?.[1]) {
      throw new Error('Missing session cookie');
    }

    const token = decodeURIComponent(match[1]);
    await expect(verifySessionToken(token, env.SESSION_SECRET)).resolves.toEqual({
      subject: 'owner',
    });
  });
});

describe('POST /api/v1/auth/logout', () => {
  it('clears the owner cookie', async () => {
    const response = await logout();
    const cookie = response.headers.get('set-cookie') ?? '';

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ authenticated: false });
    expect(cookie).toContain(`${SESSION_COOKIE_NAME}=;`);
    expect(cookie).toContain('Max-Age=0');
  });
});

describe('GET /api/v1/auth/session', () => {
  it('returns 401 without a session', async () => {
    const response = await getSession(new Request('http://localhost/api/v1/auth/session'));

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: 'Unauthorized' });
  });

  it('accepts a valid session cookie', async () => {
    const token = await createSessionToken(env.SESSION_SECRET);
    const response = await getSession(
      new Request('http://localhost/api/v1/auth/session', {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}` },
      }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ authenticated: true });
  });

  it('rejects an invalid session cookie', async () => {
    const response = await getSession(
      new Request('http://localhost/api/v1/auth/session', {
        headers: { cookie: `${SESSION_COOKIE_NAME}=not-a-token` },
      }),
    );

    expect(response.status).toBe(401);
  });
});
