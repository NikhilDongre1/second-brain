import 'dotenv/config';

import dns from 'node:dns/promises';

const databaseUrl = process.env.DATABASE_URL;
const databaseHost = databaseUrl ? new URL(databaseUrl).hostname : null;
const forced = process.env.FORCE_DATABASE_INTEGRATION === '1';

// The integration tests import the real DB client, which validates the full runtime env.
const requiredEnv = [
  'OWNER_PASSWORD_HASH',
  'SESSION_SECRET',
  'UPSTASH_REDIS_REST_URL',
  'UPSTASH_REDIS_REST_TOKEN',
  'LLM_API_KEY',
  'LLM_MODEL',
];
const hasRuntimeEnv = requiredEnv.every((name) => Boolean(process.env[name]));

const hostResolves =
  databaseHost === null
    ? false
    : await dns.lookup(databaseHost).then(
        () => true,
        () => false,
      );

// The force flag is for local runs where DNS is handled by an external workaround.
export const databaseAvailable = Boolean(databaseUrl) && hasRuntimeEnv && (forced || hostResolves);

if (databaseUrl && databaseHost !== null && !databaseAvailable) {
  const reason = hasRuntimeEnv ? `cannot resolve ${databaseHost}` : 'runtime env is incomplete';
  console.warn(`Skipping database integration tests: ${reason}`);
}
