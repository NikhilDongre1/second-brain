import type { FactStatus } from '@/db/schema';
import { config } from '@/lib/config';

export type GateStatus = Extract<FactStatus, 'active' | 'pending' | 'rejected'>;

export interface QualityInput {
  importance: number;
  confidence: number;
}

export interface QualityThresholds {
  active: {
    minImportance: number;
    minConfidence: number;
  };
  pending: {
    minImportance: number;
    minConfidence: number;
  };
}

export function evaluateQualityGate(
  { importance, confidence }: QualityInput,
  thresholds: QualityThresholds = config.facts.qualityGate,
): GateStatus {
  if (
    importance >= thresholds.active.minImportance &&
    confidence >= thresholds.active.minConfidence
  ) {
    return 'active';
  }

  if (
    importance >= thresholds.pending.minImportance &&
    confidence >= thresholds.pending.minConfidence
  ) {
    return 'pending';
  }

  return 'rejected';
}

// Semantic similarity is deferred to the LLM; this catches exact repeats.
function normalizeFactText(text: string): string {
  return text
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[.!?]+$/, '');
}

export function isDuplicate(candidateText: string, existingTexts: Iterable<string>): boolean {
  const normalizedCandidate = normalizeFactText(candidateText);

  if (normalizedCandidate.length === 0) {
    return false;
  }

  for (const existingText of existingTexts) {
    if (normalizeFactText(existingText) === normalizedCandidate) {
      return true;
    }
  }

  return false;
}

export interface SupersedeTarget {
  id: string;
  status: FactStatus;
}

export interface SupersedePatch {
  status: 'superseded';
  supersededBy: string;
}

// The caller decides that a contradiction exists; this only guards the state change.
export function buildSupersedePatch(
  target: SupersedeTarget,
  replacementId: string,
): SupersedePatch | null {
  if (target.id === replacementId) {
    return null;
  }

  // Rejected and superseded facts are terminal, so they must not be superseded again.
  if (target.status !== 'active' && target.status !== 'pending') {
    return null;
  }

  return { status: 'superseded', supersededBy: replacementId };
}
