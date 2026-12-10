import { z } from 'zod';

import {
  createFact,
  getFactById,
  listFactTextsByStatuses,
  listFacts,
  setFactStatus,
  updateFact,
} from '@/db/facts';
import type { Fact, FactVisibility } from '@/db/schema';
import { config } from '@/lib/config';

import { buildSupersedePatch, evaluateQualityGate, isDuplicate } from './rules';

const candidateFactSchema = z.object({
  text: z.string().trim().min(1),
  sourceType: z.enum(['chat', 'document']),
  sourceRef: z.string().trim().min(1).nullish(),
  importance: z.number().int().min(1).max(5),
  confidence: z.number().min(0).max(1),
  reason: z.string().trim().min(1).nullish(),
  visibility: z.enum(['private', 'public']).default('private'),
});

const idSchema = z.uuid();
const visibilitySchema = z.enum(['private', 'public']);

export const listFactsQuerySchema = z.object({
  status: z.enum(['pending', 'active', 'superseded', 'rejected']).optional(),
  visibility: visibilitySchema.optional(),
  limit: z.coerce.number().int().min(1).max(config.pagination.maxLimit).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});

export const editFactSchema = z
  .object({
    text: z.string().trim().min(1).optional(),
    importance: z.number().int().min(1).max(5).optional(),
    confidence: z.number().min(0).max(1).optional(),
    reason: z.string().trim().min(1).nullable().optional(),
    visibility: visibilitySchema.optional(),
  })
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: 'At least one field is required',
  });

export type CandidateFactInput = z.input<typeof candidateFactSchema>;
export type ListFactsQueryInput = z.input<typeof listFactsQuerySchema>;
export type EditFactInput = z.input<typeof editFactSchema>;

export type SafeFact = Pick<
  Fact,
  | 'id'
  | 'text'
  | 'sourceType'
  | 'sourceRef'
  | 'visibility'
  | 'importance'
  | 'confidence'
  | 'reason'
  | 'status'
  | 'supersededBy'
  | 'createdAt'
  | 'updatedAt'
  | 'lastUsedAt'
  | 'useCount'
>;

export interface OwnerFactList {
  items: SafeFact[];
  total: number;
}

export function toSafeFact(fact: Fact): SafeFact {
  return {
    id: fact.id,
    text: fact.text,
    sourceType: fact.sourceType,
    sourceRef: fact.sourceRef,
    visibility: fact.visibility,
    importance: fact.importance,
    confidence: fact.confidence,
    reason: fact.reason,
    status: fact.status,
    supersededBy: fact.supersededBy,
    createdAt: fact.createdAt,
    updatedAt: fact.updatedAt,
    lastUsedAt: fact.lastUsedAt,
    useCount: fact.useCount,
  };
}

export interface AddCandidateOptions {
  forcePending?: boolean;
}

export type AddCandidateOutcome = { outcome: 'created'; fact: Fact } | { outcome: 'duplicate' };

export type FactActionOutcome =
  | { outcome: 'updated'; fact: Fact }
  | { outcome: 'not_found' }
  | { outcome: 'invalid_status'; fact: Fact };

export type SupersedeOutcome =
  | { outcome: 'superseded'; fact: Fact }
  | { outcome: 'not_found'; missing: 'target' | 'replacement' }
  | { outcome: 'invalid_status'; fact: Fact }
  | { outcome: 'invalid_replacement'; replacement: Fact };

export async function addCandidateFact(
  input: CandidateFactInput,
  options: AddCandidateOptions = {},
): Promise<AddCandidateOutcome> {
  const candidate = candidateFactSchema.parse(input);

  // Terminal facts must not block learning the same text again later.
  const existingTexts = await listFactTextsByStatuses(['active', 'pending']);

  if (isDuplicate(candidate.text, existingTexts)) {
    return { outcome: 'duplicate' };
  }

  const fact = await createFact({
    text: candidate.text,
    sourceType: candidate.sourceType,
    sourceRef: candidate.sourceRef ?? null,
    visibility: candidate.visibility,
    importance: candidate.importance,
    confidence: candidate.confidence,
    reason: candidate.reason ?? null,
    status: options.forcePending ? 'pending' : evaluateQualityGate(candidate),
  });

  return { outcome: 'created', fact };
}

export async function listOwnerFacts(input: ListFactsQueryInput = {}): Promise<OwnerFactList> {
  const query = listFactsQuerySchema.parse(input);
  const result = await listFacts(query);

  return { items: result.items.map(toSafeFact), total: result.total };
}

export async function editFact(idInput: string, input: EditFactInput): Promise<FactActionOutcome> {
  const id = idSchema.parse(idInput);
  const patch = editFactSchema.parse(input);
  const fact = await getFactById(id);

  if (!fact) {
    return { outcome: 'not_found' };
  }

  if (fact.status !== 'active' && fact.status !== 'pending') {
    return { outcome: 'invalid_status', fact };
  }

  const updated = await updateFact(id, patch);
  return updated ? { outcome: 'updated', fact: updated } : { outcome: 'not_found' };
}

async function updateStatusIfPending(
  idInput: string,
  status: 'active' | 'rejected',
): Promise<FactActionOutcome> {
  const id = idSchema.parse(idInput);
  const fact = await getFactById(id);

  if (!fact) {
    return { outcome: 'not_found' };
  }

  if (fact.status !== 'pending') {
    return { outcome: 'invalid_status', fact };
  }

  const updated = await setFactStatus(id, status);
  return updated ? { outcome: 'updated', fact: updated } : { outcome: 'not_found' };
}

export function approveFact(id: string): Promise<FactActionOutcome> {
  return updateStatusIfPending(id, 'active');
}

export function rejectFact(id: string): Promise<FactActionOutcome> {
  return updateStatusIfPending(id, 'rejected');
}

export async function changeVisibility(
  idInput: string,
  visibilityInput: FactVisibility,
): Promise<FactActionOutcome> {
  const id = idSchema.parse(idInput);
  const visibility = visibilitySchema.parse(visibilityInput);
  const fact = await getFactById(id);

  if (!fact) {
    return { outcome: 'not_found' };
  }

  if (fact.status !== 'active' && fact.status !== 'pending') {
    return { outcome: 'invalid_status', fact };
  }

  const updated = await updateFact(id, { visibility });
  return updated ? { outcome: 'updated', fact: updated } : { outcome: 'not_found' };
}

export async function supersedeFact(
  targetIdInput: string,
  replacementIdInput: string,
): Promise<SupersedeOutcome> {
  const targetId = idSchema.parse(targetIdInput);
  const replacementId = idSchema.parse(replacementIdInput);

  const [target, replacement] = await Promise.all([
    getFactById(targetId),
    getFactById(replacementId),
  ]);

  if (!target) {
    return { outcome: 'not_found', missing: 'target' };
  }

  if (!replacement) {
    return { outcome: 'not_found', missing: 'replacement' };
  }

  const patch = buildSupersedePatch(target, replacement.id);

  if (!patch) {
    if (target.id === replacement.id) {
      return { outcome: 'invalid_replacement', replacement };
    }

    return { outcome: 'invalid_status', fact: target };
  }

  // A pending or rejected fact cannot replace trusted knowledge.
  if (replacement.status !== 'active') {
    return { outcome: 'invalid_replacement', replacement };
  }

  const updated = await setFactStatus(target.id, patch.status, patch.supersededBy);
  return updated
    ? { outcome: 'superseded', fact: updated }
    : { outcome: 'not_found', missing: 'target' };
}
