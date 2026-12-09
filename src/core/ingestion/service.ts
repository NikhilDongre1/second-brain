import { z } from 'zod';

import { createDocument } from '@/db/documents';
import type { Document, DocumentStatus } from '@/db/schema';
import { config } from '@/lib/config';

import { extractDocumentText, type DocumentKind } from './extract';

const fileMetadataSchema = z.object({
  filename: z.string().trim().min(1).max(config.documents.maxFileNameLength),
  mimeType: z.string().max(255),
  size: z.number().int().nonnegative(),
});

const extractedTextSchema = z.string().trim().min(1);

const mimeTypes: Record<DocumentKind, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  txt: 'text/plain',
};

export interface UploadedDocument {
  id: string;
  filename: string;
  status: DocumentStatus;
  characterCount: number;
  createdAt: Date;
}

export type IngestOutcome =
  | { ok: true; document: UploadedDocument }
  | {
      ok: false;
      error:
        'invalid_file' | 'empty_file' | 'unsupported_type' | 'file_too_large' | 'extraction_failed';
    };

function baseName(name: string): string {
  return name.split(/[\\/]/).pop() ?? '';
}

function documentKind(filename: string, mimeType: string): DocumentKind | null {
  const extension = filename.toLowerCase().split('.').pop();
  const kind: DocumentKind | null =
    extension === 'pdf' || extension === 'docx' || extension === 'txt' ? extension : null;

  if (!kind) {
    return null;
  }

  const type = mimeType.toLowerCase().split(';')[0]?.trim();

  if (type && type !== 'application/octet-stream' && type !== mimeTypes[kind]) {
    return null;
  }

  return kind;
}

function toUploadedDocument(document: Document): UploadedDocument {
  return {
    id: document.id,
    filename: document.filename,
    status: document.status,
    characterCount: document.extractedText.length,
    createdAt: document.createdAt,
  };
}

export async function ingestDocument(file: File): Promise<IngestOutcome> {
  const metadata = fileMetadataSchema.safeParse({
    filename: baseName(file.name),
    mimeType: file.type,
    size: file.size,
  });

  if (!metadata.success) {
    return { ok: false, error: 'invalid_file' };
  }

  if (metadata.data.size === 0) {
    return { ok: false, error: 'empty_file' };
  }

  if (metadata.data.size > config.documents.maxFileBytes) {
    return { ok: false, error: 'file_too_large' };
  }

  const kind = documentKind(metadata.data.filename, metadata.data.mimeType);

  if (!kind) {
    return { ok: false, error: 'unsupported_type' };
  }

  let text: string;

  try {
    const data = new Uint8Array(await file.arrayBuffer());
    text = await extractDocumentText(kind, data);
  } catch {
    return { ok: false, error: 'extraction_failed' };
  }

  const parsedText = extractedTextSchema.safeParse(text);

  if (!parsedText.success) {
    return { ok: false, error: 'extraction_failed' };
  }

  const document = await createDocument({
    filename: metadata.data.filename,
    status: 'pending',
    extractedText: parsedText.data,
  });

  return { ok: true, document: toUploadedDocument(document) };
}
