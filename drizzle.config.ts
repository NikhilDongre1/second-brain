import 'dotenv/config';

import { defineConfig } from 'drizzle-kit';

import { parseMigrationEnv } from './src/lib/env-schema';

const env = parseMigrationEnv(process.env);

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: {
    url: env.DATABASE_URL_UNPOOLED,
  },
  strict: true,
  verbose: true,
});
