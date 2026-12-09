import { and, count, desc, eq, inArray, sql } from 'drizzle-orm';

import { config } from '@/lib/config';

import { db } from './client';
import {
  facts,
  type Fact,
  type FactSourceType,
  type FactStatus,
  type FactVisibility,
  type NewFact,
} from './schema';

export interface PaginationInput {
  limit?: number;
  offset?: number;
}

export interface FactListFilters {
  status?: FactStatus;
  visibility?: FactVisibility;
}

export type FactListOptions = PaginationInput & FactListFilters;

export interface FactListResult {
  items: Fact[];
  total: number;
}

export type FactUpdate = Partial<{
  text: string;
  sourceType: FactSourceType;
  sourceRef: string | null;
  visibility: FactVisibility;
  importance: number;
  confidence: number;
  reason: string | null;
}>;

function buildWhere(filters: FactListFilters) {
  const conditions = [];
  if (filters.status) conditions.push(eq(facts.status, filters.status));
  if (filters.visibility) conditions.push(eq(facts.visibility, filters.visibility));
  return conditions.length > 0 ? and(...conditions) : undefined;
}

function normalizePagination({ limit, offset }: PaginationInput) {
  const requestedLimit = Math.floor(limit ?? config.pagination.defaultLimit);

  return {
    limit: Math.min(Math.max(requestedLimit, 0), config.pagination.maxLimit),
    offset: Math.max(Math.floor(offset ?? 0), 0),
  };
}

export async function createFact(input: NewFact): Promise<Fact> {
  const [fact] = await db.insert(facts).values(input).returning();

  if (!fact) {
    throw new Error('Fact insert returned no row');
  }

  return fact;
}

export async function getFactById(id: string): Promise<Fact | null> {
  const [fact] = await db.select().from(facts).where(eq(facts.id, id)).limit(1);
  return fact ?? null;
}

export async function listFacts(options: FactListOptions = {}): Promise<FactListResult> {
  const { limit, offset } = normalizePagination(options);
  const where = buildWhere(options);

  const [items, totalRows] = await Promise.all([
    db
      .select()
      .from(facts)
      .where(where)
      .orderBy(desc(facts.createdAt), desc(facts.id))
      .limit(limit)
      .offset(offset),
    db.select({ total: count() }).from(facts).where(where),
  ]);

  return { items, total: Number(totalRows[0]?.total ?? 0) };
}

export async function listFactTextsByStatuses(statuses: FactStatus[]): Promise<string[]> {
  if (statuses.length === 0) {
    return [];
  }

  const rows = await db
    .select({ text: facts.text })
    .from(facts)
    .where(inArray(facts.status, statuses));

  return rows.map((row) => row.text);
}

export async function recordFactUsage(ids: string[]): Promise<void> {
  if (ids.length === 0) {
    return;
  }

  await db
    .update(facts)
    .set({
      useCount: sql`${facts.useCount} + 1`,
      lastUsedAt: new Date(),
    })
    .where(inArray(facts.id, ids));
}

export async function updateFact(id: string, input: FactUpdate): Promise<Fact | null> {
  if (Object.keys(input).length === 0) {
    return getFactById(id);
  }

  const [fact] = await db.update(facts).set(input).where(eq(facts.id, id)).returning();
  return fact ?? null;
}

export async function setFactStatus(
  id: string,
  status: FactStatus,
  supersededBy: string | null = null,
): Promise<Fact | null> {
  const [fact] = await db
    .update(facts)
    .set({ status, supersededBy })
    .where(eq(facts.id, id))
    .returning();

  return fact ?? null;
}
