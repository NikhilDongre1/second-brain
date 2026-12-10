import 'dotenv/config';

import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';

import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { LlmJsonRequest, LlmProvider } from '@/llm/provider';

import { databaseAvailable } from '../helpers/database';

const suffix = randomUUID().replace(/-/g, '');
const filename = `document-processing-test-${suffix}.txt`;

let database!: (typeof import('@/db/client'))['db'];
let documentsRepository!: typeof import('@/db/documents');
let processDocument!: (typeof import('@/core/ingestion/process'))['processDocument'];
let documentsTable!: (typeof import('@/db/schema'))['documents'];
let factsTable!: (typeof import('@/db/schema'))['facts'];

describe.skipIf(!databaseAvailable)('document processing', () => {
  beforeAll(async () => {
    const [clientModule, documentsModule, processModule, schemaModule] = await Promise.all([
      import('@/db/client'),
      import('@/db/documents'),
      import('@/core/ingestion/process'),
      import('@/db/schema'),
    ]);

    database = clientModule.db;
    documentsRepository = documentsModule;
    processDocument = processModule.processDocument;
    documentsTable = schemaModule.documents;
    factsTable = schemaModule.facts;
  });

  afterAll(async () => {
    await database.delete(factsTable).where(eq(factsTable.sourceRef, filename));
    await database.delete(documentsTable).where(eq(documentsTable.filename, filename));
  });

  it('turns a resume into pending private facts', async () => {
    const extractedText = await readFile(
      new URL('../fixtures/sample-resume.txt', import.meta.url),
      'utf8',
    );
    const document = await documentsRepository.createDocument({ filename, extractedText });
    const provider: LlmProvider = {
      generateText: async () => '',
      async generateJson<T>(request: LlmJsonRequest<T>): Promise<T> {
        return request.schema.parse({
          facts: [
            {
              text: `I led the checkout redesign for project ${suffix}.`,
              importance: 5,
              confidence: 0.95,
              reason: 'Shows measurable impact.',
            },
            {
              text: `I use TypeScript on project ${suffix}.`,
              importance: 4,
              confidence: 0.9,
              reason: 'Describes a core skill.',
            },
          ],
        });
      },
    };

    const outcome = await processDocument(document.id, provider);

    if (!outcome.ok) {
      throw new Error('Expected document processing to succeed');
    }

    expect(outcome.result.document).toEqual({
      id: document.id,
      filename,
      status: 'processed',
      processedChunks: 1,
      totalChunks: 1,
    });
    expect(outcome.result.created).toHaveLength(2);
    expect(outcome.result.created.every((fact) => fact.status === 'pending')).toBe(true);

    const facts = await database
      .select()
      .from(factsTable)
      .where(eq(factsTable.sourceRef, filename));

    expect(facts).toHaveLength(2);
    expect(facts.every((fact) => fact.status === 'pending')).toBe(true);
    expect(facts.every((fact) => fact.visibility === 'private')).toBe(true);
    expect(facts.every((fact) => fact.sourceType === 'document')).toBe(true);

    await expect(processDocument(document.id, provider)).resolves.toEqual({
      ok: false,
      error: 'already_processed',
    });
  }, 15_000);
});
