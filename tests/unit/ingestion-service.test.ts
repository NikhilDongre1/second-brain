import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/db/documents', () => ({ createDocument: vi.fn() }));

import { ingestDocument } from '@/core/ingestion/service';
import { createDocument } from '@/db/documents';
import type { Document } from '@/db/schema';
import { config } from '@/lib/config';

const CREATED_AT = new Date('2026-01-01T00:00:00.000Z');

function makeDocument(overrides: Partial<Document> = {}): Document {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    filename: 'sample.txt',
    status: 'pending',
    extractedText: 'Sample TXT fact.',
    processedChunks: 0,
    createdAt: CREATED_AT,
    ...overrides,
  };
}

const createDocumentMock = vi.mocked(createDocument);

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

describe('ingestDocument', () => {
  it('extracts and stores a text file', async () => {
    const file = new File(['Hello from a text file.'], 'C:\\fakepath\\cv.txt', {
      type: 'text/plain',
    });

    const outcome = await ingestDocument(file);

    if (!outcome.ok) {
      throw new Error('Expected upload to succeed');
    }

    expect(outcome.document).toEqual({
      id: '11111111-1111-4111-8111-111111111111',
      filename: 'cv.txt',
      status: 'pending',
      characterCount: 23,
      createdAt: CREATED_AT,
    });
    expect(createDocumentMock).toHaveBeenCalledWith({
      filename: 'cv.txt',
      status: 'pending',
      extractedText: 'Hello from a text file.',
    });
  });

  it('rejects an empty file', async () => {
    const outcome = await ingestDocument(new File([], 'empty.txt', { type: 'text/plain' }));

    expect(outcome).toEqual({ ok: false, error: 'empty_file' });
    expect(createDocumentMock).not.toHaveBeenCalled();
  });

  it('rejects a file over the size limit', async () => {
    const file = new File([new Uint8Array(config.documents.maxFileBytes + 1)], 'big.txt', {
      type: 'text/plain',
    });

    const outcome = await ingestDocument(file);

    expect(outcome).toEqual({ ok: false, error: 'file_too_large' });
    expect(createDocumentMock).not.toHaveBeenCalled();
  });

  it('rejects an unsupported extension', async () => {
    const file = new File(['binary'], 'notes.exe', { type: 'application/octet-stream' });

    const outcome = await ingestDocument(file);

    expect(outcome).toEqual({ ok: false, error: 'unsupported_type' });
    expect(createDocumentMock).not.toHaveBeenCalled();
  });

  it('rejects a mismatched MIME type', async () => {
    const file = new File(['text'], 'notes.txt', { type: 'image/png' });

    const outcome = await ingestDocument(file);

    expect(outcome).toEqual({ ok: false, error: 'unsupported_type' });
    expect(createDocumentMock).not.toHaveBeenCalled();
  });

  it('rejects a corrupt PDF', async () => {
    const file = new File(['not a pdf'], 'broken.pdf', { type: 'application/pdf' });

    const outcome = await ingestDocument(file);

    expect(outcome).toEqual({ ok: false, error: 'extraction_failed' });
    expect(createDocumentMock).not.toHaveBeenCalled();
  });
});
