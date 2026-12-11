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
  publicApi: {
    maxQuestionLength: 2_000,
    maxHistoryMessages: 10,
    maxHistoryMessageLength: 2_000,
    maxOutputTokens: 500,
    rateLimit: {
      perKey: {
        maxRequests: 30,
        windowSeconds: 60,
      },
      perIp: {
        maxRequests: 20,
        windowSeconds: 60,
      },
      daily: {
        maxRequests: 200,
      },
    },
  },
  documents: {
    maxFileBytes: 4 * 1024 * 1024,
    maxFileNameLength: 255,
    chunkSizeChars: 4_000,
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
  retrieval: {
    weights: {
      relevance: 0.5,
      importance: 0.25,
      recency: 0.15,
      usage: 0.1,
    },
    recencyHalfLifeDays: 180,
    usageCap: 10,
    candidateLimit: 50,
    resultLimit: 8,
  },
  llm: {
    timeoutMs: 20_000,
    maxRetries: 2,
    retryBaseDelayMs: 500,
  },
} as const;
