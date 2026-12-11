import { z } from 'zod';

export const runtimeEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.url(),
  OWNER_PASSWORD_HASH: z
    .string()
    .regex(/^scrypt:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+$/, 'Expected a scrypt hash'),
  SESSION_SECRET: z.string().min(32, 'Expected at least 32 characters'),
  UPSTASH_REDIS_REST_URL: z.url(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1),
  ALLOWED_ORIGINS: z.string().default(''),
  LLM_PROVIDER: z.literal('gemini').default('gemini'),
  LLM_API_KEY: z.string().min(1),
  LLM_MODEL: z.string().min(1),
});

export const migrationEnvSchema = z.object({
  DATABASE_URL_UNPOOLED: z.url(),
});

export type RuntimeEnv = z.infer<typeof runtimeEnvSchema>;
export type MigrationEnv = z.infer<typeof migrationEnvSchema>;

type EnvInput = Record<string, string | undefined>;

function formatIssues(error: z.ZodError): string {
  return error.issues
    .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
    .join('; ');
}

export function parseRuntimeEnv(input: EnvInput): RuntimeEnv {
  const result = runtimeEnvSchema.safeParse(input);

  if (!result.success) {
    throw new Error(`Invalid environment: ${formatIssues(result.error)}`);
  }

  return result.data;
}

export function parseMigrationEnv(input: EnvInput): MigrationEnv {
  const result = migrationEnvSchema.safeParse(input);

  if (!result.success) {
    throw new Error(`Invalid environment: ${formatIssues(result.error)}`);
  }

  return result.data;
}
