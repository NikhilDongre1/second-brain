import type { ApiKey } from '@/db/schema';

export const API_KEY_ID = '44444444-4444-4444-8444-444444444444';

export function makeApiKey(overrides: Partial<ApiKey> = {}): ApiKey {
  return {
    id: API_KEY_ID,
    name: 'Portfolio',
    keyHash: 'a'.repeat(64),
    scope: 'ask',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    lastUsedAt: null,
    revokedAt: null,
    ...overrides,
  };
}
