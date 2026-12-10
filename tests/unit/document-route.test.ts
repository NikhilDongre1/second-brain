import { beforeEach, describe, expect, it, vi } from 'vitest';

const { testEnv } = vi.hoisted(() => ({
  testEnv: { SESSION_SECRET: 'test-session-secret-with-at-least-32-characters' },
}));

vi.mock('@/lib/env', () => ({ env: testEnv }));
vi.mock('@/db/documents', () => ({ createDocument: vi.fn() }));

import { POST as upload } from '@/app/api/v1/documents/route';
import { createSessionToken } from '@/auth/session';
import { createDocument } from '@/db/documents';
import type { Document } from '@/db/schema';
import { config } from '@/lib/config';

const DOCUMENTS_URL = 'http://localhost/api/v1/documents';
const CREATED_AT = new Date('2026-01-01T00:00:00.000Z');

interface UploadBody {
  document: {
    id: string;
    filename: string;
    status: string;
    characterCount: number;
    createdAt: string;
  };
}

function makeDocument(overrides: Partial<Document> = {}): Document {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    filename: 'notes.txt',
    status: 'pending',
    extractedText: 'Hello from a text file.',
    processedChunks: 0,
    createdAt: CREATED_AT,
    ...overrides,
  };
}

const createDocumentMock = vi.mocked(createDocument);

async function uploadRequest(file: File | null, owner = true): Promise<Request> {
  const form = new FormData();

  if (file) {
    form.set('file', file);
  }

  const headers = new Headers();

  if (owner) {
    const token = await createSessionToken(testEnv.SESSION_SECRET);
    headers.set('cookie', `owner_session=${encodeURIComponent(token)}`);
  }

  return new Request(DOCUMENTS_URL, { method: 'POST', headers, body: form });
}

beforeEach(() => {
  vi.resetAllMocks();
  createDocumentMock.mockImplementation(async (input) =>
    makeDocument({
      filename: input.filename,
      status: input.status ?? 'pending',
      extractedText: input.extractedText,
    }),
  );
});

describe('POST /api/v1/documents', () => {
  it('requires an owner session', async () => {
    const file = new File(['text'], 'notes.txt', { type: 'text/plain' });
    const response = await upload(await uploadRequest(file, false));

    expect(response.status).toBe(401);
    expect(createDocumentMock).not.toHaveBeenCalled();
  });

  it('requires a file field', async () => {
    const response = await upload(await uploadRequest(null));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'A file is required' });
  });

  it('stores extracted text and returns safe metadata', async () => {
    const file = new File(['Hello from a text file.'], 'notes.txt', { type: 'text/plain' });
    const response = await upload(await uploadRequest(file));
    const body = (await response.json()) as UploadBody;

    expect(response.status).toBe(201);
    expect(body.document).toEqual({
      id: '11111111-1111-4111-8111-111111111111',
      filename: 'notes.txt',
      status: 'pending',
      characterCount: 23,
      createdAt: CREATED_AT.toISOString(),
    });
    expect(createDocumentMock).toHaveBeenCalledWith({
      filename: 'notes.txt',
      status: 'pending',
      extractedText: 'Hello from a text file.',
    });
  });

  it('rejects an unsupported file type', async () => {
    const file = new File(['binary'], 'notes.exe', { type: 'application/octet-stream' });
    const response = await upload(await uploadRequest(file));

    expect(response.status).toBe(415);
    expect(await response.json()).toEqual({ error: 'Unsupported file type' });
  });

  it('rejects an empty file', async () => {
    const file = new File([], 'empty.txt', { type: 'text/plain' });
    const response = await upload(await uploadRequest(file));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'File is empty' });
  });

  it('rejects a file over the size limit', async () => {
    const file = new File([new Uint8Array(config.documents.maxFileBytes + 1)], 'big.txt', {
      type: 'text/plain',
    });
    const response = await upload(await uploadRequest(file));

    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: 'File is too large' });
  });

  it('returns 422 when extraction fails', async () => {
    const file = new File(['not a pdf'], 'broken.pdf', { type: 'application/pdf' });
    const response = await upload(await uploadRequest(file));

    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: 'Could not extract text' });
  });
});
