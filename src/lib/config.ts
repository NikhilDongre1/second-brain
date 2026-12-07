export const config = {
  pagination: {
    defaultLimit: 20,
    maxLimit: 100,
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
} as const;
