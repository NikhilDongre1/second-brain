import 'dotenv/config';

import dns from 'node:dns/promises';

const databaseUrl = process.env.DATABASE_URL;
const databaseHost = databaseUrl ? new URL(databaseUrl).hostname : null;
const forced = process.env.FORCE_DATABASE_INTEGRATION === '1';

const hostResolves =
  databaseHost === null
    ? false
    : await dns.lookup(databaseHost).then(
        () => true,
        () => false,
      );

// The force flag is for local runs where DNS is handled by an external workaround.
export const databaseAvailable = Boolean(databaseUrl) && (forced || hostResolves);

if (databaseUrl && databaseHost !== null && !databaseAvailable) {
  console.warn(`Skipping database integration tests: cannot resolve ${databaseHost}`);
}
