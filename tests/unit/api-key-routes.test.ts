import { beforeEach, describe, expect, it, vi } from 'vitest';

const { testEnv } = vi.hoisted(() => ({
  testEnv: { SESSION_SECRET: 'test-session-secret-with-at-least-32-characters' },
}));

vi.mock('@/lib/env', () => ({ env: testEnv }));
vi.mock('@/db/api-keys', () => ({
  createApiKey: vi.fn(),
  listApiKeys: vi.fn(),
  revokeApiKey: vi.fn(),
  findActiveApiKeyByHash: vi.fn(),
  touchApiKey: vi.fn(),
}));

import { DELETE as deleteKey } from '@/app/api/v1/api-keys/[id]/route';
import { GET as listKeys, POST as createKey } from '@/app/api/v1/api-keys/route';
import { hashApiKey } from '@/auth/api-key';
import { createSessionToken } from '@/auth/session';
import { createApiKey as insertApiKey, listApiKeys, revokeApiKey } from '@/db/api-keys';

import { API_KEY_ID, makeApiKey } from '../helpers/api-key';

const insert = vi.mocked(insertApiKey);
const list = vi.mocked(listApiKeys);
const revoke = vi.mocked(revokeApiKey);

const API_KEYS_URL = 'http://localhost/api/v1/api-keys';

interface CreatedBody {
  apiKey: Record<string, unknown>;
  key: string;
}

interface ListedBody {
  items: Array<Record<string, unknown>>;
}

interface RevokedBody {
  apiKey: Record<string, unknown>;
}

async function ownerRequest(url: string, init: RequestInit = {}): Promise<Request> {
  const token = await createSessionToken(testEnv.SESSION_SECRET);
  const headers = new Headers(init.headers);
  headers.set('cookie', `owner_session=${encodeURIComponent(token)}`);

  return new Request(url, { ...init, headers });
}

function deleteContext(id: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id }) };
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe('API key owner routes', () => {
  it('rejects unauthenticated creation', async () => {
    const response = await createKey(
      new Request(API_KEYS_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'Portfolio' }),
      }),
    );

    expect(response.status).toBe(401);
    expect(insert).not.toHaveBeenCalled();
  });

  it('creates a key and returns the plaintext exactly once', async () => {
    insert.mockImplementation(async (input) =>
      makeApiKey({ name: input.name, keyHash: input.keyHash, scope: input.scope }),
    );

    const response = await createKey(
      await ownerRequest(API_KEYS_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'Portfolio' }),
      }),
    );
    const body = (await response.json()) as CreatedBody;
    const stored = insert.mock.calls[0]?.[0];

    if (!stored) {
      throw new Error('Expected a stored key');
    }

    expect(response.status).toBe(201);
    expect(body.key).toMatch(/^sb_ask_/);
    expect(body.apiKey).toMatchObject({ name: 'Portfolio', scope: 'ask' });
    expect(body.apiKey).not.toHaveProperty('keyHash');
    expect(JSON.stringify(body)).not.toContain('keyHash');
    expect(stored.keyHash).toBe(hashApiKey(body.key));
    expect(stored.keyHash).not.toBe(body.key);
  });

  it('rejects invalid creation input', async () => {
    const response = await createKey(
      await ownerRequest(API_KEYS_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: '' }),
      }),
    );

    expect(response.status).toBe(400);
    expect(insert).not.toHaveBeenCalled();
  });

  it('lists keys without hashes for the owner', async () => {
    list.mockResolvedValue([makeApiKey({ keyHash: 'secret-key-hash' })]);

    const response = await listKeys(await ownerRequest(API_KEYS_URL));
    const body = (await response.json()) as ListedBody;

    expect(response.status).toBe(200);
    expect(body.items).toHaveLength(1);
    expect(body.items[0]).not.toHaveProperty('keyHash');
    expect(JSON.stringify(body)).not.toContain('secret-key-hash');
  });

  it('rejects unauthenticated listing', async () => {
    const response = await listKeys(new Request(API_KEYS_URL));

    expect(response.status).toBe(401);
    expect(list).not.toHaveBeenCalled();
  });

  it('revokes a key for the owner without returning its hash', async () => {
    revoke.mockResolvedValue(makeApiKey({ revokedAt: new Date() }));

    const response = await deleteKey(
      await ownerRequest(`${API_KEYS_URL}/${API_KEY_ID}`, { method: 'DELETE' }),
      deleteContext(API_KEY_ID),
    );
    const body = (await response.json()) as RevokedBody;

    expect(response.status).toBe(200);
    expect(body.apiKey).not.toHaveProperty('keyHash');
    expect(JSON.stringify(body)).not.toContain('a'.repeat(64));
  });

  it('returns 404 when revoking a missing key', async () => {
    revoke.mockResolvedValue(null);

    const response = await deleteKey(
      await ownerRequest(`${API_KEYS_URL}/${API_KEY_ID}`, { method: 'DELETE' }),
      deleteContext(API_KEY_ID),
    );

    expect(response.status).toBe(404);
  });

  it('rejects an invalid key id before writing', async () => {
    const response = await deleteKey(
      await ownerRequest(`${API_KEYS_URL}/not-a-uuid`, { method: 'DELETE' }),
      deleteContext('not-a-uuid'),
    );

    expect(response.status).toBe(400);
    expect(revoke).not.toHaveBeenCalled();
  });

  it('rejects unauthenticated revocation', async () => {
    const response = await deleteKey(
      new Request(`${API_KEYS_URL}/${API_KEY_ID}`, { method: 'DELETE' }),
      deleteContext(API_KEY_ID),
    );

    expect(response.status).toBe(401);
    expect(revoke).not.toHaveBeenCalled();
  });
});
