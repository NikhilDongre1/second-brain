import { describe, expect, it } from 'vitest';

import { parseMigrationEnv, parseRuntimeEnv } from '@/lib/env-schema';

const DATABASE_URL = 'postgresql://user:password@localhost:5432/second_brain';

describe('parseRuntimeEnv', () => {
  it('defaults NODE_ENV to development', () => {
    expect(parseRuntimeEnv({ DATABASE_URL })).toEqual({
      NODE_ENV: 'development',
      DATABASE_URL,
    });
  });

  it('accepts a production environment', () => {
    expect(parseRuntimeEnv({ NODE_ENV: 'production', DATABASE_URL })).toEqual({
      NODE_ENV: 'production',
      DATABASE_URL,
    });
  });

  it('rejects a missing database URL', () => {
    expect(() => parseRuntimeEnv({})).toThrow(/DATABASE_URL/);
  });

  it('rejects a malformed database URL', () => {
    expect(() => parseRuntimeEnv({ DATABASE_URL: 'not-a-url' })).toThrow(/DATABASE_URL/);
  });

  it('rejects an unknown NODE_ENV', () => {
    expect(() => parseRuntimeEnv({ NODE_ENV: 'staging', DATABASE_URL })).toThrow(/NODE_ENV/);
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
