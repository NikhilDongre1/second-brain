import { LlmError } from './errors';
import type { LlmGenerationOptions, LlmJsonRequest, LlmProvider, LlmTextRequest } from './provider';

export type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export type Sleep = (ms: number) => Promise<void>;

export interface GeminiProviderConfig {
  apiKey: string;
  model: string;
  timeoutMs: number;
  maxRetries: number;
  retryBaseDelayMs: number;
  fetchImpl?: FetchLike;
  sleep?: Sleep;
}

interface GeminiPart {
  text?: string;
}

interface GeminiCandidate {
  content?: {
    parts?: GeminiPart[];
  };
}

interface GeminiResponse {
  candidates?: GeminiCandidate[];
}

interface GeminiGenerationConfig {
  temperature?: number;
  maxOutputTokens?: number;
  responseMimeType?: string;
}

interface GeminiRequestBody {
  contents: Array<{
    parts: Array<{ text: string }>;
  }>;
  generationConfig?: GeminiGenerationConfig;
}

const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTimeoutError(error: unknown): boolean {
  return error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
}

function toLlmError(error: unknown): LlmError {
  if (error instanceof LlmError) {
    return error;
  }

  if (isTimeoutError(error)) {
    return new LlmError('LLM request timed out', 'timeout');
  }

  return new LlmError('LLM request failed', 'network');
}

function isRetryable(error: LlmError): boolean {
  if (error.code === 'timeout' || error.code === 'network') {
    return true;
  }

  return (
    error.code === 'http' &&
    error.status !== undefined &&
    (error.status === 408 || error.status === 429 || error.status >= 500)
  );
}

function bodyFor(prompt: string, options: LlmGenerationOptions, json: boolean): GeminiRequestBody {
  const generationConfig: GeminiGenerationConfig = {};

  if (options.temperature !== undefined) {
    generationConfig.temperature = options.temperature;
  }

  if (options.maxOutputTokens !== undefined) {
    generationConfig.maxOutputTokens = options.maxOutputTokens;
  }

  if (json) {
    generationConfig.responseMimeType = 'application/json';
  }

  const body: GeminiRequestBody = {
    contents: [{ parts: [{ text: prompt }] }],
  };

  if (Object.keys(generationConfig).length > 0) {
    body.generationConfig = generationConfig;
  }

  return body;
}

function extractText(payload: unknown): string {
  const response = payload as GeminiResponse;
  const parts = response.candidates?.[0]?.content?.parts ?? [];
  const text = parts
    .map((part) => part.text)
    .filter((part): part is string => typeof part === 'string')
    .join('');

  if (!text) {
    throw new LlmError('LLM returned no text', 'invalid_response');
  }

  return text;
}

class GeminiProvider implements LlmProvider {
  private readonly apiKey: string;
  private readonly endpoint: string;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly retryBaseDelayMs: number;
  private readonly fetchImpl: FetchLike;
  private readonly sleep: Sleep;

  constructor(config: GeminiProviderConfig) {
    const model = config.model.startsWith('models/')
      ? config.model.slice('models/'.length)
      : config.model;

    this.apiKey = config.apiKey;
    this.endpoint = `${GEMINI_ENDPOINT}/${encodeURIComponent(model)}:generateContent`;
    this.timeoutMs = config.timeoutMs;
    this.maxRetries = config.maxRetries;
    this.retryBaseDelayMs = config.retryBaseDelayMs;
    this.fetchImpl = config.fetchImpl ?? fetch;
    this.sleep = config.sleep ?? defaultSleep;
  }

  async generateText(request: LlmTextRequest): Promise<string> {
    const body = bodyFor(request.prompt, request, false);
    return this.request(body);
  }

  async generateJson<T>(request: LlmJsonRequest<T>): Promise<T> {
    const body = bodyFor(request.prompt, request, true);
    const text = await this.request(body);
    let parsed: unknown;

    try {
      parsed = JSON.parse(text);
    } catch {
      throw new LlmError('LLM returned invalid JSON', 'invalid_response');
    }

    const result = request.schema.safeParse(parsed);

    if (!result.success) {
      throw new LlmError('LLM returned unexpected JSON', 'invalid_response');
    }

    return result.data;
  }

  private async request(body: GeminiRequestBody): Promise<string> {
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        return await this.requestOnce(body);
      } catch (error) {
        const llmError = toLlmError(error);

        if (!isRetryable(llmError) || attempt === this.maxRetries) {
          throw llmError;
        }

        await this.sleep(this.retryBaseDelayMs * 2 ** attempt);
      }
    }

    throw new LlmError('LLM request failed', 'network');
  }

  private async requestOnce(body: GeminiRequestBody): Promise<string> {
    const response = await this.fetchImpl(this.endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-goog-api-key': this.apiKey,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (!response.ok) {
      throw new LlmError(
        `LLM request failed with status ${response.status}`,
        'http',
        response.status,
      );
    }

    let payload: unknown;

    try {
      payload = await response.json();
    } catch {
      throw new LlmError('LLM returned invalid JSON', 'invalid_response');
    }

    return extractText(payload);
  }
}

export function createGeminiProvider(config: GeminiProviderConfig): LlmProvider {
  return new GeminiProvider(config);
}
