import { searchActiveFacts } from '@/db/retrieval';
import type { FactVisibility } from '@/db/schema';
import { config } from '@/lib/config';

import { rankFacts, type RankedFact } from './ranking';

export interface FindRelevantFactsOptions {
  visibility: FactVisibility | 'all';
}

export async function findRelevantFacts(
  question: string,
  options: FindRelevantFactsOptions,
): Promise<RankedFact[]> {
  const searchText = question.trim();

  if (searchText.length === 0) {
    return [];
  }

  const candidates = await searchActiveFacts(searchText, {
    visibility: options.visibility,
    limit: config.retrieval.candidateLimit,
  });

  return rankFacts(candidates, new Date(), config.retrieval).slice(0, config.retrieval.resultLimit);
}
