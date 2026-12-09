import { describe, expect, it } from 'vitest';

import type { FactSearchCandidate } from '@/db/retrieval';

import { rankFacts, scoreFact, type RankingPolicy } from '@/core/retrieval/ranking';

const NOW = new Date('2026-01-01T00:00:00.000Z');
const DAY_MS = 24 * 60 * 60 * 1000;

const POLICY: RankingPolicy = {
  weights: {
    relevance: 0.5,
    importance: 0.25,
    recency: 0.15,
    usage: 0.1,
  },
  recencyHalfLifeDays: 180,
  usageCap: 10,
};

function makeCandidate(overrides: Partial<FactSearchCandidate> = {}): FactSearchCandidate {
  return {
    id: 'a',
    text: 'I live in Pune.',
    importance: 3,
    useCount: 0,
    createdAt: NOW,
    lastUsedAt: null,
    relevance: 0,
    ...overrides,
  };
}

describe('scoreFact', () => {
  it('gives a perfect fact a score of 1', () => {
    const fact = makeCandidate({
      relevance: 1,
      importance: 5,
      useCount: 10,
      createdAt: NOW,
    });

    expect(scoreFact(fact, NOW, POLICY)).toBeCloseTo(1);
  });

  it('halves recency after one half-life', () => {
    const fact = makeCandidate({
      createdAt: new Date(NOW.getTime() - 180 * DAY_MS),
    });
    const recencyOnly: RankingPolicy = {
      ...POLICY,
      weights: { relevance: 0, importance: 0, recency: 1, usage: 0 },
    };

    expect(scoreFact(fact, NOW, recencyOnly)).toBeCloseTo(0.5);
  });

  it('uses the last-used time when available', () => {
    const fact = makeCandidate({
      createdAt: new Date(NOW.getTime() - 180 * DAY_MS),
      lastUsedAt: NOW,
    });
    const recencyOnly: RankingPolicy = {
      ...POLICY,
      weights: { relevance: 0, importance: 0, recency: 1, usage: 0 },
    };

    expect(scoreFact(fact, NOW, recencyOnly)).toBeCloseTo(1);
  });

  it('caps usage at the configured limit', () => {
    const fact = makeCandidate({ useCount: 20 });
    const usageOnly: RankingPolicy = {
      ...POLICY,
      weights: { relevance: 0, importance: 0, recency: 0, usage: 1 },
    };

    expect(scoreFact(fact, NOW, usageOnly)).toBeCloseTo(1);
  });

  it('clamps relevance to the 0-1 range', () => {
    const fact = makeCandidate({ relevance: 2 });
    const relevanceOnly: RankingPolicy = {
      ...POLICY,
      weights: { relevance: 1, importance: 0, recency: 0, usage: 0 },
    };

    expect(scoreFact(fact, NOW, relevanceOnly)).toBeCloseTo(1);
  });
});

describe('rankFacts', () => {
  it('sorts by weighted score', () => {
    const relevant = makeCandidate({
      id: 'a',
      relevance: 1,
      importance: 1,
    });
    const important = makeCandidate({
      id: 'b',
      relevance: 0.1,
      importance: 5,
    });

    const ranked = rankFacts([important, relevant], NOW, POLICY);

    expect(ranked.map((fact) => fact.id)).toEqual(['a', 'b']);
    expect(ranked[0]?.score).toBeGreaterThan(ranked[1]?.score ?? 0);
  });
});
