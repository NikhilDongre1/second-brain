import 'dotenv/config';

import { describe, expect, it } from 'vitest';

import { createGeminiProvider } from '@/llm/gemini';
import { config } from '@/lib/config';

const apiKey = process.env.LLM_API_KEY ?? '';
const model = process.env.LLM_MODEL ?? '';
const enabled = process.env.LLM_INTEGRATION === '1' && apiKey.length > 0 && model.length > 0;

describe.skipIf(!enabled)('Gemini provider (live)', () => {
  it('returns text from the real API', async () => {
    const provider = createGeminiProvider({ apiKey, model, ...config.llm });

    const text = await provider.generateText({
      prompt: 'Reply with the single word: pong',
      temperature: 0,
      maxOutputTokens: 16,
    });

    expect(text.trim().toLowerCase()).toContain('pong');
  }, 30_000);
});
