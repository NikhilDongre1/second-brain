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

import { checkLoginRateLimit, checkPublicAskRateLimit } from '@/lib/rate-limit';

const { maxAttempts, windowSeconds } = config.auth.loginRateLimit;
const { perKey, perIp, daily } = config.publicApi.rateLimit;
const identifier = '203.0.113.10';
const API_KEY_ID = 'key-id';
const NOW = new Date('2026-01-01T12:00:00.000Z');

function mockPublicCounts(counts: { key?: number; ip?: number; daily?: number }): void {
  incrMock.mockImplementation(async (key: string) => {
    if (key.startsWith('api:ask:key:')) {
      return counts.key ?? 1;
    }

    if (key.startsWith('api:ask:ip:')) {
      return counts.ip ?? 1;
    }

    return counts.daily ?? 1;
  });
}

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

describe('checkPublicAskRateLimit', () => {
  it('counts key, IP, and daily requests', async () => {
    mockPublicCounts({});

    await expect(
      checkPublicAskRateLimit({ apiKeyId: API_KEY_ID, ip: identifier, now: NOW }),
    ).resolves.toEqual({ allowed: true, retryAfterSeconds: 0, reason: null });

    expect(incrMock).toHaveBeenCalledWith(`api:ask:key:${API_KEY_ID}`);
    expect(incrMock).toHaveBeenCalledWith(`api:ask:ip:${identifier}`);
    expect(incrMock).toHaveBeenCalledWith('api:ask:daily:2026-01-01');
    expect(expireMock).toHaveBeenCalledWith(`api:ask:key:${API_KEY_ID}`, perKey.windowSeconds);
    expect(expireMock).toHaveBeenCalledWith(`api:ask:ip:${identifier}`, perIp.windowSeconds);
    expect(expireMock).toHaveBeenCalledWith('api:ask:daily:2026-01-01', 43_200);
  });

  it('allows the key limit boundary and blocks the next request', async () => {
    mockPublicCounts({ key: perKey.maxRequests });
    await expect(
      checkPublicAskRateLimit({ apiKeyId: API_KEY_ID, ip: identifier, now: NOW }),
    ).resolves.toMatchObject({ allowed: true });

    mockPublicCounts({ key: perKey.maxRequests + 1 });
    await expect(
      checkPublicAskRateLimit({ apiKeyId: API_KEY_ID, ip: identifier, now: NOW }),
    ).resolves.toEqual({
      allowed: false,
      retryAfterSeconds: perKey.windowSeconds,
      reason: 'key',
    });
  });

  it('blocks requests over the per-IP limit', async () => {
    mockPublicCounts({ ip: perIp.maxRequests + 1 });

    await expect(
      checkPublicAskRateLimit({ apiKeyId: API_KEY_ID, ip: identifier, now: NOW }),
    ).resolves.toEqual({
      allowed: false,
      retryAfterSeconds: perIp.windowSeconds,
      reason: 'ip',
    });
  });

  it('blocks requests over the global daily limit', async () => {
    mockPublicCounts({ daily: daily.maxRequests + 1 });

    await expect(
      checkPublicAskRateLimit({ apiKeyId: API_KEY_ID, ip: identifier, now: NOW }),
    ).resolves.toEqual({
      allowed: false,
      retryAfterSeconds: 43_200,
      reason: 'daily',
    });
  });
});
