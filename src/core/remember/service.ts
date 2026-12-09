import { z } from 'zod';

import { addCandidateFact } from '@/core/facts/service';
import type { Fact, FactStatus, FactVisibility } from '@/db/schema';
import { getLlmProvider } from '@/llm';
import { extractCandidateFacts } from '@/llm/prompts/facts';
import type { LlmProvider } from '@/llm/provider';
import { config } from '@/lib/config';

export const rememberInputSchema = z.object({
  text: z.string().trim().min(1).max(config.remember.maxTextLength),
});

export type RememberInput = z.input<typeof rememberInputSchema>;

export interface RememberedFact {
  id: string;
  text: string;
  status: FactStatus;
  visibility: FactVisibility;
  importance: number;
  confidence: number;
  reason: string | null;
  createdAt: Date;
}

export interface RememberResult {
  saved: RememberedFact[];
  queued: RememberedFact[];
  rejected: RememberedFact[];
  duplicates: string[];
}

export type RememberOutcome =
  { ok: true; result: RememberResult } | { ok: false; error: 'extraction_failed' };

function toRememberedFact(fact: Fact): RememberedFact {
  return {
    id: fact.id,
    text: fact.text,
    status: fact.status,
    visibility: fact.visibility,
    importance: fact.importance,
    confidence: fact.confidence,
    reason: fact.reason,
    createdAt: fact.createdAt,
  };
}

export async function rememberText(
  input: RememberInput,
  provider: LlmProvider = getLlmProvider(),
): Promise<RememberOutcome> {
  const { text } = rememberInputSchema.parse(input);
  const extraction = await extractCandidateFacts(provider, text);

  if (!extraction.ok) {
    return { ok: false, error: 'extraction_failed' };
  }

  const result: RememberResult = {
    saved: [],
    queued: [],
    rejected: [],
    duplicates: [],
  };

  for (const fact of extraction.facts) {
    const outcome = await addCandidateFact({
      text: fact.text,
      sourceType: 'chat',
      sourceRef: null,
      importance: fact.importance,
      confidence: fact.confidence,
      reason: fact.reason ?? null,
      visibility: 'private',
    });

    if (outcome.outcome === 'duplicate') {
      result.duplicates.push(fact.text);
      continue;
    }

    const remembered = toRememberedFact(outcome.fact);

    switch (outcome.fact.status) {
      case 'active':
        result.saved.push(remembered);
        break;
      case 'pending':
        result.queued.push(remembered);
        break;
      case 'rejected':
        result.rejected.push(remembered);
        break;
      default:
        throw new Error(`Unexpected remember status: ${outcome.fact.status}`);
    }
  }

  return { ok: true, result };
}
