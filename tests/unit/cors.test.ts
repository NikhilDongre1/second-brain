import { describe, expect, it, vi } from 'vitest';

const { env } = vi.hoisted(() => ({
  env: {
    ALLOWED_ORIGINS: 'https://portfolio.example, https://www.portfolio.example',
  },
}));

vi.mock('@/lib/env', () => ({ env }));

import { corsHeaders, preflightResponse, withCors } from '@/lib/cors';

function request(origin?: string): Request {
  const headers = new Headers();

  if (origin) {
    headers.set('origin', origin);
  }

  return new Request('http://localhost/api/v1/ask', { headers });
}

describe('corsHeaders', () => {
  it('allows a configured origin', () => {
    const headers = corsHeaders(request('https://portfolio.example'));

    expect(headers.get('access-control-allow-origin')).toBe('https://portfolio.example');
    expect(headers.get('access-control-allow-methods')).toBe('POST, OPTIONS');
    expect(headers.get('access-control-allow-headers')).toBe('authorization, content-type');
    expect(headers.get('access-control-expose-headers')).toBe('retry-after');
    expect(headers.get('vary')).toBe('Origin');
  });

  it('does not allow an unconfigured origin', () => {
    const headers = corsHeaders(request('https://evil.example'));

    expect(headers.get('access-control-allow-origin')).toBeNull();
    expect(headers.get('vary')).toBe('Origin');
  });

  it('does not add CORS headers without an origin', () => {
    expect(corsHeaders(request()).get('access-control-allow-origin')).toBeNull();
  });
});

describe('preflightResponse', () => {
  it('returns 204 with the allow-list headers', () => {
    const response = preflightResponse(request('https://www.portfolio.example'));

    expect(response.status).toBe(204);
    expect(response.headers.get('access-control-allow-origin')).toBe(
      'https://www.portfolio.example',
    );
  });
});

describe('withCors', () => {
  it('preserves the response status and existing headers', async () => {
    const response = withCors(
      request('https://portfolio.example'),
      Response.json({ error: 'Unauthorized' }, { status: 401, headers: { 'x-test': 'yes' } }),
    );

    expect(response.status).toBe(401);
    expect(response.headers.get('x-test')).toBe('yes');
    expect(response.headers.get('access-control-allow-origin')).toBe('https://portfolio.example');
    await expect(response.json()).resolves.toEqual({ error: 'Unauthorized' });
  });
});
