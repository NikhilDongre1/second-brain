import { beforeEach, describe, expect, it, vi } from 'vitest';

const { testEnv, authorizeAsk, checkPublicAskRateLimit } = vi.hoisted(() => ({
  testEnv: {
    SESSION_SECRET: 'test-session-secret-with-at-least-32-characters',
    ALLOWED_ORIGINS: 'https://portfolio.example',
  },
  authorizeAsk: vi.fn(),
  checkPublicAskRateLimit: vi.fn(),
}));

vi.mock('@/lib/env', () => ({ env: testEnv }));
vi.mock('@/lib/rate-limit', () => ({ checkPublicAskRateLimit }));
vi.mock('@/auth/api-key', () => ({ requireApiKey: () => authorizeAsk }));
vi.mock('@/llm', () => ({ getLlmProvider: vi.fn() }));
vi.mock('@/db/retrieval', () => ({ searchActiveFacts: vi.fn() }));
vi.mock('@/db/facts', () => ({ recordFactUsage: vi.fn() }));
vi.mock('@/core/ask/service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/core/ask/service')>();
  return { ...actual, askQuestion: vi.fn() };
});

import { OPTIONS, POST as ask } from '@/app/api/v1/ask/route';
import { POST as chat } from '@/app/api/v1/chat/route';
import { createSessionToken } from '@/auth/session';
import { askQuestion } from '@/core/ask/service';
import { config } from '@/lib/config';

const ASK_URL = 'http://localhost/api/v1/ask';
const CHAT_URL = 'http://localhost/api/v1/chat';
const ORIGIN = 'https://portfolio.example';
const IP = '203.0.113.10';

interface AnswerBody {
  answer: string;
  sources: string[];
}

interface RequestOptions {
  origin?: string;
  ip?: string;
}

function askRequest(body: unknown, options: RequestOptions = {}): Request {
  const headers = new Headers({ 'content-type': 'application/json' });

  if (options.origin) {
    headers.set('origin', options.origin);
  }

  if (options.ip) {
    headers.set('x-forwarded-for', options.ip);
  }

  return new Request(ASK_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

async function ownerRequest(url: string, body: unknown): Promise<Request> {
  const token = await createSessionToken(testEnv.SESSION_SECRET);

  return new Request(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      cookie: `owner_session=${encodeURIComponent(token)}`,
    },
    body: JSON.stringify(body),
  });
}

function optionsRequest(origin: string): Request {
  return new Request(ASK_URL, {
    method: 'OPTIONS',
    headers: {
      origin,
      'access-control-request-method': 'POST',
      'access-control-request-headers': 'authorization, content-type',
    },
  });
}

const askQuestionMock = vi.mocked(askQuestion);
const checkPublicAskRateLimitMock = vi.mocked(checkPublicAskRateLimit);

beforeEach(() => {
  vi.resetAllMocks();
  authorizeAsk.mockResolvedValue({
    authorized: true,
    apiKey: { id: 'key-id', name: 'Portfolio', scope: 'ask' },
  });
  checkPublicAskRateLimitMock.mockResolvedValue({
    allowed: true,
    retryAfterSeconds: 0,
    reason: null,
  });
  askQuestionMock.mockResolvedValue({
    ok: true,
    result: { answer: 'I run marathons.', sources: ['source-id'] },
  });
});

describe('POST /api/v1/ask', () => {
  it('requires an API key before rate limiting', async () => {
    authorizeAsk.mockResolvedValue({
      authorized: false,
      response: Response.json({ error: 'Unauthorized' }, { status: 401 }),
    });

    const response = await ask(askRequest({ question: 'What do I run?' }));

    expect(response.status).toBe(401);
    expect(checkPublicAskRateLimitMock).not.toHaveBeenCalled();
    expect(askQuestionMock).not.toHaveBeenCalled();
  });

  it('adds CORS headers to auth failures for allowed origins', async () => {
    authorizeAsk.mockResolvedValue({
      authorized: false,
      response: Response.json({ error: 'Unauthorized' }, { status: 401 }),
    });

    const response = await ask(askRequest({ question: 'What do I run?' }, { origin: ORIGIN }));

    expect(response.status).toBe(401);
    expect(response.headers.get('access-control-allow-origin')).toBe(ORIGIN);
  });

  it('enforces the per-key, per-IP, and daily limits', async () => {
    const response = await ask(
      askRequest({ question: 'What do I run?' }, { origin: ORIGIN, ip: IP }),
    );

    expect(response.status).toBe(200);
    expect(checkPublicAskRateLimitMock).toHaveBeenCalledWith({
      apiKeyId: 'key-id',
      ip: IP,
    });
  });

  it('returns a friendly 429 when a rate limit is exceeded', async () => {
    checkPublicAskRateLimitMock.mockResolvedValue({
      allowed: false,
      retryAfterSeconds: 42,
      reason: 'ip',
    });

    const response = await ask(askRequest({ question: 'What do I run?' }));

    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBe('42');
    expect(await response.json()).toEqual({
      error: 'Too many requests. Please try again later.',
    });
    expect(askQuestionMock).not.toHaveBeenCalled();
  });

  it('returns 503 when the rate limiter is unavailable', async () => {
    checkPublicAskRateLimitMock.mockRejectedValue(new Error('Redis unavailable'));

    const response = await ask(askRequest({ question: 'What do I run?' }));

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: 'Ask temporarily unavailable' });
    expect(askQuestionMock).not.toHaveBeenCalled();
  });

  it('answers from public facts only', async () => {
    const response = await ask(askRequest({ question: '  What do I run?  ' }));
    const body = (await response.json()) as AnswerBody;

    expect(response.status).toBe(200);
    expect(body).toEqual({ answer: 'I run marathons.', sources: ['source-id'] });
    expect(askQuestionMock).toHaveBeenCalledWith(
      { question: 'What do I run?', history: [] },
      { visibility: 'public' },
    );
  });

  it('adds CORS headers to successful responses', async () => {
    const response = await ask(askRequest({ question: 'What do I run?' }, { origin: ORIGIN }));

    expect(response.headers.get('access-control-allow-origin')).toBe(ORIGIN);
  });

  it('logs a hashed IP without the raw IP or question', async () => {
    const question = 'What is my private medical history?';
    const consoleInfo = vi.spyOn(console, 'info').mockImplementation(() => {});

    try {
      const response = await ask(askRequest({ question }, { origin: ORIGIN, ip: IP }));

      expect(response.status).toBe(200);

      const line = consoleInfo.mock.calls.at(-1)?.[0];
      expect(typeof line).toBe('string');

      if (typeof line !== 'string') {
        throw new Error('Expected a structured log line');
      }

      const record = JSON.parse(line) as Record<string, unknown>;
      expect(record).toMatchObject({
        level: 'info',
        event: 'api.ask',
        method: 'POST',
        path: '/api/v1/ask',
        apiKeyId: 'key-id',
        status: 200,
        questionLength: question.length,
        historyCount: 0,
      });
      expect(record.ipHash).toMatch(/^[a-f0-9]{16}$/);
      expect(line).not.toContain(IP);
      expect(line).not.toContain(question);
    } finally {
      consoleInfo.mockRestore();
    }
  });

  it('rejects an empty question', async () => {
    const response = await ask(askRequest({ question: '   ' }));

    expect(response.status).toBe(400);
    expect(askQuestionMock).not.toHaveBeenCalled();
  });

  it('rejects a question over the limit', async () => {
    const response = await ask(
      askRequest({ question: 'a'.repeat(config.publicApi.maxQuestionLength + 1) }),
    );

    expect(response.status).toBe(400);
    expect(askQuestionMock).not.toHaveBeenCalled();
  });

  it('rejects history over the limit', async () => {
    const history = Array.from({ length: config.publicApi.maxHistoryMessages + 1 }, () => ({
      role: 'user',
      content: 'Earlier question',
    }));
    const response = await ask(askRequest({ question: 'What do I run?', history }));

    expect(response.status).toBe(400);
    expect(askQuestionMock).not.toHaveBeenCalled();
  });

  it('returns 502 when answer generation fails', async () => {
    askQuestionMock.mockResolvedValue({ ok: false, error: 'llm_failed' });

    const response = await ask(askRequest({ question: 'What do I run?' }));

    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: 'Answer generation failed' });
  });

  it('returns a clean 500 and logs when an unexpected error escapes', async () => {
    askQuestionMock.mockRejectedValue(new Error('database password leaked'));
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      const response = await ask(
        askRequest({ question: 'What do I run?' }, { origin: ORIGIN, ip: IP }),
      );

      expect(response.status).toBe(500);
      expect(response.headers.get('access-control-allow-origin')).toBe(ORIGIN);
      expect(await response.json()).toEqual({ error: 'Internal server error' });

      const line = consoleError.mock.calls.at(-1)?.[0];
      expect(typeof line).toBe('string');

      if (typeof line !== 'string') {
        throw new Error('Expected a structured log line');
      }

      const record = JSON.parse(line) as Record<string, unknown>;
      expect(record).toMatchObject({
        level: 'error',
        event: 'api.ask',
        status: 500,
        reason: 'unexpected_error',
        errorName: 'Error',
      });
      expect(line).not.toContain('database password leaked');
      expect(line).not.toContain(IP);
    } finally {
      consoleError.mockRestore();
    }
  });
});

describe('OPTIONS /api/v1/ask', () => {
  it('returns a preflight response for an allowed origin', async () => {
    const response = await OPTIONS(optionsRequest(ORIGIN));

    expect(response.status).toBe(204);
    expect(response.headers.get('access-control-allow-origin')).toBe(ORIGIN);
    expect(response.headers.get('access-control-allow-methods')).toBe('POST, OPTIONS');
  });

  it('does not allow an unconfigured origin', async () => {
    const response = await OPTIONS(optionsRequest('https://evil.example'));

    expect(response.status).toBe(204);
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('POST /api/v1/chat', () => {
  it('requires an owner session', async () => {
    const response = await chat(askRequest({ question: 'What do I run?' }));

    expect(response.status).toBe(401);
    expect(askQuestionMock).not.toHaveBeenCalled();
  });

  it('answers from all active facts for the owner', async () => {
    const response = await chat(await ownerRequest(CHAT_URL, { question: 'What do I run?' }));
    const body = (await response.json()) as AnswerBody;

    expect(response.status).toBe(200);
    expect(body).toEqual({ answer: 'I run marathons.', sources: ['source-id'] });
    expect(askQuestionMock).toHaveBeenCalledWith(
      { question: 'What do I run?', history: [] },
      { visibility: 'all' },
    );
  });
});
