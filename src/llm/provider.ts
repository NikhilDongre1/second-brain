import type { z } from 'zod';

export interface LlmGenerationOptions {
  temperature?: number;
  maxOutputTokens?: number;
}

export interface LlmTextRequest extends LlmGenerationOptions {
  prompt: string;
}

export interface LlmJsonRequest<T> extends LlmGenerationOptions {
  prompt: string;
  schema: z.ZodType<T>;
}

export interface LlmProvider {
  generateText(request: LlmTextRequest): Promise<string>;
  generateJson<T>(request: LlmJsonRequest<T>): Promise<T>;
}
