import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/db/documents', () => ({
  getDocumentById: vi.fn(),
  updateDocumentProgress: vi.fn(),
}));
vi.mock('@/core/facts/service', () => ({ addCandidateFact: vi.fn() }));
vi.mock('@/llm', () => ({ getLlmProvider: vi.fn() }));
vi.mock('@/llm/prompts/facts', () => ({ extractCandidateFacts: vi.fn() }));

import { processDocument } from '@/core/ingestion/process';
import { addCandidateFact } from '@/core/facts/service';
import { getDocumentById, updateDocumentProgress } from '@/db/documents';
import type { Document, Fact } from '@/db/schema';
import { LlmError } from '@/llm/errors';
import type { LlmJsonRequest, LlmProvider } from '@/llm/provider';
import { extractCandidateFacts } from '@/llm/prompts/facts';

const DOCUMENT_ID = '11111111-1111-4111-8111-111111111111';
const CREATED_AT = new Date('2026-01-01T00:00:00.000Z');

const provider: LlmProvider = {
  generateText: async () => '',
  async generateJson<T>(request: LlmJsonRequest<T>): Promise<T> {
    return request.schema.parse({ facts: [] });
  },
};

function makeDocument(overrides: Partial<Document> = {}): Document {
  return {
    id: DOCUMENT_ID,
    filename: 'resume.txt',
    status: 'pending',
    extractedText: 'I led the checkout redesign.',
    processedChunks: 0,
    createdAt: CREATED_AT,
    ...overrides,
  };
}

function makeFact(overrides: Partial<Fact> = {}): Fact {
  return {
    id: '22222222-2222-4222-8222-222222222222',
    text: 'I led the checkout redesign.',
    sourceType: 'document',
    sourceRef: 'resume.txt',
    visibility: 'private',
    importance: 5,
    confidence: 0.99,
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

const getDocumentByIdMock = vi.mocked(getDocumentById);
const updateDocumentProgressMock = vi.mocked(updateDocumentProgress);
const addCandidateFactMock = vi.mocked(addCandidateFact);
const extractCandidateFactsMock = vi.mocked(extractCandidateFacts);

beforeEach(() => {
  vi.resetAllMocks();
});

describe('processDocument', () => {
  it('returns not found for a missing document', async () => {
    getDocumentByIdMock.mockResolvedValue(null);

    await expect(processDocument(DOCUMENT_ID, provider)).resolves.toEqual({
      ok: false,
      error: 'not_found',
    });
    expect(extractCandidateFactsMock).not.toHaveBeenCalled();
  });

  it('does not process a completed document', async () => {
    getDocumentByIdMock.mockResolvedValue(makeDocument({ status: 'processed' }));

    await expect(processDocument(DOCUMENT_ID, provider)).resolves.toEqual({
      ok: false,
      error: 'already_processed',
    });
    expect(extractCandidateFactsMock).not.toHaveBeenCalled();
  });

  it('extracts one chunk, forces pending facts, and marks the document processed', async () => {
    const text = 'I led the checkout redesign.';
    const fact = makeFact();
    getDocumentByIdMock.mockResolvedValue(makeDocument({ extractedText: text }));
    extractCandidateFactsMock.mockResolvedValue({
      ok: true,
      facts: [
        {
          text: fact.text,
          importance: fact.importance,
          confidence: fact.confidence,
          reason: 'Shows impact.',
        },
      ],
    });
    addCandidateFactMock.mockResolvedValue({ outcome: 'created', fact });
    updateDocumentProgressMock.mockResolvedValue(
      makeDocument({ status: 'processed', processedChunks: 1 }),
    );

    const outcome = await processDocument(DOCUMENT_ID, provider);

    if (!outcome.ok) {
      throw new Error('Expected processing to succeed');
    }

    expect(outcome.result.document).toEqual({
      id: DOCUMENT_ID,
      filename: 'resume.txt',
      status: 'processed',
      processedChunks: 1,
      totalChunks: 1,
    });
    expect(outcome.result.created).toEqual([
      {
        id: fact.id,
        text: fact.text,
        status: 'pending',
        importance: 5,
        confidence: 0.99,
        reason: null,
      },
    ]);
    expect(outcome.result.duplicates).toEqual([]);
    expect(extractCandidateFactsMock).toHaveBeenCalledWith(provider, text);
    expect(addCandidateFactMock).toHaveBeenCalledWith(
      {
        text: fact.text,
        sourceType: 'document',
        sourceRef: 'resume.txt',
        importance: 5,
        confidence: 0.99,
        reason: 'Shows impact.',
        visibility: 'private',
      },
      { forcePending: true },
    );
    expect(updateDocumentProgressMock).toHaveBeenCalledWith(DOCUMENT_ID, 1, 'processed');
  });

  it('processes only one chunk at a time', async () => {
    const text = `${'a'.repeat(3_500)}\n\n${'b'.repeat(1_000)}`;
    getDocumentByIdMock.mockResolvedValue(makeDocument({ extractedText: text }));
    extractCandidateFactsMock.mockResolvedValue({ ok: true, facts: [] });
    updateDocumentProgressMock.mockResolvedValue(
      makeDocument({ extractedText: text, processedChunks: 1 }),
    );

    const outcome = await processDocument(DOCUMENT_ID, provider);

    if (!outcome.ok) {
      throw new Error('Expected processing to succeed');
    }

    expect(outcome.result.document).toEqual({
      id: DOCUMENT_ID,
      filename: 'resume.txt',
      status: 'pending',
      processedChunks: 1,
      totalChunks: 2,
    });
    expect(extractCandidateFactsMock).toHaveBeenCalledTimes(1);
    expect(updateDocumentProgressMock).toHaveBeenCalledWith(DOCUMENT_ID, 1, 'pending');
  });

  it('does not advance when extraction returns invalid output', async () => {
    getDocumentByIdMock.mockResolvedValue(makeDocument());
    extractCandidateFactsMock.mockResolvedValue({
      ok: false,
      error: 'The model returned invalid facts.',
    });

    await expect(processDocument(DOCUMENT_ID, provider)).resolves.toEqual({
      ok: false,
      error: 'extraction_failed',
    });
    expect(addCandidateFactMock).not.toHaveBeenCalled();
    expect(updateDocumentProgressMock).not.toHaveBeenCalled();
  });

  it('does not advance when the LLM call fails', async () => {
    getDocumentByIdMock.mockResolvedValue(makeDocument());
    extractCandidateFactsMock.mockRejectedValue(new LlmError('Network down', 'network'));

    await expect(processDocument(DOCUMENT_ID, provider)).resolves.toEqual({
      ok: false,
      error: 'extraction_failed',
    });
    expect(updateDocumentProgressMock).not.toHaveBeenCalled();
  });
});
