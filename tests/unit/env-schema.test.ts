import { describe, expect, it } from 'vitest';

import { parseMigrationEnv, parseRuntimeEnv } from '@/lib/env-schema';

const DATABASE_URL = 'postgresql://user:password@localhost:5432/second_brain';
const OWNER_PASSWORD_HASH = 'scrypt:c2FsdA:aGFzaA';
const SESSION_SECRET = 'a'.repeat(32);
const UPSTASH_REDIS_REST_URL = 'https://example.upstash.io';
const UPSTASH_REDIS_REST_TOKEN = 'token';
const LLM_API_KEY = 'test-llm-key';
const LLM_MODEL = 'gemini-test';
const ALLOWED_ORIGINS = 'https://portfolio.example,https://www.portfolio.example';

const authEnv = {
  OWNER_PASSWORD_HASH,
  SESSION_SECRET,
  UPSTASH_REDIS_REST_URL,
  UPSTASH_REDIS_REST_TOKEN,
};

const llmEnv = {
  LLM_PROVIDER: 'gemini' as const,
  LLM_API_KEY,
  LLM_MODEL,
};

const runtimeEnv = { DATABASE_URL, ...authEnv, ...llmEnv, ALLOWED_ORIGINS };

describe('parseRuntimeEnv', () => {
  it('defaults NODE_ENV to development', () => {
    expect(parseRuntimeEnv(runtimeEnv)).toEqual({
      NODE_ENV: 'development',
      ...runtimeEnv,
    });
  });

  it('defaults ALLOWED_ORIGINS to empty', () => {
    const withoutOrigins = {
      DATABASE_URL,
      ...authEnv,
      ...llmEnv,
    };

    expect(parseRuntimeEnv(withoutOrigins).ALLOWED_ORIGINS).toBe('');
  });

  it('defaults LLM_PROVIDER to gemini', () => {
    const withoutProvider = {
      DATABASE_URL,
      ...authEnv,
      LLM_API_KEY,
      LLM_MODEL,
      ALLOWED_ORIGINS,
    };

    expect(parseRuntimeEnv(withoutProvider)).toEqual({
      NODE_ENV: 'development',
      ...withoutProvider,
      LLM_PROVIDER: 'gemini',
    });
  });

  it('accepts a production environment', () => {
    expect(parseRuntimeEnv({ NODE_ENV: 'production', ...runtimeEnv })).toEqual({
      NODE_ENV: 'production',
      ...runtimeEnv,
    });
  });

  it('rejects a missing database URL', () => {
    expect(() => parseRuntimeEnv({})).toThrow(/DATABASE_URL/);
  });

  it('rejects a malformed database URL', () => {
    expect(() => parseRuntimeEnv({ ...runtimeEnv, DATABASE_URL: 'not-a-url' })).toThrow(
      /DATABASE_URL/,
    );
  });

  it('rejects an unknown NODE_ENV', () => {
    expect(() => parseRuntimeEnv({ ...runtimeEnv, NODE_ENV: 'staging' })).toThrow(/NODE_ENV/);
  });

  it('requires the auth configuration', () => {
    expect(() => parseRuntimeEnv({ DATABASE_URL })).toThrow(/OWNER_PASSWORD_HASH/);
  });

  it('requires the LLM configuration', () => {
    expect(() => parseRuntimeEnv({ DATABASE_URL, ...authEnv, LLM_MODEL })).toThrow(/LLM_API_KEY/);
    expect(() => parseRuntimeEnv({ DATABASE_URL, ...authEnv, LLM_API_KEY })).toThrow(/LLM_MODEL/);
  });

  it('rejects an unknown LLM provider', () => {
    expect(() => parseRuntimeEnv({ ...runtimeEnv, LLM_PROVIDER: 'openai' })).toThrow(
      /LLM_PROVIDER/,
    );
  });

  it('rejects a short session secret', () => {
    expect(() => parseRuntimeEnv({ ...runtimeEnv, SESSION_SECRET: 'short' })).toThrow(
      /SESSION_SECRET/,
    );
  });

  it('rejects a malformed password hash', () => {
    expect(() =>
      parseRuntimeEnv({ ...runtimeEnv, OWNER_PASSWORD_HASH: 'plain-text-password' }),
    ).toThrow(/OWNER_PASSWORD_HASH/);
  });

  it('rejects a malformed Upstash URL', () => {
    expect(() => parseRuntimeEnv({ ...runtimeEnv, UPSTASH_REDIS_REST_URL: 'not-a-url' })).toThrow(
      /UPSTASH_REDIS_REST_URL/,
    );
  });
});

describe('parseMigrationEnv', () => {
  it('accepts a direct database URL', () => {
    expect(parseMigrationEnv({ DATABASE_URL_UNPOOLED: DATABASE_URL })).toEqual({
      DATABASE_URL_UNPOOLED: DATABASE_URL,
    });
  });

  it('rejects a missing direct database URL', () => {
    expect(() => parseMigrationEnv({})).toThrow(/DATABASE_URL_UNPOOLED/);
  });
});
