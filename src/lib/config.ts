export const config = {
  pagination: {
    defaultLimit: 20,
    maxLimit: 100,
  },
  auth: {
    sessionTtlSeconds: 7 * 24 * 60 * 60,
    loginRateLimit: {
      maxAttempts: 5,
      windowSeconds: 15 * 60,
    },
  },
  remember: {
    maxTextLength: 20_000,
  },
  facts: {
    qualityGate: {
      active: {
        minImportance: 4,
        minConfidence: 0.8,
      },
      pending: {
        minImportance: 3,
        minConfidence: 0.5,
      },
    },
  },
  llm: {
    timeoutMs: 20_000,
    maxRetries: 2,
    retryBaseDelayMs: 500,
  },
} as const;
