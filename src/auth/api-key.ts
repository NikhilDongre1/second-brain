import { createHash, randomBytes } from 'node:crypto';

import { findActiveApiKeyByHash, touchApiKey } from '@/db/api-keys';
import type { ApiKeyScope } from '@/db/schema';

export const API_KEY_PREFIX = 'sb_ask_';

const API_KEY_BYTES = 32;
const API_KEY_PATTERN = /^sb_ask_[A-Za-z0-9_-]{43}$/;

export interface GeneratedApiKey {
  key: string;
  hash: string;
}

export interface AuthenticatedApiKey {
  id: string;
  name: string;
  scope: ApiKeyScope;
}

export type ApiKeyAuthorization =
  { authorized: true; apiKey: AuthenticatedApiKey } | { authorized: false; response: Response };

export function generateApiKey(): GeneratedApiKey {
  const key = `${API_KEY_PREFIX}${randomBytes(API_KEY_BYTES).toString('base64url')}`;

  return { key, hash: hashApiKey(key) };
}

// API keys are 256-bit random values, so a fast hash is sufficient.
export function hashApiKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}

export function extractBearerToken(request: Request): string | null {
  const header = request.headers.get('authorization');

  if (!header) {
    return null;
  }

  const match = header.match(/^Bearer\s+(\S+)$/i);
  return match?.[1] ?? null;
}

function unauthorized(): ApiKeyAuthorization {
  return {
    authorized: false,
    response: Response.json(
      { error: 'Unauthorized' },
      {
        status: 401,
        headers: {
          'cache-control': 'no-store',
          'www-authenticate': 'Bearer',
        },
      },
    ),
  };
}

export function requireApiKey(
  scope: ApiKeyScope,
): (request: Request) => Promise<ApiKeyAuthorization> {
  return async (request) => {
    const token = extractBearerToken(request);

    if (!token || !API_KEY_PATTERN.test(token)) {
      return unauthorized();
    }

    const apiKey = await findActiveApiKeyByHash(hashApiKey(token), scope);

    if (!apiKey) {
      return unauthorized();
    }

    await touchApiKey(apiKey.id);

    return {
      authorized: true,
      apiKey: { id: apiKey.id, name: apiKey.name, scope: apiKey.scope },
    };
  };
}
