import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/v1/health/route';
import { pingDatabase } from '@/db/health';

vi.mock('@/db/health', () => ({
  pingDatabase: vi.fn(),
}));

const ping = vi.mocked(pingDatabase);

describe('GET /api/v1/health', () => {
  beforeEach(() => {
    ping.mockReset();
  });

  it('returns ok when the database responds', async () => {
    ping.mockResolvedValue(undefined);

    const response = await GET();

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      status: 'ok',
      checks: { database: 'ok' },
    });
  });

  it('returns 503 without leaking error details when the database fails', async () => {
    ping.mockRejectedValue(new Error('password authentication failed for user'));

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body).toEqual({
      error: 'Database unavailable',
      status: 'error',
      checks: { database: 'down' },
    });
    expect(JSON.stringify(body)).not.toContain('password authentication failed');
  });
});
