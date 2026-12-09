import type { FactSearchCandidate } from '@/db/retrieval';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface RetrievalWeights {
  relevance: number;
  importance: number;
  recency: number;
  usage: number;
}

export interface RankingPolicy {
  weights: RetrievalWeights;
  recencyHalfLifeDays: number;
  usageCap: number;
}

export type RankedFact = FactSearchCandidate & { score: number };

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function scoreFact(fact: FactSearchCandidate, now: Date, policy: RankingPolicy): number {
  const relevance = clamp(fact.relevance, 0, 1);
  const importance = clamp(fact.importance / 5, 0, 1);
  const usage = clamp(fact.useCount / policy.usageCap, 0, 1);

  // Recently used facts are fresher than facts that were only recently created.
  const referenceDate = fact.lastUsedAt ?? fact.createdAt;
  const ageDays = Math.max(0, (now.getTime() - referenceDate.getTime()) / MS_PER_DAY);
  const recency = 2 ** (-ageDays / policy.recencyHalfLifeDays);

  return (
    relevance * policy.weights.relevance +
    importance * policy.weights.importance +
    recency * policy.weights.recency +
    usage * policy.weights.usage
  );
}

export function rankFacts(
  facts: FactSearchCandidate[],
  now: Date,
  policy: RankingPolicy,
): RankedFact[] {
  return facts
    .map((fact) => ({ ...fact, score: scoreFact(fact, now, policy) }))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}
