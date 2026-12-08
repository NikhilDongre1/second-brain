import { config } from '@/lib/config';
import { env } from '@/lib/env';

import { createGeminiProvider } from './gemini';
import type { LlmProvider } from './provider';

export { LlmError } from './errors';
export type { LlmGenerationOptions, LlmJsonRequest, LlmProvider, LlmTextRequest } from './provider';

export function getLlmProvider(): LlmProvider {
  switch (env.LLM_PROVIDER) {
    case 'gemini':
      return createGeminiProvider({
        apiKey: env.LLM_API_KEY,
        model: env.LLM_MODEL,
        ...config.llm,
      });
  }
}
