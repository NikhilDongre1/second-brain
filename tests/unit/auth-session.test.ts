import { describe, expect, it } from 'vitest';

import {
  clearSessionCookie,
  createSessionCookie,
  getCookie,
  SESSION_COOKIE_NAME,
} from '@/auth/cookies';
import { createSessionToken, verifySessionToken } from '@/auth/session';
import { config } from '@/lib/config';

const SECRET = 'test-session-secret-with-at-least-32-characters';

describe('session tokens', () => {
  it('creates and verifies an owner session', async () => {
    const token = await createSessionToken(SECRET);

    await expect(verifySessionToken(token, SECRET)).resolves.toEqual({ subject: 'owner' });
  });

  it('rejects a tampered token', async () => {
    const token = await createSessionToken(SECRET);
    const [header, payload, signature] = token.split('.');

    if (!header || !payload || !signature) {
      throw new Error('Expected a three-part token');
    }

    const tamperedSignature = `${signature[0] === 'A' ? 'B' : 'A'}${signature.slice(1)}`;
    const tampered = `${header}.${payload}.${tamperedSignature}`;

    await expect(verifySessionToken(tampered, SECRET)).resolves.toBeNull();
  });

  it('rejects a token signed with another secret', async () => {
    const token = await createSessionToken(SECRET);

    await expect(verifySessionToken(token, `${SECRET}different`)).resolves.toBeNull();
  });

  it('rejects an expired token', async () => {
    const expiredAt = new Date(Date.now() - (config.auth.sessionTtlSeconds + 60) * 1000);
    const token = await createSessionToken(SECRET, expiredAt);

    await expect(verifySessionToken(token, SECRET)).resolves.toBeNull();
  });
});

describe('session cookies', () => {
  it('sets a secure httpOnly same-site cookie', () => {
    const cookie = createSessionCookie('token-value');

    expect(cookie).toContain(`${SESSION_COOKIE_NAME}=token-value`);
    expect(cookie).toContain('Path=/');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
    expect(cookie).toContain('Secure');
    expect(cookie).toContain(`Max-Age=${config.auth.sessionTtlSeconds}`);
  });

  it('clears the cookie immediately', () => {
    const cookie = clearSessionCookie();

    expect(cookie).toContain(`${SESSION_COOKIE_NAME}=;`);
    expect(cookie).toContain('Max-Age=0');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Secure');
  });

  it('reads and decodes a cookie from the request', () => {
    const request = new Request('http://localhost', {
      headers: {
        cookie: `other=1; ${SESSION_COOKIE_NAME}=${encodeURIComponent('token value')}; third=3`,
      },
    });

    expect(getCookie(request, SESSION_COOKIE_NAME)).toBe('token value');
    expect(getCookie(request, 'missing')).toBeNull();
    expect(getCookie(new Request('http://localhost'), SESSION_COOKIE_NAME)).toBeNull();
  });
});
