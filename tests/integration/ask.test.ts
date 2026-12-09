import 'dotenv/config';

import { randomUUID } from 'node:crypto';

import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { Fact } from '@/db/schema';
import type { LlmProvider } from '@/llm/provider';

import { databaseAvailable } from '../helpers/database';

const suffix = randomUUID().replace(/-/g, '');
const marker = `asktest${suffix}`;
const sourceRef = `ask-test-${suffix}`;

let repository!: typeof import('@/db/facts');
let database!: (typeof import('@/db/client'))['db'];
let factsTable!: (typeof import('@/db/schema'))['facts'];
let askQuestion!: (typeof import('@/core/ask/service'))['askQuestion'];

const baseInput = {
  sourceType: 'chat' as const,
  sourceRef,
  confidence: 0.9,
  status: 'active' as const,
};

async function create(overrides: Partial<Fact>): Promise<Fact> {
  return repository.createFact({
    ...baseInput,
    text: `${marker} fact`,
    importance: 5,
    ...overrides,
  });
}

describe.skipIf(!databaseAvailable)('public ask', () => {
  beforeAll(async () => {
    const [clientModule, repositoryModule, schemaModule, serviceModule] = await Promise.all([
      import('@/db/client'),
      import('@/db/facts'),
      import('@/db/schema'),
      import('@/core/ask/service'),
    ]);

    database = clientModule.db;
    repository = repositoryModule;
    factsTable = schemaModule.facts;
    askQuestion = serviceModule.askQuestion;
  });

  afterAll(async () => {
    await database.delete(factsTable).where(eq(factsTable.sourceRef, sourceRef));
  });

  it('never sends private fact text to the LLM for a public ask', async () => {
    const publicText = `${marker} I run marathons.`;
    const privateText = `${marker} My private address is 42 Secret Lane.`;
    const publicFact = await create({
      text: publicText,
      importance: 5,
      visibility: 'public',
    });
    const privateFact = await create({
      text: privateText,
      importance: 5,
      visibility: 'private',
    });

    const prompts: string[] = [];
    const provider: LlmProvider = {
      generateText: async (request) => {
        prompts.push(request.prompt);
        return 'I run marathons.';
      },
      generateJson: async () => {
        throw new Error('Not used');
      },
    };

    const outcome = await askQuestion(
      { question: `${marker} what do I run?` },
      { visibility: 'public', provider },
    );

    if (!outcome.ok) {
      throw new Error('Expected ask to succeed');
    }

    expect(outcome.result.answer).toBe('I run marathons.');
    expect(outcome.result.sources).toEqual([publicFact.id]);
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain(publicText);
    expect(prompts[0]).not.toContain(privateText);
    expect(prompts[0]).not.toContain('42 Secret Lane');

    const publicAfter = await repository.getFactById(publicFact.id);
    const privateAfter = await repository.getFactById(privateFact.id);

    expect(publicAfter?.useCount).toBe(1);
    expect(publicAfter?.lastUsedAt).toBeInstanceOf(Date);
    expect(privateAfter?.useCount).toBe(0);
    expect(privateAfter?.lastUsedAt).toBeNull();
  }, 15_000);
});
