import { afterEach, describe, expect, it, vi } from 'vitest';

import { hashIp, logError, logInfo, logWarn, newRequestId, requestLogFields } from '@/lib/logger';

const IP_HASH_SECRET = 'test-session-secret-with-at-least-32-characters';

function lastLine(spy: ReturnType<typeof vi.spyOn>): Record<string, unknown> {
  const call = spy.mock.calls.at(-1)?.[0];

  if (typeof call !== 'string') {
    throw new Error('Expected a structured log line');
  }

  return JSON.parse(call) as Record<string, unknown>;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('logger', () => {
  it('writes structured info, warning, and error lines', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});

    logInfo('api.test', { requestId: 'request-1', status: 200 });
    logWarn('api.test', { status: 429, reason: 'rate_limited' });
    logError('api.test', new Error('private detail'), { status: 500 });

    expect(lastLine(info)).toMatchObject({
      level: 'info',
      event: 'api.test',
      requestId: 'request-1',
      status: 200,
    });
    expect(lastLine(warn)).toMatchObject({
      level: 'warn',
      event: 'api.test',
      status: 429,
      reason: 'rate_limited',
    });
    expect(lastLine(error)).toMatchObject({
      level: 'error',
      event: 'api.test',
      status: 500,
      errorName: 'Error',
    });
    expect(JSON.stringify(error.mock.calls)).not.toContain('private detail');
  });

  it('logs only safe error metadata', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const failure = Object.assign(new Error('api_key=secret'), {
      code: 'timeout',
      status: 504,
    });

    logError('api.test', failure);

    expect(lastLine(error)).toMatchObject({
      event: 'api.test',
      errorName: 'Error',
      errorCode: 'timeout',
      errorStatus: 504,
    });
    expect(JSON.stringify(error.mock.calls)).not.toContain('api_key=secret');
  });

  it('hashes IPs consistently without exposing the raw value', () => {
    const first = hashIp('203.0.113.10', IP_HASH_SECRET);
    const second = hashIp('203.0.113.10', IP_HASH_SECRET);
    const other = hashIp('203.0.113.11', IP_HASH_SECRET);

    expect(first).toBe(second);
    expect(first).toMatch(/^[a-f0-9]{16}$/);
    expect(first).not.toBe(other);
    expect(first).not.toContain('203.0.113.10');
  });

  it('generates request ids and request fields', () => {
    expect(newRequestId()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );

    const request = new Request('http://localhost/api/v1/ask?x=1', { method: 'POST' });

    expect(requestLogFields(request)).toEqual({ method: 'POST', path: '/api/v1/ask' });
  });
});
