import { and, desc, eq, sql } from 'drizzle-orm';

import { db } from './client';
import { facts, type FactVisibility } from './schema';

export interface SearchActiveFactsOptions {
  visibility: FactVisibility | 'all';
  limit: number;
}

export interface FactSearchCandidate {
  id: string;
  text: string;
  importance: number;
  useCount: number;
  createdAt: Date;
  lastUsedAt: Date | null;
  relevance: number;
}

export async function searchActiveFacts(
  question: string,
  options: SearchActiveFactsOptions,
): Promise<FactSearchCandidate[]> {
  const query = sql`websearch_to_tsquery('english', ${question})`;
  const relevance = sql<number>`ts_rank_cd(${facts.search}, ${query})`;
  const conditions = [eq(facts.status, 'active'), sql`${facts.search} @@ ${query}`];

  if (options.visibility !== 'all') {
    conditions.push(eq(facts.visibility, options.visibility));
  }

  const rows = await db
    .select({
      id: facts.id,
      text: facts.text,
      importance: facts.importance,
      useCount: facts.useCount,
      createdAt: facts.createdAt,
      lastUsedAt: facts.lastUsedAt,
      relevance,
    })
    .from(facts)
    .where(and(...conditions))
    .orderBy(desc(relevance))
    .limit(options.limit);

  return rows.map((row) => ({ ...row, relevance: Number(row.relevance) }));
}
