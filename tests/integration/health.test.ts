import 'dotenv/config';

import { describe, expect, it } from 'vitest';

import { databaseAvailable } from '../helpers/database';

describe('GET /api/v1/health integration', () => {
  it.skipIf(!databaseAvailable)(
    'returns ok when the real database is reachable',
    async () => {
      const { GET } = await import('@/app/api/v1/health/route');

      const response = await GET();

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({
        status: 'ok',
        checks: { database: 'ok' },
      });
    },
    15_000,
  );
});
