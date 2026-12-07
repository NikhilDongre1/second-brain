import { z } from 'zod';

export const runtimeEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.url(),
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
