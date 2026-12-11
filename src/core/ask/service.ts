import { z } from 'zod';

import { findRelevantFacts } from '@/core/retrieval/service';
import { recordFactUsage } from '@/db/facts';
import type { FactVisibility } from '@/db/schema';
import { getLlmProvider } from '@/llm';
import { LlmError } from '@/llm/errors';
import type { LlmProvider } from '@/llm/provider';
import { buildAnswerPrompt } from '@/llm/prompts/answer';
import { config } from '@/lib/config';

const historyMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1).max(config.publicApi.maxHistoryMessageLength),
});

export const askQuestionSchema = z.object({
  question: z.string().trim().min(1).max(config.publicApi.maxQuestionLength),
  history: z.array(historyMessageSchema).max(config.publicApi.maxHistoryMessages).default([]),
});

export type AskQuestionInput = z.input<typeof askQuestionSchema>;

export interface AskOptions {
  visibility: FactVisibility | 'all';
  provider?: LlmProvider;
}

export interface AskResult {
  answer: string;
  sources: string[];
}

export type AskOutcome = { ok: true; result: AskResult } | { ok: false; error: 'llm_failed' };

export async function askQuestion(
  input: AskQuestionInput,
  options: AskOptions,
): Promise<AskOutcome> {
  const { question, history } = askQuestionSchema.parse(input);
  const provider = options.provider ?? getLlmProvider();
  const facts = await findRelevantFacts(question, { visibility: options.visibility });

  let answer: string;

  try {
    answer = await provider.generateText({
      prompt: buildAnswerPrompt({
        question,
        facts: facts.map((fact) => fact.text),
        history,
      }),
      temperature: 0,
      maxOutputTokens: config.publicApi.maxOutputTokens,
    });
  } catch (error) {
    if (error instanceof LlmError) {
      return { ok: false, error: 'llm_failed' };
    }

    throw error;
  }

  if (facts.length > 0) {
    await recordFactUsage(facts.map((fact) => fact.id));
  }

  return {
    ok: true,
    result: {
      answer: answer.trim(),
      sources: facts.map((fact) => fact.id),
    },
  };
}
