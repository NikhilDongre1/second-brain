import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/core/retrieval/service', () => ({ findRelevantFacts: vi.fn() }));
vi.mock('@/db/facts', () => ({ recordFactUsage: vi.fn() }));
vi.mock('@/llm', () => ({ getLlmProvider: vi.fn() }));

import { askQuestion, askQuestionSchema, type AskQuestionInput } from '@/core/ask/service';
import { findRelevantFacts } from '@/core/retrieval/service';
import { recordFactUsage } from '@/db/facts';
import type { LlmTextRequest, LlmProvider } from '@/llm/provider';
import { config } from '@/lib/config';

const NOW = new Date('2026-01-01T00:00:00.000Z');

const facts = [
  {
    id: 'fact-1',
    text: 'I run marathons.',
    importance: 5,
    useCount: 0,
    createdAt: NOW,
    lastUsedAt: null,
    relevance: 1,
    score: 0.95,
  },
];

const findRelevantFactsMock = vi.mocked(findRelevantFacts);
const recordFactUsageMock = vi.mocked(recordFactUsage);

function providerCapturing(requests: LlmTextRequest[]): LlmProvider {
  return {
    async generateText(request) {
      requests.push(request);
      return 'I run marathons.';
    },
    async generateJson() {
      throw new Error('Not used');
    },
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  findRelevantFactsMock.mockResolvedValue(facts);
});

describe('askQuestion', () => {
  it('limits output tokens and includes history in the prompt', async () => {
    const requests: LlmTextRequest[] = [];
    const input: AskQuestionInput = {
      question: 'What do I run?',
      history: [
        { role: 'user', content: 'Tell me about my hobbies.' },
        { role: 'assistant', content: 'You enjoy running.' },
      ],
    };

    const outcome = await askQuestion(input, {
      visibility: 'public',
      provider: providerCapturing(requests),
    });

    expect(outcome).toEqual({
      ok: true,
      result: { answer: 'I run marathons.', sources: ['fact-1'] },
    });
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({
      temperature: 0,
      maxOutputTokens: config.publicApi.maxOutputTokens,
    });
    expect(requests[0]?.prompt).toContain('Conversation so far:');
    expect(requests[0]?.prompt).toContain('User: Tell me about my hobbies.');
    expect(requests[0]?.prompt).toContain('Assistant: You enjoy running.');
    expect(requests[0]?.prompt).toContain('Question: What do I run?');
    expect(recordFactUsageMock).toHaveBeenCalledWith(['fact-1']);
  });

  it('rejects questions over the limit', () => {
    const result = askQuestionSchema.safeParse({
      question: 'a'.repeat(config.publicApi.maxQuestionLength + 1),
    });

    expect(result.success).toBe(false);
  });

  it('rejects history over the limit', () => {
    const result = askQuestionSchema.safeParse({
      question: 'What do I run?',
      history: Array.from({ length: config.publicApi.maxHistoryMessages + 1 }, () => ({
        role: 'user',
        content: 'Earlier question',
      })),
    });

    expect(result.success).toBe(false);
  });
});
