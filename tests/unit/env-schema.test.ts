import { describe, expect, it } from 'vitest';

import { parseMigrationEnv, parseRuntimeEnv } from '@/lib/env-schema';

const DATABASE_URL = 'postgresql://user:password@localhost:5432/second_brain';
const OWNER_PASSWORD_HASH = 'scrypt$c2FsdA$aGFzaA';
const SESSION_SECRET = 'a'.repeat(32);
const UPSTASH_REDIS_REST_URL = 'https://example.upstash.io';
const UPSTASH_REDIS_REST_TOKEN = 'token';

const authEnv = {
  OWNER_PASSWORD_HASH,
  SESSION_SECRET,
  UPSTASH_REDIS_REST_URL,
  UPSTASH_REDIS_REST_TOKEN,
};

const runtimeEnv = { DATABASE_URL, ...authEnv };

describe('parseRuntimeEnv', () => {
  it('defaults NODE_ENV to development', () => {
    expect(parseRuntimeEnv(runtimeEnv)).toEqual({
      NODE_ENV: 'development',
      ...runtimeEnv,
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
