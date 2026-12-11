import { requireApiKey } from '@/auth/api-key';
import { askQuestion, askQuestionSchema } from '@/core/ask/service';
import { corsHeaders, preflightResponse, withCors } from '@/lib/cors';
import { env } from '@/lib/env';
import { errorResponse, handleRouteError, jsonResponse } from '@/lib/http';
import {
  hashIp,
  logError,
  logInfo,
  logWarn,
  newRequestId,
  requestLogFields,
  type LogFields,
} from '@/lib/logger';
import { checkPublicAskRateLimit, type PublicAskRateLimitResult } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request';

const ASK_EVENT = 'api.ask';
const requireAskKey = requireApiKey('ask');

function json(
  request: Request,
  body: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  const headers = corsHeaders(request);

  for (const [key, value] of Object.entries(extraHeaders)) {
    headers.set(key, value);
  }

  return jsonResponse(body, status, headers);
}

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function OPTIONS(request: Request): Promise<Response> {
  return preflightResponse(request);
}

export async function POST(request: Request): Promise<Response> {
  const startedAt = Date.now();
  const requestId = newRequestId();
  const ipHash = hashIp(getClientIp(request), env.SESSION_SECRET);
  const baseFields: LogFields = { requestId, ipHash, ...requestLogFields(request) };
  let apiKeyId: string | null = null;
  let questionLength: number | null = null;
  let historyCount: number | null = null;

  const log = (status: number, fields: LogFields = {}): void => {
    logInfo(ASK_EVENT, {
      ...baseFields,
      apiKeyId,
      questionLength,
      historyCount,
      status,
      durationMs: Date.now() - startedAt,
      ...fields,
    });
  };

  try {
    const auth = await requireAskKey(request);

    if (!auth.authorized) {
      log(401, { reason: 'unauthorized' });
      return withCors(request, auth.response);
    }

    apiKeyId = auth.apiKey.id;

    let limit: PublicAskRateLimitResult;

    try {
      limit = await checkPublicAskRateLimit({
        apiKeyId: auth.apiKey.id,
        ip: getClientIp(request),
      });
    } catch (error) {
      logError(ASK_EVENT, error, {
        ...baseFields,
        apiKeyId,
        status: 503,
        reason: 'rate_limit_unavailable',
        durationMs: Date.now() - startedAt,
      });

      return json(request, { error: 'Ask temporarily unavailable' }, 503);
    }

    if (!limit.allowed) {
      log(429, { reason: 'rate_limited', rateLimitReason: limit.reason });
      return json(request, { error: 'Too many requests. Please try again later.' }, 429, {
        'retry-after': String(limit.retryAfterSeconds),
      });
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      log(400, { reason: 'invalid_request' });
      return errorResponse('Invalid request', 400, corsHeaders(request));
    }

    const parsed = askQuestionSchema.safeParse(body);

    if (!parsed.success) {
      log(400, { reason: 'invalid_request' });
      return errorResponse('Invalid request', 400, corsHeaders(request));
    }

    questionLength = parsed.data.question.length;
    historyCount = parsed.data.history.length;

    const outcome = await askQuestion(parsed.data, { visibility: 'public' });

    if (!outcome.ok) {
      logWarn(ASK_EVENT, {
        ...baseFields,
        apiKeyId,
        questionLength,
        historyCount,
        status: 502,
        reason: 'llm_failed',
        durationMs: Date.now() - startedAt,
      });

      return errorResponse('Answer generation failed', 502, corsHeaders(request));
    }

    log(200, { sourceCount: outcome.result.sources.length });
    return json(request, outcome.result);
  } catch (error) {
    return handleRouteError(ASK_EVENT, request, error, {
      headers: corsHeaders(request),
      fields: {
        ...baseFields,
        apiKeyId,
        questionLength,
        historyCount,
        reason: 'unexpected_error',
      },
    });
  }
}
