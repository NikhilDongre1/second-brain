import { eq } from 'drizzle-orm';

import { db } from './client';
import { documents, type Document, type DocumentStatus, type NewDocument } from './schema';

export async function createDocument(input: NewDocument): Promise<Document> {
  const [document] = await db.insert(documents).values(input).returning();

  if (!document) {
    throw new Error('Document insert returned no row');
  }

  return document;
}

export async function getDocumentById(id: string): Promise<Document | null> {
  const [document] = await db.select().from(documents).where(eq(documents.id, id)).limit(1);
  return document ?? null;
}

export async function updateDocumentProgress(
  id: string,
  processedChunks: number,
  status: DocumentStatus,
): Promise<Document | null> {
  const [document] = await db
    .update(documents)
    .set({ processedChunks, status })
    .where(eq(documents.id, id))
    .returning();

  return document ?? null;
}
