import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiError, apiRequest, describeApiError } from '@/lib/api-client';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('apiRequest', () => {
  it('returns a JSON response', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiRequest<{ ok: boolean }>('/api/v1/example')).resolves.toEqual({ ok: true });

    const [path, init] = fetchMock.mock.calls[0] ?? [];
    expect(path).toBe('/api/v1/example');
    expect(init?.credentials).toBe('same-origin');
    expect(init?.cache).toBe('no-store');
  });

  it('serializes JSON bodies', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({}));
    vi.stubGlobal('fetch', fetchMock);

    await apiRequest('/api/v1/example', { method: 'POST', body: { name: 'Portfolio' } });

    const [, init] = fetchMock.mock.calls[0] ?? [];
    const headers = new Headers(init?.headers);
    expect(headers.get('content-type')).toBe('application/json');
    expect(init?.body).toBe(JSON.stringify({ name: 'Portfolio' }));
  });

  it('leaves FormData content type to the browser', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({}));
    vi.stubGlobal('fetch', fetchMock);

    const form = new FormData();
    form.append('file', 'hello');
    await apiRequest('/api/v1/documents', { method: 'POST', body: form });

    const [, init] = fetchMock.mock.calls[0] ?? [];
    const headers = new Headers(init?.headers);
    expect(headers.has('content-type')).toBe(false);
    expect(init?.body).toBe(form);
  });

  it('throws a clean API error', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(Response.json({ error: 'Not found' }, { status: 404 })),
    );

    await expect(
      apiRequest('/api/v1/missing', { redirectOnUnauthorized: false }),
    ).rejects.toMatchObject({
      name: 'ApiError',
      status: 404,
      message: 'Not found',
    });
  });

  it('reads retry-after on rate limits', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(
          Response.json(
            { error: 'Too many requests' },
            { status: 429, headers: { 'retry-after': '42' } },
          ),
        ),
    );

    await expect(
      apiRequest('/api/v1/ask', { redirectOnUnauthorized: false }),
    ).rejects.toMatchObject({
      status: 429,
      retryAfterSeconds: 42,
    });
  });

  it('wraps network failures', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockRejectedValue(new TypeError('offline')));

    await expect(apiRequest('/api/v1/health')).rejects.toMatchObject({
      name: 'ApiError',
      status: 0,
      message: 'Could not reach the server. Check your connection and try again.',
    });
  });
});

describe('describeApiError', () => {
  it('keeps friendly API messages', () => {
    expect(describeApiError(new ApiError('Invalid file', 400))).toBe('Invalid file');
  });

  it('hides internal server errors', () => {
    expect(describeApiError(new ApiError('Internal server error', 500))).toBe(
      'Something went wrong. Try again.',
    );
  });

  it('handles unknown failures', () => {
    expect(describeApiError(new Error('boom'))).toBe('Something went wrong. Try again.');
  });
});
