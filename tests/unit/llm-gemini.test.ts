import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import {
  createGeminiProvider,
  type FetchLike,
  type GeminiProviderConfig,
  type Sleep,
} from '@/llm/gemini';

interface GeminiRequestBody {
  contents: Array<{
    parts: Array<{ text: string }>;
  }>;
  generationConfig?: {
    temperature?: number;
    maxOutputTokens?: number;
    responseMimeType?: string;
  };
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function geminiText(text: string): unknown {
  return { candidates: [{ content: { parts: [{ text }] } }] };
}

function setup(overrides: Partial<GeminiProviderConfig> = {}) {
  const fetchImpl = vi.fn<FetchLike>();
  const sleep = vi.fn<Sleep>().mockResolvedValue(undefined);
  const provider = createGeminiProvider({
    apiKey: 'test-key',
    model: 'gemini-test',
    timeoutMs: 5000,
    maxRetries: 2,
    retryBaseDelayMs: 10,
    fetchImpl,
    sleep,
    ...overrides,
  });

  return { fetchImpl, sleep, provider };
}

describe('Gemini provider', () => {
  it('sends text prompts to Gemini and returns text', async () => {
    const { fetchImpl, provider } = setup();
    fetchImpl.mockResolvedValue(jsonResponse(geminiText('Hello world')));

    const text = await provider.generateText({
      prompt: 'Say hi',
      temperature: 0.2,
      maxOutputTokens: 32,
    });
    const call = fetchImpl.mock.calls[0];
    const [url, init] = call ?? [];

    expect(text).toBe('Hello world');
    expect(String(url)).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent',
    );
    expect(String(url)).not.toContain('test-key');

    const headers = new Headers(init?.headers);
    expect(headers.get('content-type')).toBe('application/json');
    expect(headers.get('x-goog-api-key')).toBe('test-key');

    const body = JSON.parse(String(init?.body)) as GeminiRequestBody;
    expect(body.contents[0].parts[0].text).toBe('Say hi');
    expect(body.generationConfig).toEqual({ temperature: 0.2, maxOutputTokens: 32 });
  });

  it('strips the models/ prefix from the configured model', async () => {
    const { fetchImpl, provider } = setup({ model: 'models/gemini-test' });
    fetchImpl.mockResolvedValue(jsonResponse(geminiText('ok')));

    await provider.generateText({ prompt: 'hi' });

    const [url] = fetchImpl.mock.calls[0] ?? [];
    expect(String(url)).toContain('/models/gemini-test:generateContent');
  });

  it('requests JSON and validates it with Zod', async () => {
    const { fetchImpl, provider } = setup();
    fetchImpl.mockResolvedValue(jsonResponse(geminiText('{"answer":"pong"}')));
    const schema = z.object({ answer: z.string() });

    const result = await provider.generateJson({
      prompt: 'Return JSON',
      schema,
      temperature: 0,
    });
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    const body = JSON.parse(String(init?.body)) as GeminiRequestBody;

    expect(String(url)).toContain('gemini-test:generateContent');
    expect(result).toEqual({ answer: 'pong' });
    expect(body.generationConfig?.responseMimeType).toBe('application/json');
  });

  it('rejects invalid JSON from the model', async () => {
    const { fetchImpl, provider } = setup();
    fetchImpl.mockResolvedValue(jsonResponse(geminiText('not json')));

    await expect(
      provider.generateJson({ prompt: 'Return JSON', schema: z.object({ answer: z.string() }) }),
    ).rejects.toMatchObject({ code: 'invalid_response' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('rejects JSON that does not match the schema', async () => {
    const { fetchImpl, provider } = setup();
    fetchImpl.mockResolvedValue(jsonResponse(geminiText('{"answer":1}')));

    await expect(
      provider.generateJson({ prompt: 'Return JSON', schema: z.object({ answer: z.string() }) }),
    ).rejects.toMatchObject({ code: 'invalid_response' });
  });

  it('rejects responses without text', async () => {
    const { fetchImpl, provider } = setup();
    fetchImpl.mockResolvedValue(jsonResponse({ candidates: [] }));

    await expect(provider.generateText({ prompt: 'hi' })).rejects.toMatchObject({
      code: 'invalid_response',
    });
  });

  it('retries retryable HTTP errors with backoff', async () => {
    const { fetchImpl, sleep, provider } = setup();
    fetchImpl
      .mockResolvedValueOnce(jsonResponse({}, 500))
      .mockResolvedValueOnce(jsonResponse(geminiText('ok')));

    await expect(provider.generateText({ prompt: 'hi' })).resolves.toBe('ok');

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(sleep).toHaveBeenCalledWith(10);
  });

  it('retries network errors', async () => {
    const { fetchImpl, sleep, provider } = setup();
    fetchImpl
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(jsonResponse(geminiText('ok')));

    await expect(provider.generateText({ prompt: 'hi' })).resolves.toBe('ok');

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(10);
  });

  it('stops after the retry limit', async () => {
    const { fetchImpl, sleep, provider } = setup();
    fetchImpl.mockResolvedValue(jsonResponse({}, 500));

    await expect(provider.generateText({ prompt: 'hi' })).rejects.toMatchObject({
      code: 'http',
      status: 500,
    });

    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(sleep.mock.calls).toEqual([[10], [20]]);
  });

  it('does not retry non-retryable HTTP errors', async () => {
    const { fetchImpl, sleep, provider } = setup();
    fetchImpl.mockResolvedValue(jsonResponse({}, 400));

    await expect(provider.generateText({ prompt: 'hi' })).rejects.toMatchObject({
      code: 'http',
      status: 400,
    });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('maps timeouts to a typed error', async () => {
    const { fetchImpl, provider } = setup({ maxRetries: 0 });
    fetchImpl.mockRejectedValue(new DOMException('The operation timed out.', 'TimeoutError'));

    await expect(provider.generateText({ prompt: 'hi' })).rejects.toMatchObject({
      code: 'timeout',
    });
  });
});
