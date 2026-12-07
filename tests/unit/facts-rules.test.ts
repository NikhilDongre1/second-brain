import { describe, expect, it } from 'vitest';

import {
  buildSupersedePatch,
  evaluateQualityGate,
  isDuplicate,
  type QualityThresholds,
} from '@/core/facts/rules';

describe('evaluateQualityGate', () => {
  it('returns active at the active threshold', () => {
    expect(evaluateQualityGate({ importance: 4, confidence: 0.8 })).toBe('active');
  });

  it('returns active above the active threshold', () => {
    expect(evaluateQualityGate({ importance: 5, confidence: 1 })).toBe('active');
  });

  it('returns pending when importance meets pending but not active', () => {
    expect(evaluateQualityGate({ importance: 3, confidence: 0.9 })).toBe('pending');
  });

  it('returns pending when confidence meets pending but not active', () => {
    expect(evaluateQualityGate({ importance: 5, confidence: 0.6 })).toBe('pending');
  });

  it('returns pending at the pending threshold', () => {
    expect(evaluateQualityGate({ importance: 3, confidence: 0.5 })).toBe('pending');
  });

  it('returns rejected when importance is below pending', () => {
    expect(evaluateQualityGate({ importance: 2, confidence: 1 })).toBe('rejected');
  });

  it('returns rejected when confidence is below pending', () => {
    expect(evaluateQualityGate({ importance: 5, confidence: 0.4 })).toBe('rejected');
  });

  it('uses provided thresholds', () => {
    const thresholds: QualityThresholds = {
      active: { minImportance: 5, minConfidence: 0.9 },
      pending: { minImportance: 2, minConfidence: 0.2 },
    };

    expect(evaluateQualityGate({ importance: 4, confidence: 0.8 }, thresholds)).toBe('pending');
    expect(evaluateQualityGate({ importance: 1, confidence: 1 }, thresholds)).toBe('rejected');
  });
});

describe('isDuplicate', () => {
  it('matches exact text after case, whitespace, and trailing punctuation normalization', () => {
    expect(isDuplicate('I live in Pune.', ['  i LIVE   in pune  '])).toBe(true);
  });

  it('matches across compatible Unicode forms', () => {
    expect(isDuplicate('ＡＢＣ', ['abc'])).toBe(true);
  });

  it('returns false for different text', () => {
    expect(isDuplicate('I live in Pune', ['I live in Mumbai'])).toBe(false);
  });

  it('returns false when there are no existing texts', () => {
    expect(isDuplicate('I live in Pune', [])).toBe(false);
  });

  it('returns false for blank candidates', () => {
    expect(isDuplicate('   ', [''])).toBe(false);
  });

  it('preserves meaningful punctuation inside the fact', () => {
    expect(isDuplicate('I like C++', ['I like C'])).toBe(false);
  });

  it('accepts an iterable of existing texts', () => {
    expect(isDuplicate('Pune', new Set(['Mumbai', 'Pune.']))).toBe(true);
  });
});

describe('buildSupersedePatch', () => {
  it('builds a patch for an active target', () => {
    expect(buildSupersedePatch({ id: 'old', status: 'active' }, 'replacement')).toEqual({
      status: 'superseded',
      supersededBy: 'replacement',
    });
  });

  it('builds a patch for a pending target', () => {
    expect(buildSupersedePatch({ id: 'old', status: 'pending' }, 'replacement')).toEqual({
      status: 'superseded',
      supersededBy: 'replacement',
    });
  });

  it('returns null for a rejected target', () => {
    expect(buildSupersedePatch({ id: 'old', status: 'rejected' }, 'replacement')).toBeNull();
  });

  it('returns null for an already superseded target', () => {
    expect(buildSupersedePatch({ id: 'old', status: 'superseded' }, 'replacement')).toBeNull();
  });

  it('returns null when the replacement is the target itself', () => {
    expect(buildSupersedePatch({ id: 'old', status: 'active' }, 'old')).toBeNull();
  });
});
