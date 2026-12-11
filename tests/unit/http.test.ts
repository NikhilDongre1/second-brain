import { afterEach, describe, expect, it, vi } from 'vitest';

import { errorResponse, handleRouteError, jsonResponse } from '@/lib/http';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('jsonResponse', () => {
  it('returns JSON without caching', async () => {
    const response = jsonResponse({ ok: true }, 201);

    expect(response.status).toBe(201);
    expect(response.headers.get('cache-control')).toBe('no-store');
    await expect(response.json()).resolves.toEqual({ ok: true });
  });
});

describe('errorResponse', () => {
  it('uses one error shape', async () => {
    const response = errorResponse('Not found', 404);

    expect(response.status).toBe(404);
    expect(response.headers.get('cache-control')).toBe('no-store');
    await expect(response.json()).resolves.toEqual({ error: 'Not found' });
  });
});

describe('handleRouteError', () => {
  it('returns a clean 500 and logs safe fields', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const request = new Request('http://localhost/api/v1/facts', { method: 'GET' });

    const response = handleRouteError('api.facts.list', request, new Error('password=secret'), {
      headers: { 'x-test': 'yes' },
    });

    expect(response.status).toBe(500);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('x-test')).toBe('yes');
    await expect(response.json()).resolves.toEqual({ error: 'Internal server error' });

    const line = consoleError.mock.calls.at(-1)?.[0];
    expect(typeof line).toBe('string');

    if (typeof line !== 'string') {
      throw new Error('Expected a structured log line');
    }

    const record = JSON.parse(line) as Record<string, unknown>;
    expect(record).toMatchObject({
      level: 'error',
      event: 'api.facts.list',
      method: 'GET',
      path: '/api/v1/facts',
      status: 500,
      errorName: 'Error',
    });
    expect(line).not.toContain('password=secret');
  });
});
