import 'dotenv/config';

import { randomUUID } from 'node:crypto';

import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { ApiKey, NewApiKey } from '@/db/schema';

import { databaseAvailable } from '../helpers/database';

const name = `test-${randomUUID()}`;

let repository!: typeof import('@/db/api-keys');
let database!: (typeof import('@/db/client'))['db'];
let apiKeysTable!: (typeof import('@/db/schema'))['apiKeys'];

async function create(overrides: Partial<NewApiKey> = {}): Promise<ApiKey> {
  return repository.createApiKey({
    name,
    keyHash: randomUUID(),
    scope: 'ask',
    ...overrides,
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe.skipIf(!databaseAvailable)('API key repository', () => {
  beforeAll(async () => {
    const [clientModule, repositoryModule, schemaModule] = await Promise.all([
      import('@/db/client'),
      import('@/db/api-keys'),
      import('@/db/schema'),
    ]);

    database = clientModule.db;
    repository = repositoryModule;
    apiKeysTable = schemaModule.apiKeys;
  });

  afterAll(async () => {
    await database.delete(apiKeysTable).where(eq(apiKeysTable.name, name));
  });

  it('creates a key with safe defaults', async () => {
    const apiKey = await create();

    expect(apiKey.id).toEqual(expect.any(String));
    expect(apiKey.name).toBe(name);
    expect(apiKey.scope).toBe('ask');
    expect(apiKey.createdAt).toBeInstanceOf(Date);
    expect(apiKey.lastUsedAt).toBeNull();
    expect(apiKey.revokedAt).toBeNull();
  });

  it('finds an active key by hash and scope', async () => {
    const apiKey = await create();

    await expect(repository.findActiveApiKeyByHash(apiKey.keyHash, 'ask')).resolves.toEqual(apiKey);
    await expect(repository.findActiveApiKeyByHash(randomUUID(), 'ask')).resolves.toBeNull();
  });

  it('rejects revoked keys', async () => {
    const apiKey = await create();
    const revoked = await repository.revokeApiKey(apiKey.id);

    expect(revoked?.revokedAt).toBeInstanceOf(Date);
    await expect(repository.findActiveApiKeyByHash(apiKey.keyHash, 'ask')).resolves.toBeNull();
    await expect(repository.revokeApiKey(randomUUID())).resolves.toBeNull();
  });

  it('touches last_used_at', async () => {
    const apiKey = await create();
    await sleep(10);

    await repository.touchApiKey(apiKey.id);

    const found = await repository.findActiveApiKeyByHash(apiKey.keyHash, 'ask');
    expect(found?.lastUsedAt).toBeInstanceOf(Date);
  });

  it('lists keys newest first without hiding revoked rows', async () => {
    const first = await create();
    await sleep(10);
    const second = await create();
    await repository.revokeApiKey(first.id);

    const keys = await repository.listApiKeys();
    const ids = keys.map((apiKey) => apiKey.id);

    expect(ids).toContain(first.id);
    expect(ids).toContain(second.id);
    expect(ids.indexOf(second.id)).toBeLessThan(ids.indexOf(first.id));
  });

  it('enforces unique key hashes', async () => {
    const keyHash = randomUUID();
    await create({ keyHash });

    await expect(create({ keyHash })).rejects.toThrow();
  });
});
