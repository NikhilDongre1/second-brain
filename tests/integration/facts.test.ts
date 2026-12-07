import 'dotenv/config';

import { randomUUID } from 'node:crypto';

import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';

import { db } from '@/db/client';
import { createFact, getFactById, listFacts, setFactStatus, updateFact } from '@/db/facts';
import { facts, type Fact, type NewFact } from '@/db/schema';

import { databaseAvailable } from '../helpers/database';

const sourceRef = `test-${randomUUID()}`;

const baseInput: NewFact = {
  text: 'Test fact',
  sourceType: 'chat',
  sourceRef,
  importance: 4,
  confidence: 0.9,
  reason: 'Integration test',
};

async function create(overrides: Partial<NewFact> = {}): Promise<Fact> {
  return createFact({ ...baseInput, ...overrides });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe.skipIf(!databaseAvailable)('facts repository', () => {
  afterAll(async () => {
    await db.delete(facts).where(eq(facts.sourceRef, sourceRef));
  });

  it('creates a fact with defaults', async () => {
    const fact = await create();

    expect(fact.id).toEqual(expect.any(String));
    expect(fact.text).toBe(baseInput.text);
    expect(fact.sourceType).toBe('chat');
    expect(fact.sourceRef).toBe(sourceRef);
    expect(fact.visibility).toBe('private');
    expect(fact.importance).toBe(4);
    expect(fact.confidence).toBeCloseTo(0.9);
    expect(fact.reason).toBe('Integration test');
    expect(fact.status).toBe('pending');
    expect(fact.supersededBy).toBeNull();
    expect(fact.lastUsedAt).toBeNull();
    expect(fact.useCount).toBe(0);
    expect(fact.createdAt).toBeInstanceOf(Date);
    expect(fact.updatedAt).toBeInstanceOf(Date);
  });

  it('gets a fact by id and returns null when missing', async () => {
    const fact = await create();

    await expect(getFactById(fact.id)).resolves.toEqual(fact);
    await expect(getFactById(randomUUID())).resolves.toBeNull();
  });

  it('lists newest facts first with pagination', async () => {
    const first = await create({ text: 'pagination first' });
    await sleep(10);
    const second = await create({ text: 'pagination second' });
    await sleep(10);
    const third = await create({ text: 'pagination third' });

    const firstPage = await listFacts({ limit: 2 });

    expect(firstPage.items.map((fact) => fact.id)).toEqual([third.id, second.id]);
    expect(firstPage.total).toBeGreaterThanOrEqual(3);

    const secondPage = await listFacts({ limit: 2, offset: 2 });

    expect(secondPage.items[0]?.id).toBe(first.id);
  });

  it('filters by status and visibility', async () => {
    const activePublic = await create({
      text: 'filter active public',
      status: 'active',
      visibility: 'public',
    });
    const pendingPrivate = await create({ text: 'filter pending private' });

    const activePage = await listFacts({
      status: 'active',
      visibility: 'public',
      limit: 100,
    });
    const activeIds = activePage.items.map((fact) => fact.id);

    expect(activeIds).toContain(activePublic.id);
    expect(activeIds).not.toContain(pendingPrivate.id);

    const pendingPage = await listFacts({
      status: 'pending',
      visibility: 'private',
      limit: 100,
    });
    const pendingIds = pendingPage.items.map((fact) => fact.id);

    expect(pendingIds).toContain(pendingPrivate.id);
    expect(pendingIds).not.toContain(activePublic.id);
  });

  it('updates mutable fields and refreshes updated_at', async () => {
    const fact = await create({ text: 'before update' });
    await sleep(10);

    const updated = await updateFact(fact.id, {
      text: 'after update',
      importance: 5,
      visibility: 'public',
      reason: 'updated reason',
    });

    if (!updated) {
      throw new Error('Fact was not updated');
    }

    expect(updated.text).toBe('after update');
    expect(updated.importance).toBe(5);
    expect(updated.visibility).toBe('public');
    expect(updated.reason).toBe('updated reason');
    expect(updated.updatedAt.getTime()).toBeGreaterThan(fact.updatedAt.getTime());

    await expect(updateFact(randomUUID(), { text: 'missing' })).resolves.toBeNull();
  });

  it('sets status and superseded_by', async () => {
    const original = await create({ text: 'original fact', status: 'active' });
    const replacement = await create({ text: 'replacement fact', status: 'active' });

    const superseded = await setFactStatus(original.id, 'superseded', replacement.id);

    expect(superseded?.status).toBe('superseded');
    expect(superseded?.supersededBy).toBe(replacement.id);

    const reactivated = await setFactStatus(original.id, 'active');

    expect(reactivated?.status).toBe('active');
    expect(reactivated?.supersededBy).toBeNull();

    await expect(setFactStatus(randomUUID(), 'active')).resolves.toBeNull();
  });

  it('enforces importance and confidence checks', async () => {
    await expect(create({ text: 'bad importance', importance: 6 })).rejects.toThrow();
    await expect(create({ text: 'bad confidence', confidence: 1.5 })).rejects.toThrow();
  });
});
