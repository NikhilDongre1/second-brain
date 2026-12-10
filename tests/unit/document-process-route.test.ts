import { beforeEach, describe, expect, it, vi } from 'vitest';

const { testEnv } = vi.hoisted(() => ({
  testEnv: { SESSION_SECRET: 'test-session-secret-with-at-least-32-characters' },
}));

vi.mock('@/lib/env', () => ({ env: testEnv }));
vi.mock('@/core/ingestion/process', () => ({ processDocument: vi.fn() }));

import { POST } from '@/app/api/v1/documents/[id]/process/route';
import { createSessionToken } from '@/auth/session';
import { processDocument, type ProcessDocumentResult } from '@/core/ingestion/process';

const DOCUMENT_ID = '11111111-1111-4111-8111-111111111111';

function makeResult(overrides: Partial<ProcessDocumentResult> = {}): ProcessDocumentResult {
  return {
    document: {
      id: DOCUMENT_ID,
      filename: 'resume.txt',
      status: 'processed',
      processedChunks: 1,
      totalChunks: 1,
    },
    created: [],
    duplicates: [],
    ...overrides,
  };
}

const processDocumentMock = vi.mocked(processDocument);

async function processRequest(id = DOCUMENT_ID, owner = true): Promise<Response> {
  const headers = new Headers();

  if (owner) {
    const token = await createSessionToken(testEnv.SESSION_SECRET);
    headers.set('cookie', `owner_session=${encodeURIComponent(token)}`);
  }

  return POST(new Request('http://localhost', { method: 'POST', headers }), {
    params: Promise.resolve({ id }),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe('POST /api/v1/documents/[id]/process', () => {
  it('requires an owner session', async () => {
    const response = await processRequest(DOCUMENT_ID, false);

    expect(response.status).toBe(401);
    expect(processDocumentMock).not.toHaveBeenCalled();
  });

  it('rejects an invalid document id', async () => {
    const response = await processRequest('not-a-uuid');

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'Invalid request' });
    expect(processDocumentMock).not.toHaveBeenCalled();
  });

  it('returns 404 for a missing document', async () => {
    processDocumentMock.mockResolvedValue({ ok: false, error: 'not_found' });

    const response = await processRequest();

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'Not found' });
  });

  it('returns 409 for a completed document', async () => {
    processDocumentMock.mockResolvedValue({ ok: false, error: 'already_processed' });

    const response = await processRequest();

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: 'Document already processed' });
  });

  it('returns 502 when extraction fails', async () => {
    processDocumentMock.mockResolvedValue({ ok: false, error: 'extraction_failed' });

    const response = await processRequest();

    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: 'Fact extraction failed' });
  });

  it('returns the processed chunk and created facts', async () => {
    const result = makeResult({
      created: [
        {
          id: '22222222-2222-4222-8222-222222222222',
          text: 'I led the checkout redesign.',
          status: 'pending',
          importance: 5,
          confidence: 0.9,
          reason: 'Shows impact.',
        },
      ],
      duplicates: ['I use TypeScript.'],
    });
    processDocumentMock.mockResolvedValue({ ok: true, result });

    const response = await processRequest();

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual(result);
    expect(processDocumentMock).toHaveBeenCalledWith(DOCUMENT_ID);
  });
});
