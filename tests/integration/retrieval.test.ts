import 'dotenv/config';

import { randomUUID } from 'node:crypto';

import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { Fact } from '@/db/schema';

import { databaseAvailable } from '../helpers/database';

const suffix = randomUUID().replace(/-/g, '');
const marker = `retrieval${suffix}`;
const sourceRef = `retrieval-test-${suffix}`;

let repository!: typeof import('@/db/facts');
let database!: (typeof import('@/db/client'))['db'];
let factsTable!: (typeof import('@/db/schema'))['facts'];
let findRelevantFacts!: (typeof import('@/core/retrieval/service'))['findRelevantFacts'];

const baseInput = {
  sourceType: 'chat' as const,
  sourceRef,
  confidence: 0.9,
};

async function create(overrides: Partial<Fact>): Promise<Fact> {
  return repository.createFact({
    ...baseInput,
    text: `${marker} fact`,
    importance: 3,
    ...overrides,
  });
}

describe.skipIf(!databaseAvailable)('retrieval search', () => {
  beforeAll(async () => {
    const [clientModule, repositoryModule, schemaModule, serviceModule] = await Promise.all([
      import('@/db/client'),
      import('@/db/facts'),
      import('@/db/schema'),
      import('@/core/retrieval/service'),
    ]);

    database = clientModule.db;
    repository = repositoryModule;
    factsTable = schemaModule.facts;
    findRelevantFacts = serviceModule.findRelevantFacts;
  });

  afterAll(async () => {
    await database.delete(factsTable).where(eq(factsTable.sourceRef, sourceRef));
  });

  it('filters active and visible facts in SQL and ranks matches', async () => {
    const publicImportant = await create({
      text: `${marker} public important fact`,
      importance: 5,
      visibility: 'public',
      status: 'active',
    });
    const publicTrivial = await create({
      text: `${marker} public trivial fact`,
      importance: 1,
      visibility: 'public',
      status: 'active',
    });
    const privateActive = await create({
      text: `${marker} private active fact`,
      importance: 5,
      visibility: 'private',
      status: 'active',
    });
    const publicPending = await create({
      text: `${marker} public pending fact`,
      importance: 5,
      visibility: 'public',
      status: 'pending',
    });

    const publicResults = await findRelevantFacts(marker, { visibility: 'public' });
    const publicIds = publicResults.map((fact) => fact.id);

    expect(publicIds).toContain(publicImportant.id);
    expect(publicIds).toContain(publicTrivial.id);
    expect(publicIds).not.toContain(privateActive.id);
    expect(publicIds).not.toContain(publicPending.id);
    expect(publicIds[0]).toBe(publicImportant.id);
    expect(publicResults[0]?.score).toBeGreaterThan(0);

    const allResults = await findRelevantFacts(marker, { visibility: 'all' });
    const allIds = allResults.map((fact) => fact.id);

    expect(allIds).toContain(privateActive.id);
    expect(allIds).not.toContain(publicPending.id);
  }, 15_000);
});
