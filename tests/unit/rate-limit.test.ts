import { beforeEach, describe, expect, it, vi } from 'vitest';

import { config } from '@/lib/config';

const { incrMock, expireMock } = vi.hoisted(() => ({
  incrMock: vi.fn(),
  expireMock: vi.fn(),
}));

vi.mock('@upstash/redis', () => ({
  Redis: class {
    incr = incrMock;
    expire = expireMock;
  },
}));

vi.mock('@/lib/env', () => ({
  env: {
    UPSTASH_REDIS_REST_URL: 'https://example.upstash.io',
    UPSTASH_REDIS_REST_TOKEN: 'token',
  },
}));

import { checkLoginRateLimit } from '@/lib/rate-limit';

const { maxAttempts, windowSeconds } = config.auth.loginRateLimit;
const identifier = '203.0.113.10';

beforeEach(() => {
  incrMock.mockReset();
  expireMock.mockReset();
  expireMock.mockResolvedValue(1);
});

describe('checkLoginRateLimit', () => {
  it('counts an attempt and sets an expiry on the first one', async () => {
    incrMock.mockResolvedValue(1);

    await expect(checkLoginRateLimit(identifier)).resolves.toEqual({
      allowed: true,
      retryAfterSeconds: windowSeconds,
    });

    expect(incrMock).toHaveBeenCalledWith(`auth:login:${identifier}`);
    expect(expireMock).toHaveBeenCalledWith(`auth:login:${identifier}`, windowSeconds);
  });

  it('allows the boundary attempt and blocks the next one', async () => {
    incrMock.mockResolvedValue(maxAttempts);
    await expect(checkLoginRateLimit(identifier)).resolves.toMatchObject({ allowed: true });

    incrMock.mockResolvedValue(maxAttempts + 1);
    await expect(checkLoginRateLimit(identifier)).resolves.toMatchObject({ allowed: false });

    expect(expireMock).not.toHaveBeenCalled();
  });
});
