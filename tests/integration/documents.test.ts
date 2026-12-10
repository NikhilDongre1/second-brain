import 'dotenv/config';

import { randomUUID } from 'node:crypto';

import { like } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { databaseAvailable } from '../helpers/database';

const suffix = randomUUID().replace(/-/g, '');
const filename = `document-test-${suffix}.txt`;

let repository!: typeof import('@/db/documents');
let database!: (typeof import('@/db/client'))['db'];
let documentsTable!: (typeof import('@/db/schema'))['documents'];

describe.skipIf(!databaseAvailable)('documents repository', () => {
  beforeAll(async () => {
    const [clientModule, repositoryModule, schemaModule] = await Promise.all([
      import('@/db/client'),
      import('@/db/documents'),
      import('@/db/schema'),
    ]);

    database = clientModule.db;
    repository = repositoryModule;
    documentsTable = schemaModule.documents;
  });

  afterAll(async () => {
    await database
      .delete(documentsTable)
      .where(like(documentsTable.filename, `document-test-${suffix}%`));
  });

  it('creates and reads a document', async () => {
    const document = await repository.createDocument({
      filename,
      extractedText: 'Extracted document text.',
    });

    expect(document.id).toEqual(expect.any(String));
    expect(document.filename).toBe(filename);
    expect(document.status).toBe('pending');
    expect(document.extractedText).toBe('Extracted document text.');
    expect(document.processedChunks).toBe(0);
    expect(document.createdAt).toBeInstanceOf(Date);
    await expect(repository.getDocumentById(document.id)).resolves.toEqual(document);
  });

  it('returns null for a missing document', async () => {
    await expect(repository.getDocumentById(randomUUID())).resolves.toBeNull();
  });
});
