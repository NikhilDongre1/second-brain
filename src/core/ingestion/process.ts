import { z } from 'zod';

import { addCandidateFact } from '@/core/facts/service';
import { getDocumentById, updateDocumentProgress } from '@/db/documents';
import type { Document, DocumentStatus, Fact, FactStatus } from '@/db/schema';
import { getLlmProvider } from '@/llm';
import { LlmError } from '@/llm/errors';
import { extractCandidateFacts, type FactExtractionResult } from '@/llm/prompts/facts';
import type { LlmProvider } from '@/llm/provider';

import { splitIntoChunks } from './chunk';

const documentIdSchema = z.uuid();

export interface ProcessedFact {
  id: string;
  text: string;
  status: FactStatus;
  importance: number;
  confidence: number;
  reason: string | null;
}

export interface ProcessedDocument {
  id: string;
  filename: string;
  status: DocumentStatus;
  processedChunks: number;
  totalChunks: number;
}

export interface ProcessDocumentResult {
  document: ProcessedDocument;
  created: ProcessedFact[];
  duplicates: string[];
}

export type ProcessDocumentOutcome =
  | { ok: true; result: ProcessDocumentResult }
  | { ok: false; error: 'not_found' | 'already_processed' | 'extraction_failed' };

function toProcessedFact(fact: Fact): ProcessedFact {
  return {
    id: fact.id,
    text: fact.text,
    status: fact.status,
    importance: fact.importance,
    confidence: fact.confidence,
    reason: fact.reason,
  };
}

function toProcessedDocument(document: Document, totalChunks: number): ProcessedDocument {
  return {
    id: document.id,
    filename: document.filename,
    status: document.status,
    processedChunks: document.processedChunks,
    totalChunks,
  };
}

export async function processDocument(
  documentIdInput: string,
  provider: LlmProvider = getLlmProvider(),
): Promise<ProcessDocumentOutcome> {
  const documentId = documentIdSchema.parse(documentIdInput);
  const document = await getDocumentById(documentId);

  if (!document) {
    return { ok: false, error: 'not_found' };
  }

  if (document.status === 'processed') {
    return { ok: false, error: 'already_processed' };
  }

  const chunks = splitIntoChunks(document.extractedText);
  const chunkIndex = document.processedChunks;

  if (chunkIndex >= chunks.length) {
    const updated = await updateDocumentProgress(documentId, chunks.length, 'processed');
    return updated
      ? {
          ok: true,
          result: {
            document: toProcessedDocument(updated, chunks.length),
            created: [],
            duplicates: [],
          },
        }
      : { ok: false, error: 'not_found' };
  }

  const chunk = chunks[chunkIndex];
  let extraction: FactExtractionResult;

  try {
    extraction = await extractCandidateFacts(provider, chunk);
  } catch (error) {
    if (error instanceof LlmError) {
      return { ok: false, error: 'extraction_failed' };
    }

    throw error;
  }

  if (!extraction.ok) {
    return { ok: false, error: 'extraction_failed' };
  }

  const created: ProcessedFact[] = [];
  const duplicates: string[] = [];

  for (const candidate of extraction.facts) {
    const outcome = await addCandidateFact(
      {
        text: candidate.text,
        sourceType: 'document',
        sourceRef: document.filename,
        importance: candidate.importance,
        confidence: candidate.confidence,
        reason: candidate.reason ?? null,
        visibility: 'private',
      },
      { forcePending: true },
    );

    if (outcome.outcome === 'duplicate') {
      duplicates.push(candidate.text);
      continue;
    }

    created.push(toProcessedFact(outcome.fact));
  }

  const processedChunks = chunkIndex + 1;
  const status: DocumentStatus = processedChunks >= chunks.length ? 'processed' : 'pending';
  const updated = await updateDocumentProgress(documentId, processedChunks, status);

  if (!updated) {
    return { ok: false, error: 'not_found' };
  }

  return {
    ok: true,
    result: {
      document: toProcessedDocument(updated, chunks.length),
      created,
      duplicates,
    },
  };
}
