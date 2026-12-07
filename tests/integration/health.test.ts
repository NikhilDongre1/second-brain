import 'dotenv/config';

import dns from 'node:dns/promises';

import { describe, expect, it } from 'vitest';

const databaseUrl = process.env.DATABASE_URL;
const databaseHost = databaseUrl ? new URL(databaseUrl).hostname : null;
const databaseHostResolves =
  databaseHost === null
    ? false
    : await dns.lookup(databaseHost).then(
        () => true,
        () => false,
      );

if (databaseHost !== null && !databaseHostResolves) {
  console.warn(`Skipping database integration test: cannot resolve ${databaseHost}`);
}

describe('GET /api/v1/health integration', () => {
  it.skipIf(!databaseHostResolves)('returns ok when the real database is reachable', async () => {
    const { GET } = await import('@/app/api/v1/health/route');

    const response = await GET();

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      status: 'ok',
      checks: { database: 'ok' },
    });
  });
});
