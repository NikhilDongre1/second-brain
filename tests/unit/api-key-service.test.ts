import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/db/api-keys', () => ({
  createApiKey: vi.fn(),
  listApiKeys: vi.fn(),
  revokeApiKey: vi.fn(),
  findActiveApiKeyByHash: vi.fn(),
  touchApiKey: vi.fn(),
}));

import { createOwnerApiKey, listOwnerApiKeys, revokeOwnerApiKey } from '@/auth/api-key-service';
import { hashApiKey } from '@/auth/api-key';
import { createApiKey as insertApiKey, listApiKeys, revokeApiKey } from '@/db/api-keys';

import { API_KEY_ID, makeApiKey } from '../helpers/api-key';

const insert = vi.mocked(insertApiKey);
const list = vi.mocked(listApiKeys);
const revoke = vi.mocked(revokeApiKey);

beforeEach(() => {
  vi.resetAllMocks();
});

describe('createOwnerApiKey', () => {
  it('stores only a hash and returns the plaintext key once', async () => {
    insert.mockImplementation(async (input) =>
      makeApiKey({ name: input.name, keyHash: input.keyHash, scope: input.scope }),
    );

    const created = await createOwnerApiKey({ name: ' Portfolio ' });
    const stored = insert.mock.calls[0]?.[0];

    if (!stored) {
      throw new Error('Expected a stored key');
    }

    expect(created.key).toMatch(/^sb_ask_/);
    expect(stored.name).toBe('Portfolio');
    expect(stored.scope).toBe('ask');
    expect(stored.keyHash).toBe(hashApiKey(created.key));
    expect(stored.keyHash).not.toBe(created.key);
    expect(created.apiKey).not.toHaveProperty('keyHash');
  });

  it('rejects an empty name before writing', async () => {
    await expect(createOwnerApiKey({ name: '   ' })).rejects.toThrow();
    expect(insert).not.toHaveBeenCalled();
  });
});

describe('listOwnerApiKeys', () => {
  it('never returns key hashes', async () => {
    list.mockResolvedValue([makeApiKey({ keyHash: 'secret-key-hash' })]);

    const keys = await listOwnerApiKeys();

    expect(keys[0]).not.toHaveProperty('keyHash');
    expect(JSON.stringify(keys)).not.toContain('secret-key-hash');
  });
});

describe('revokeOwnerApiKey', () => {
  it('revokes a key and returns safe metadata', async () => {
    const revokedAt = new Date();
    revoke.mockResolvedValue(makeApiKey({ revokedAt }));

    const revoked = await revokeOwnerApiKey(API_KEY_ID);

    expect(revoked?.revokedAt).toBe(revokedAt);
    expect(revoked).not.toHaveProperty('keyHash');
    expect(JSON.stringify(revoked)).not.toContain('a'.repeat(64));
  });

  it('returns null for a missing key', async () => {
    revoke.mockResolvedValue(null);

    await expect(revokeOwnerApiKey(API_KEY_ID)).resolves.toBeNull();
  });

  it('rejects an invalid id', async () => {
    await expect(revokeOwnerApiKey('not-a-uuid')).rejects.toThrow();
    expect(revoke).not.toHaveBeenCalled();
  });
});
