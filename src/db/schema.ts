import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  check,
  customType,
  index,
  integer,
  pgEnum,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const tsvector = customType<{ data: string }>({
  dataType() {
    return 'tsvector';
  },
});

export const factSourceType = pgEnum('fact_source_type', ['chat', 'document']);
export const factVisibility = pgEnum('fact_visibility', ['private', 'public']);
export const factStatus = pgEnum('fact_status', ['pending', 'active', 'superseded', 'rejected']);
export const apiKeyScope = pgEnum('api_key_scope', ['ask']);
export const documentStatus = pgEnum('document_status', ['pending', 'processed', 'failed']);

export const facts = pgTable(
  'facts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    text: text('text').notNull(),
    sourceType: factSourceType('source_type').notNull(),
    sourceRef: text('source_ref'),
    visibility: factVisibility('visibility').notNull().default('private'),
    importance: integer('importance').notNull(),
    confidence: real('confidence').notNull(),
    reason: text('reason'),
    status: factStatus('status').notNull().default('pending'),
    supersededBy: uuid('superseded_by').references((): AnyPgColumn => facts.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    useCount: integer('use_count').notNull().default(0),
    search: tsvector('search')
      .generatedAlwaysAs(sql`to_tsvector('english', ${sql.identifier('text')})`)
      .notNull(),
  },
  (table) => [
    index('facts_status_created_at_idx').on(table.status, table.createdAt),
    index('facts_visibility_created_at_idx').on(table.visibility, table.createdAt),
    index('facts_created_at_idx').on(table.createdAt),
    index('facts_search_idx').using('gin', table.search),
    check('facts_importance_check', sql`${table.importance} between 1 and 5`),
    check('facts_confidence_check', sql`${table.confidence} >= 0 and ${table.confidence} <= 1`),
    check('facts_use_count_check', sql`${table.useCount} >= 0`),
  ],
);

export const apiKeys = pgTable(
  'api_keys',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    keyHash: text('key_hash').notNull(),
    scope: apiKeyScope('scope').notNull().default('ask'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('api_keys_key_hash_idx').on(table.keyHash),
    index('api_keys_created_at_idx').on(table.createdAt),
  ],
);

export const documents = pgTable(
  'documents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    filename: text('filename').notNull(),
    status: documentStatus('status').notNull().default('pending'),
    extractedText: text('extracted_text').notNull(),
    processedChunks: integer('processed_chunks').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('documents_status_created_at_idx').on(table.status, table.createdAt),
    index('documents_created_at_idx').on(table.createdAt),
    check('documents_processed_chunks_check', sql`${table.processedChunks} >= 0`),
  ],
);

export type Fact = typeof facts.$inferSelect;
export type NewFact = typeof facts.$inferInsert;
export type FactSourceType = (typeof factSourceType.enumValues)[number];
export type FactVisibility = (typeof factVisibility.enumValues)[number];
export type FactStatus = (typeof factStatus.enumValues)[number];
export type ApiKey = typeof apiKeys.$inferSelect;
export type NewApiKey = typeof apiKeys.$inferInsert;
export type ApiKeyScope = (typeof apiKeyScope.enumValues)[number];
export type Document = typeof documents.$inferSelect;
export type NewDocument = typeof documents.$inferInsert;
export type DocumentStatus = (typeof documentStatus.enumValues)[number];
