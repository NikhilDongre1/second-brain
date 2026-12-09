import { beforeEach, describe, expect, it, vi } from 'vitest';

const { testEnv, modelState, fakeProvider } = vi.hoisted(() => {
  const modelState: { payload: unknown; error: Error | null } = {
    payload: { facts: [] },
    error: null,
  };

  const fakeProvider = {
    generateText: async () => '',
    generateJson: async (request: { schema: { parse: (input: unknown) => unknown } }) => {
      if (modelState.error) {
        throw modelState.error;
      }

      return request.schema.parse(modelState.payload);
    },
  };

  return {
    testEnv: { SESSION_SECRET: 'test-session-secret-with-at-least-32-characters' },
    modelState,
    fakeProvider,
  };
});

vi.mock('@/lib/env', () => ({ env: testEnv }));
vi.mock('@/llm', () => ({ getLlmProvider: () => fakeProvider }));
vi.mock('@/db/facts', () => ({
  createFact: vi.fn(),
  getFactById: vi.fn(),
  listFactTextsByStatuses: vi.fn(),
  setFactStatus: vi.fn(),
  updateFact: vi.fn(),
}));

import { POST as remember } from '@/app/api/v1/remember/route';
import { createSessionToken } from '@/auth/session';
import { createFact, listFactTextsByStatuses } from '@/db/facts';
import type { Fact } from '@/db/schema';
import { LlmError } from '@/llm/errors';

const REMEMBER_URL = 'http://localhost/api/v1/remember';
const CREATED_AT = new Date('2026-01-01T00:00:00.000Z');

let createdCount = 0;

function makeFact(overrides: Partial<Fact> = {}): Fact {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    text: 'I live in Pune.',
    sourceType: 'chat',
    sourceRef: null,
    visibility: 'private',
    importance: 4,
    confidence: 0.9,
    reason: null,
    status: 'pending',
    supersededBy: null,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    lastUsedAt: null,
    useCount: 0,
    search: '',
    ...overrides,
  };
}

async function ownerRequest(body: unknown): Promise<Request> {
  const token = await createSessionToken(testEnv.SESSION_SECRET);

  return new Request(REMEMBER_URL, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      cookie: `owner_session=${encodeURIComponent(token)}`,
    },
    body: JSON.stringify(body),
  });
}

interface RememberBody {
  saved: Array<{ text: string; status: string }>;
  queued: Array<{ text: string; status: string }>;
  rejected: Array<{ text: string; status: string }>;
  duplicates: string[];
}

beforeEach(() => {
  vi.resetAllMocks();
  createdCount = 0;
  modelState.payload = { facts: [] };
  modelState.error = null;

  vi.mocked(listFactTextsByStatuses).mockResolvedValue([]);
  vi.mocked(createFact).mockImplementation(async (input) => {
    createdCount += 1;

    return makeFact({
      id: `00000000-0000-4000-8000-${String(createdCount).padStart(12, '0')}`,
      text: input.text,
      sourceType: input.sourceType,
      sourceRef: input.sourceRef ?? null,
      visibility: input.visibility ?? 'private',
      importance: input.importance,
      confidence: input.confidence,
      reason: input.reason ?? null,
      status: input.status ?? 'pending',
    });
  });
});

describe('POST /api/v1/remember', () => {
  it('rejects unauthenticated requests', async () => {
    const response = await remember(
      new Request(REMEMBER_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text: 'I live in Pune.' }),
      }),
    );

    expect(response.status).toBe(401);
    expect(createFact).not.toHaveBeenCalled();
  });

  it('rejects empty text', async () => {
    const response = await remember(await ownerRequest({ text: '   ' }));

    expect(response.status).toBe(400);
    expect(createFact).not.toHaveBeenCalled();
  });

  it('extracts facts and returns saved, queued, rejected, and duplicate results', async () => {
    modelState.payload = {
      facts: [
        { text: 'I live in Pune.', importance: 5, confidence: 0.95 },
        { text: 'I enjoy hiking.', importance: 3, confidence: 0.6 },
        { text: 'I like tea.', importance: 2, confidence: 0.2 },
        { text: 'I speak French.', importance: 5, confidence: 0.9 },
      ],
    };
    vi.mocked(listFactTextsByStatuses).mockResolvedValue(['I speak French.']);

    const response = await remember(
      await ownerRequest({
        text: 'I live in Pune. I enjoy hiking. I like tea. I speak French.',
      }),
    );
    const body = (await response.json()) as RememberBody;

    expect(response.status).toBe(200);
    expect(body.saved).toHaveLength(1);
    expect(body.saved[0]).toMatchObject({ text: 'I live in Pune.', status: 'active' });
    expect(body.queued).toHaveLength(1);
    expect(body.queued[0]).toMatchObject({ text: 'I enjoy hiking.', status: 'pending' });
    expect(body.rejected).toHaveLength(1);
    expect(body.rejected[0]).toMatchObject({ text: 'I like tea.', status: 'rejected' });
    expect(body.duplicates).toEqual(['I speak French.']);
    expect(body.saved[0]).not.toHaveProperty('search');
    expect(createFact).toHaveBeenCalledTimes(3);
    expect(createFact).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        text: 'I live in Pune.',
        sourceType: 'chat',
        visibility: 'private',
        status: 'active',
      }),
    );
  });

  it('returns a clean failure when the model output is invalid', async () => {
    modelState.error = new LlmError('Bad JSON', 'invalid_response');

    const response = await remember(await ownerRequest({ text: 'I live in Pune.' }));
    const body = (await response.json()) as { error: string };

    expect(response.status).toBe(502);
    expect(body).toEqual({ error: 'Fact extraction failed' });
    expect(createFact).not.toHaveBeenCalled();
  });
});
