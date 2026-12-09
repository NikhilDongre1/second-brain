import { beforeEach, describe, expect, it, vi } from 'vitest';

const { testEnv, authorizeAsk } = vi.hoisted(() => ({
  testEnv: { SESSION_SECRET: 'test-session-secret-with-at-least-32-characters' },
  authorizeAsk: vi.fn(),
}));

vi.mock('@/lib/env', () => ({ env: testEnv }));
vi.mock('@/auth/api-key', () => ({ requireApiKey: () => authorizeAsk }));
vi.mock('@/llm', () => ({ getLlmProvider: vi.fn() }));
vi.mock('@/db/retrieval', () => ({ searchActiveFacts: vi.fn() }));
vi.mock('@/db/facts', () => ({ recordFactUsage: vi.fn() }));
vi.mock('@/core/ask/service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/core/ask/service')>();
  return { ...actual, askQuestion: vi.fn() };
});

import { POST as ask } from '@/app/api/v1/ask/route';
import { POST as chat } from '@/app/api/v1/chat/route';
import { createSessionToken } from '@/auth/session';
import { askQuestion } from '@/core/ask/service';

const ASK_URL = 'http://localhost/api/v1/ask';
const CHAT_URL = 'http://localhost/api/v1/chat';

interface AnswerBody {
  answer: string;
  sources: string[];
}

function askRequest(body: unknown): Request {
  return new Request(ASK_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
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

const askQuestionMock = vi.mocked(askQuestion);

beforeEach(() => {
  vi.resetAllMocks();
  authorizeAsk.mockResolvedValue({
    authorized: true,
    apiKey: { id: 'key-id', name: 'Portfolio', scope: 'ask' },
  });
  askQuestionMock.mockResolvedValue({
    ok: true,
    result: { answer: 'I run marathons.', sources: ['source-id'] },
  });
});

describe('POST /api/v1/ask', () => {
  it('requires an API key', async () => {
    authorizeAsk.mockResolvedValue({
      authorized: false,
      response: Response.json({ error: 'Unauthorized' }, { status: 401 }),
    });

    const response = await ask(askRequest({ question: 'What do I run?' }));

    expect(response.status).toBe(401);
    expect(askQuestionMock).not.toHaveBeenCalled();
  });

  it('answers from public facts only', async () => {
    const response = await ask(askRequest({ question: '  What do I run?  ' }));
    const body = (await response.json()) as AnswerBody;

    expect(response.status).toBe(200);
    expect(body).toEqual({ answer: 'I run marathons.', sources: ['source-id'] });
    expect(askQuestionMock).toHaveBeenCalledWith(
      { question: 'What do I run?' },
      { visibility: 'public' },
    );
  });

  it('rejects an empty question', async () => {
    const response = await ask(askRequest({ question: '   ' }));

    expect(response.status).toBe(400);
    expect(askQuestionMock).not.toHaveBeenCalled();
  });

  it('returns 502 when answer generation fails', async () => {
    askQuestionMock.mockResolvedValue({ ok: false, error: 'llm_failed' });

    const response = await ask(askRequest({ question: 'What do I run?' }));

    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: 'Answer generation failed' });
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
      { question: 'What do I run?' },
      { visibility: 'all' },
    );
  });
});
