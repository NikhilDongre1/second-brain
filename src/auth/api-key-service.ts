import { z } from 'zod';

import { createApiKey as insertApiKey, listApiKeys, revokeApiKey } from '@/db/api-keys';
import type { ApiKey } from '@/db/schema';

import { generateApiKey } from './api-key';

export const createApiKeySchema = z.object({
  name: z.string().trim().min(1).max(100),
});

export type CreateApiKeyInput = z.input<typeof createApiKeySchema>;

export type SafeApiKey = Pick<
  ApiKey,
  'id' | 'name' | 'scope' | 'createdAt' | 'lastUsedAt' | 'revokedAt'
>;

export interface CreatedApiKey {
  apiKey: SafeApiKey;
  key: string;
}

function toSafeApiKey(apiKey: ApiKey): SafeApiKey {
  return {
    id: apiKey.id,
    name: apiKey.name,
    scope: apiKey.scope,
    createdAt: apiKey.createdAt,
    lastUsedAt: apiKey.lastUsedAt,
    revokedAt: apiKey.revokedAt,
  };
}

export async function createOwnerApiKey(input: CreateApiKeyInput): Promise<CreatedApiKey> {
  const { name } = createApiKeySchema.parse(input);
  const generated = generateApiKey();
  const apiKey = await insertApiKey({
    name,
    keyHash: generated.hash,
    scope: 'ask',
  });

  return { apiKey: toSafeApiKey(apiKey), key: generated.key };
}

export async function listOwnerApiKeys(): Promise<SafeApiKey[]> {
  const keys = await listApiKeys();
  return keys.map(toSafeApiKey);
}

export async function revokeOwnerApiKey(idInput: string): Promise<SafeApiKey | null> {
  const id = z.uuid().parse(idInput);
  const apiKey = await revokeApiKey(id);
  return apiKey ? toSafeApiKey(apiKey) : null;
}
