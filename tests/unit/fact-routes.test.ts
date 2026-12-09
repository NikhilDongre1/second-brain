import { beforeEach, describe, expect, it, vi } from 'vitest';

const { testEnv } = vi.hoisted(() => ({
  testEnv: { SESSION_SECRET: 'test-session-secret-with-at-least-32-characters' },
}));

vi.mock('@/lib/env', () => ({ env: testEnv }));
vi.mock('@/db/facts', () => ({
  createFact: vi.fn(),
  getFactById: vi.fn(),
  listFactTextsByStatuses: vi.fn(),
  listFacts: vi.fn(),
  setFactStatus: vi.fn(),
  updateFact: vi.fn(),
}));

import { POST as approve } from '@/app/api/v1/facts/[id]/approve/route';
import { POST as reject } from '@/app/api/v1/facts/[id]/reject/route';
import { PATCH as edit } from '@/app/api/v1/facts/[id]/route';
import { GET as list } from '@/app/api/v1/facts/route';
import { createSessionToken } from '@/auth/session';
import { getFactById, listFacts, setFactStatus, updateFact } from '@/db/facts';
import type { Fact } from '@/db/schema';

const FACTS_URL = 'http://localhost/api/v1/facts';
const TARGET_ID = '11111111-1111-4111-8111-111111111111';
const MISSING_ID = '22222222-2222-4222-8222-222222222222';
const CREATED_AT = new Date('2026-01-01T00:00:00.000Z');

function makeFact(overrides: Partial<Fact> = {}): Fact {
  return {
    id: TARGET_ID,
    text: 'I live in Pune.',
    sourceType: 'chat',
    sourceRef: null,
    visibility: 'private',
    importance: 4,
    confidence: 0.9,
    reason: null,
    status: 'pending',
    supersededBy: null,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    lastUsedAt: null,
    useCount: 0,
    search: 'pune',
    ...overrides,
  };
}

async function ownerRequest(url: string, init: RequestInit = {}): Promise<Request> {
  const token = await createSessionToken(testEnv.SESSION_SECRET);
  const headers = new Headers(init.headers);
  headers.set('cookie', `owner_session=${encodeURIComponent(token)}`);

  return new Request(url, { ...init, headers });
}

function contextFor(id: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id }) };
}

interface FactBody {
  fact: Record<string, unknown>;
}

interface ListBody {
  items: Array<Record<string, unknown>>;
  total: number;
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe('GET /api/v1/facts', () => {
  it('lists pending facts without internal search data', async () => {
    vi.mocked(listFacts).mockResolvedValue({ items: [makeFact()], total: 1 });

    const response = await list(await ownerRequest(`${FACTS_URL}?status=pending&limit=10`));
    const body = (await response.json()) as ListBody;

    expect(response.status).toBe(200);
    expect(body.total).toBe(1);
    expect(body.items).toHaveLength(1);
    expect(body.items[0]).toMatchObject({ id: TARGET_ID, status: 'pending' });
    expect(body.items[0]).not.toHaveProperty('search');
    expect(listFacts).toHaveBeenCalledWith({ status: 'pending', limit: 10 });
  });

  it('rejects invalid filters', async () => {
    const response = await list(await ownerRequest(`${FACTS_URL}?status=unknown`));

    expect(response.status).toBe(400);
    expect(listFacts).not.toHaveBeenCalled();
  });

  it('rejects unauthenticated listing', async () => {
    const response = await list(new Request(FACTS_URL));

    expect(response.status).toBe(401);
    expect(listFacts).not.toHaveBeenCalled();
  });
});

describe('PATCH /api/v1/facts/:id', () => {
  it('edits fact content, quality, reason, and visibility', async () => {
    const pending = makeFact();
    const updated = makeFact({
      text: 'I live in Mumbai.',
      importance: 5,
      confidence: 0.95,
      reason: null,
      visibility: 'public',
    });
    vi.mocked(getFactById).mockResolvedValue(pending);
    vi.mocked(updateFact).mockResolvedValue(updated);

    const response = await edit(
      await ownerRequest(`${FACTS_URL}/${TARGET_ID}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          text: 'I live in Mumbai.',
          importance: 5,
          confidence: 0.95,
          reason: null,
          visibility: 'public',
        }),
      }),
      contextFor(TARGET_ID),
    );
    const body = (await response.json()) as FactBody;

    expect(response.status).toBe(200);
    expect(body.fact).toMatchObject({
      text: 'I live in Mumbai.',
      status: 'pending',
      visibility: 'public',
    });
    expect(body.fact).not.toHaveProperty('search');
    expect(updateFact).toHaveBeenCalledWith(TARGET_ID, {
      text: 'I live in Mumbai.',
      importance: 5,
      confidence: 0.95,
      reason: null,
      visibility: 'public',
    });
  });

  it('changes only visibility', async () => {
    vi.mocked(getFactById).mockResolvedValue(makeFact());
    vi.mocked(updateFact).mockResolvedValue(makeFact({ visibility: 'public' }));

    const response = await edit(
      await ownerRequest(`${FACTS_URL}/${TARGET_ID}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ visibility: 'public' }),
      }),
      contextFor(TARGET_ID),
    );

    expect(response.status).toBe(200);
    expect(updateFact).toHaveBeenCalledWith(TARGET_ID, { visibility: 'public' });
  });

  it('rejects an empty edit', async () => {
    const response = await edit(
      await ownerRequest(`${FACTS_URL}/${TARGET_ID}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      }),
      contextFor(TARGET_ID),
    );

    expect(response.status).toBe(400);
    expect(getFactById).not.toHaveBeenCalled();
    expect(updateFact).not.toHaveBeenCalled();
  });

  it('returns 404 for a missing fact', async () => {
    vi.mocked(getFactById).mockResolvedValue(null);

    const response = await edit(
      await ownerRequest(`${FACTS_URL}/${MISSING_ID}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text: 'I live in Mumbai.' }),
      }),
      contextFor(MISSING_ID),
    );

    expect(response.status).toBe(404);
    expect(updateFact).not.toHaveBeenCalled();
  });

  it('refuses to edit terminal facts', async () => {
    vi.mocked(getFactById).mockResolvedValue(makeFact({ status: 'rejected' }));

    const response = await edit(
      await ownerRequest(`${FACTS_URL}/${TARGET_ID}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text: 'I live in Mumbai.' }),
      }),
      contextFor(TARGET_ID),
    );

    expect(response.status).toBe(409);
    expect(updateFact).not.toHaveBeenCalled();
  });

  it('rejects invalid ids before reading the body', async () => {
    const response = await edit(
      await ownerRequest(`${FACTS_URL}/not-a-uuid`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text: 'I live in Mumbai.' }),
      }),
      contextFor('not-a-uuid'),
    );

    expect(response.status).toBe(400);
    expect(getFactById).not.toHaveBeenCalled();
  });
});

describe('approve and reject routes', () => {
  it('approves a pending fact', async () => {
    vi.mocked(getFactById).mockResolvedValue(makeFact());
    vi.mocked(setFactStatus).mockResolvedValue(makeFact({ status: 'active' }));

    const response = await approve(
      await ownerRequest(`${FACTS_URL}/${TARGET_ID}/approve`, { method: 'POST' }),
      contextFor(TARGET_ID),
    );
    const body = (await response.json()) as FactBody;

    expect(response.status).toBe(200);
    expect(body.fact).toMatchObject({ id: TARGET_ID, status: 'active' });
    expect(setFactStatus).toHaveBeenCalledWith(TARGET_ID, 'active');
  });

  it('rejects a pending fact', async () => {
    vi.mocked(getFactById).mockResolvedValue(makeFact());
    vi.mocked(setFactStatus).mockResolvedValue(makeFact({ status: 'rejected' }));

    const response = await reject(
      await ownerRequest(`${FACTS_URL}/${TARGET_ID}/reject`, { method: 'POST' }),
      contextFor(TARGET_ID),
    );
    const body = (await response.json()) as FactBody;

    expect(response.status).toBe(200);
    expect(body.fact).toMatchObject({ id: TARGET_ID, status: 'rejected' });
    expect(setFactStatus).toHaveBeenCalledWith(TARGET_ID, 'rejected');
  });

  it('returns 409 when a fact is not pending', async () => {
    vi.mocked(getFactById).mockResolvedValue(makeFact({ status: 'active' }));

    const response = await approve(
      await ownerRequest(`${FACTS_URL}/${TARGET_ID}/approve`, { method: 'POST' }),
      contextFor(TARGET_ID),
    );

    expect(response.status).toBe(409);
    expect(setFactStatus).not.toHaveBeenCalled();
  });

  it('rejects unauthenticated approval', async () => {
    const response = await approve(
      new Request(`${FACTS_URL}/${TARGET_ID}/approve`, { method: 'POST' }),
      contextFor(TARGET_ID),
    );

    expect(response.status).toBe(401);
    expect(getFactById).not.toHaveBeenCalled();
  });
});
