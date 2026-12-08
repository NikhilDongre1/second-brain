import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/db/api-keys', () => ({
  findActiveApiKeyByHash: vi.fn(),
  touchApiKey: vi.fn(),
}));

import {
  API_KEY_PREFIX,
  extractBearerToken,
  generateApiKey,
  hashApiKey,
  requireApiKey,
} from '@/auth/api-key';
import { findActiveApiKeyByHash, touchApiKey } from '@/db/api-keys';

import { API_KEY_ID, makeApiKey } from '../helpers/api-key';

const findActiveKey = vi.mocked(findActiveApiKeyByHash);
const touch = vi.mocked(touchApiKey);

function requestWith(authorization?: string): Request {
  return new Request('http://localhost', {
    headers: authorization ? { authorization } : undefined,
  });
}

async function expectUnauthorized(request: Request): Promise<void> {
  const result = await requireApiKey('ask')(request);

  if (result.authorized) {
    throw new Error('Expected unauthorized');
  }

  expect(result.response.status).toBe(401);
  await expect(result.response.json()).resolves.toEqual({ error: 'Unauthorized' });
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe('API key generation', () => {
  it('generates a prefixed random key and its hash', () => {
    const generated = generateApiKey();

    expect(generated.key).toMatch(new RegExp(`^${API_KEY_PREFIX}[A-Za-z0-9_-]{43}$`));
    expect(generated.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(generated.hash).toBe(hashApiKey(generated.key));
    expect(generated.hash).not.toBe(generated.key);
  });

  it('generates a fresh key every time', () => {
    expect(generateApiKey().key).not.toBe(generateApiKey().key);
  });
});

describe('extractBearerToken', () => {
  it('reads a bearer token case-insensitively', () => {
    expect(extractBearerToken(requestWith('Bearer token-value'))).toBe('token-value');
    expect(extractBearerToken(requestWith('bearer token-value'))).toBe('token-value');
  });

  it('rejects missing or malformed authorization headers', () => {
    expect(extractBearerToken(requestWith())).toBeNull();
    expect(extractBearerToken(requestWith('Basic token-value'))).toBeNull();
    expect(extractBearerToken(requestWith('Bearer'))).toBeNull();
    expect(extractBearerToken(requestWith('Bearer one two'))).toBeNull();
  });
});

describe('requireApiKey', () => {
  it('rejects a missing key without querying the database', async () => {
    await expectUnauthorized(requestWith());

    expect(findActiveKey).not.toHaveBeenCalled();
  });

  it('rejects a malformed key without querying the database', async () => {
    await expectUnauthorized(requestWith('Bearer not-an-api-key'));

    expect(findActiveKey).not.toHaveBeenCalled();
  });

  it('rejects an unknown, revoked, or out-of-scope key', async () => {
    const generated = generateApiKey();
    findActiveKey.mockResolvedValue(null);

    await expectUnauthorized(requestWith(`Bearer ${generated.key}`));

    expect(findActiveKey).toHaveBeenCalledWith(generated.hash, 'ask');
    expect(touch).not.toHaveBeenCalled();
  });

  it('accepts an active key and records its use', async () => {
    const generated = generateApiKey();
    const apiKey = makeApiKey({ keyHash: generated.hash });
    findActiveKey.mockResolvedValue(apiKey);
    touch.mockResolvedValue(undefined);

    const result = await requireApiKey('ask')(requestWith(`Bearer ${generated.key}`));

    expect(result).toEqual({
      authorized: true,
      apiKey: { id: API_KEY_ID, name: 'Portfolio', scope: 'ask' },
    });
    expect(touch).toHaveBeenCalledWith(API_KEY_ID);

    if (!result.authorized) {
      throw new Error('Expected authorized');
    }

    expect(result.apiKey).not.toHaveProperty('keyHash');
  });
});
