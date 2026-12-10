import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Fact } from '@/db/schema';

vi.mock('@/db/facts', () => ({
  createFact: vi.fn(),
  getFactById: vi.fn(),
  listFactTextsByStatuses: vi.fn(),
  setFactStatus: vi.fn(),
  updateFact: vi.fn(),
}));

import {
  addCandidateFact,
  approveFact,
  changeVisibility,
  rejectFact,
  supersedeFact,
  type CandidateFactInput,
} from '@/core/facts/service';
import {
  createFact,
  getFactById,
  listFactTextsByStatuses,
  setFactStatus,
  updateFact,
} from '@/db/facts';

const TARGET_ID = '11111111-1111-4111-8111-111111111111';
const REPLACEMENT_ID = '22222222-2222-4222-8222-222222222222';
const MISSING_ID = '33333333-3333-4333-8333-333333333333';

const baseCandidate: CandidateFactInput = {
  text: 'I live in Pune',
  sourceType: 'chat',
  importance: 4,
  confidence: 0.9,
};

function makeFact(overrides: Partial<Fact> = {}): Fact {
  const now = new Date('2026-01-01T00:00:00.000Z');

  return {
    id: TARGET_ID,
    text: 'I live in Pune',
    sourceType: 'chat',
    sourceRef: null,
    visibility: 'private',
    importance: 4,
    confidence: 0.9,
    reason: null,
    status: 'pending',
    supersededBy: null,
    createdAt: now,
    updatedAt: now,
    lastUsedAt: null,
    useCount: 0,
    search: '',
    ...overrides,
  };
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe('addCandidateFact', () => {
  it('creates an active fact when quality passes', async () => {
    const created = makeFact({ status: 'active' });
    vi.mocked(listFactTextsByStatuses).mockResolvedValue([]);
    vi.mocked(createFact).mockResolvedValue(created);

    await expect(addCandidateFact(baseCandidate)).resolves.toEqual({
      outcome: 'created',
      fact: created,
    });

    expect(listFactTextsByStatuses).toHaveBeenCalledWith(['active', 'pending']);
    expect(createFact).toHaveBeenCalledWith({
      text: 'I live in Pune',
      sourceType: 'chat',
      sourceRef: null,
      visibility: 'private',
      importance: 4,
      confidence: 0.9,
      reason: null,
      status: 'active',
    });
  });

  it('forces a high-quality document fact to pending', async () => {
    const created = makeFact({ status: 'pending', sourceType: 'document' });
    vi.mocked(listFactTextsByStatuses).mockResolvedValue([]);
    vi.mocked(createFact).mockResolvedValue(created);

    await addCandidateFact(
      {
        ...baseCandidate,
        sourceType: 'document',
        importance: 5,
        confidence: 1,
      },
      { forcePending: true },
    );

    expect(createFact).toHaveBeenCalledWith(
      expect.objectContaining({ sourceType: 'document', status: 'pending' }),
    );
  });

  it('creates a pending fact at borderline quality', async () => {
    const created = makeFact({ status: 'pending' });
    vi.mocked(listFactTextsByStatuses).mockResolvedValue([]);
    vi.mocked(createFact).mockResolvedValue(created);

    await expect(
      addCandidateFact({ ...baseCandidate, importance: 3, confidence: 0.6 }),
    ).resolves.toEqual({ outcome: 'created', fact: created });

    expect(createFact).toHaveBeenCalledWith(expect.objectContaining({ status: 'pending' }));
  });

  it('saves rejected facts for audit', async () => {
    const created = makeFact({ status: 'rejected' });
    vi.mocked(listFactTextsByStatuses).mockResolvedValue([]);
    vi.mocked(createFact).mockResolvedValue(created);

    await expect(
      addCandidateFact({ ...baseCandidate, importance: 2, confidence: 0.2 }),
    ).resolves.toEqual({ outcome: 'created', fact: created });

    expect(createFact).toHaveBeenCalledWith(expect.objectContaining({ status: 'rejected' }));
  });

  it('defaults to private and preserves explicit public visibility', async () => {
    const created = makeFact({ status: 'active', visibility: 'public' });
    vi.mocked(listFactTextsByStatuses).mockResolvedValue([]);
    vi.mocked(createFact).mockResolvedValue(created);

    await addCandidateFact({ ...baseCandidate, visibility: 'public' });

    expect(createFact).toHaveBeenCalledWith(expect.objectContaining({ visibility: 'public' }));
  });

  it('skips duplicates across active and pending facts', async () => {
    vi.mocked(listFactTextsByStatuses).mockResolvedValue(['  I LIVE IN PUNE. ']);

    await expect(addCandidateFact(baseCandidate)).resolves.toEqual({ outcome: 'duplicate' });

    expect(createFact).not.toHaveBeenCalled();
  });

  it('rejects invalid candidate input before touching the repository', async () => {
    await expect(addCandidateFact({ ...baseCandidate, text: '   ' })).rejects.toThrow();
    await expect(addCandidateFact({ ...baseCandidate, importance: 6 })).rejects.toThrow();

    expect(listFactTextsByStatuses).not.toHaveBeenCalled();
    expect(createFact).not.toHaveBeenCalled();
  });
});

describe('approveFact and rejectFact', () => {
  it('approves a pending fact', async () => {
    const pending = makeFact();
    const active = makeFact({ status: 'active' });
    vi.mocked(getFactById).mockResolvedValue(pending);
    vi.mocked(setFactStatus).mockResolvedValue(active);

    await expect(approveFact(TARGET_ID)).resolves.toEqual({ outcome: 'updated', fact: active });

    expect(setFactStatus).toHaveBeenCalledWith(TARGET_ID, 'active');
  });

  it('rejects a pending fact', async () => {
    const pending = makeFact();
    const rejected = makeFact({ status: 'rejected' });
    vi.mocked(getFactById).mockResolvedValue(pending);
    vi.mocked(setFactStatus).mockResolvedValue(rejected);

    await expect(rejectFact(TARGET_ID)).resolves.toEqual({
      outcome: 'updated',
      fact: rejected,
    });

    expect(setFactStatus).toHaveBeenCalledWith(TARGET_ID, 'rejected');
  });

  it('does not approve or reject non-pending facts', async () => {
    const active = makeFact({ status: 'active' });
    vi.mocked(getFactById).mockResolvedValue(active);

    await expect(approveFact(TARGET_ID)).resolves.toEqual({
      outcome: 'invalid_status',
      fact: active,
    });
    expect(setFactStatus).not.toHaveBeenCalled();
  });

  it('returns not found when the fact is missing', async () => {
    vi.mocked(getFactById).mockResolvedValue(null);

    await expect(approveFact(MISSING_ID)).resolves.toEqual({ outcome: 'not_found' });
    expect(setFactStatus).not.toHaveBeenCalled();
  });
});

describe('changeVisibility', () => {
  it('changes visibility for a pending fact', async () => {
    const pending = makeFact();
    const updated = makeFact({ visibility: 'public' });
    vi.mocked(getFactById).mockResolvedValue(pending);
    vi.mocked(updateFact).mockResolvedValue(updated);

    await expect(changeVisibility(TARGET_ID, 'public')).resolves.toEqual({
      outcome: 'updated',
      fact: updated,
    });

    expect(updateFact).toHaveBeenCalledWith(TARGET_ID, { visibility: 'public' });
  });

  it('refuses terminal facts', async () => {
    const rejected = makeFact({ status: 'rejected' });
    vi.mocked(getFactById).mockResolvedValue(rejected);

    await expect(changeVisibility(TARGET_ID, 'public')).resolves.toEqual({
      outcome: 'invalid_status',
      fact: rejected,
    });

    expect(updateFact).not.toHaveBeenCalled();
  });

  it('returns not found when the fact is missing', async () => {
    vi.mocked(getFactById).mockResolvedValue(null);

    await expect(changeVisibility(MISSING_ID, 'public')).resolves.toEqual({
      outcome: 'not_found',
    });
    expect(updateFact).not.toHaveBeenCalled();
  });
});

describe('supersedeFact', () => {
  it('supersedes a target with an active replacement', async () => {
    const target = makeFact({ status: 'active' });
    const replacement = makeFact({ id: REPLACEMENT_ID, status: 'active' });
    const superseded = makeFact({ status: 'superseded', supersededBy: REPLACEMENT_ID });
    vi.mocked(getFactById).mockResolvedValueOnce(target).mockResolvedValueOnce(replacement);
    vi.mocked(setFactStatus).mockResolvedValue(superseded);

    await expect(supersedeFact(TARGET_ID, REPLACEMENT_ID)).resolves.toEqual({
      outcome: 'superseded',
      fact: superseded,
    });

    expect(setFactStatus).toHaveBeenCalledWith(TARGET_ID, 'superseded', REPLACEMENT_ID);
  });

  it('refuses a terminal target', async () => {
    const target = makeFact({ status: 'rejected' });
    const replacement = makeFact({ id: REPLACEMENT_ID, status: 'active' });
    vi.mocked(getFactById).mockResolvedValueOnce(target).mockResolvedValueOnce(replacement);

    await expect(supersedeFact(TARGET_ID, REPLACEMENT_ID)).resolves.toEqual({
      outcome: 'invalid_status',
      fact: target,
    });

    expect(setFactStatus).not.toHaveBeenCalled();
  });

  it('refuses a non-active replacement', async () => {
    const target = makeFact({ status: 'active' });
    const replacement = makeFact({ id: REPLACEMENT_ID, status: 'pending' });
    vi.mocked(getFactById).mockResolvedValueOnce(target).mockResolvedValueOnce(replacement);

    await expect(supersedeFact(TARGET_ID, REPLACEMENT_ID)).resolves.toEqual({
      outcome: 'invalid_replacement',
      replacement,
    });

    expect(setFactStatus).not.toHaveBeenCalled();
  });

  it('refuses to supersede a fact with itself', async () => {
    const target = makeFact({ status: 'active' });
    vi.mocked(getFactById).mockResolvedValue(target);

    await expect(supersedeFact(TARGET_ID, TARGET_ID)).resolves.toEqual({
      outcome: 'invalid_replacement',
      replacement: target,
    });

    expect(setFactStatus).not.toHaveBeenCalled();
  });

  it('returns which fact is missing', async () => {
    const target = makeFact({ status: 'active' });
    const replacement = makeFact({ id: REPLACEMENT_ID, status: 'active' });

    vi.mocked(getFactById).mockResolvedValueOnce(null).mockResolvedValueOnce(replacement);
    await expect(supersedeFact(MISSING_ID, REPLACEMENT_ID)).resolves.toEqual({
      outcome: 'not_found',
      missing: 'target',
    });

    vi.mocked(getFactById).mockResolvedValueOnce(target).mockResolvedValueOnce(null);
    await expect(supersedeFact(TARGET_ID, MISSING_ID)).resolves.toEqual({
      outcome: 'not_found',
      missing: 'replacement',
    });
  });

  it('returns not found if the target disappears before the update', async () => {
    const target = makeFact({ status: 'active' });
    const replacement = makeFact({ id: REPLACEMENT_ID, status: 'active' });
    vi.mocked(getFactById).mockResolvedValueOnce(target).mockResolvedValueOnce(replacement);
    vi.mocked(setFactStatus).mockResolvedValue(null);

    await expect(supersedeFact(TARGET_ID, REPLACEMENT_ID)).resolves.toEqual({
      outcome: 'not_found',
      missing: 'target',
    });
  });
});
