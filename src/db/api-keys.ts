import { and, desc, eq, isNull } from 'drizzle-orm';

import { db } from './client';
import { apiKeys, type ApiKey, type ApiKeyScope, type NewApiKey } from './schema';

export async function createApiKey(input: NewApiKey): Promise<ApiKey> {
  const [apiKey] = await db.insert(apiKeys).values(input).returning();

  if (!apiKey) {
    throw new Error('API key insert returned no row');
  }

  return apiKey;
}

export async function listApiKeys(): Promise<ApiKey[]> {
  return db.select().from(apiKeys).orderBy(desc(apiKeys.createdAt), desc(apiKeys.id));
}

export async function findActiveApiKeyByHash(
  keyHash: string,
  scope: ApiKeyScope,
): Promise<ApiKey | null> {
  const [apiKey] = await db
    .select()
    .from(apiKeys)
    .where(and(eq(apiKeys.keyHash, keyHash), eq(apiKeys.scope, scope), isNull(apiKeys.revokedAt)))
    .limit(1);

  return apiKey ?? null;
}

export async function touchApiKey(id: string): Promise<void> {
  await db.update(apiKeys).set({ lastUsedAt: new Date() }).where(eq(apiKeys.id, id));
}

export async function revokeApiKey(id: string): Promise<ApiKey | null> {
  const [apiKey] = await db
    .update(apiKeys)
    .set({ revokedAt: new Date() })
    .where(eq(apiKeys.id, id))
    .returning();

  return apiKey ?? null;
}
