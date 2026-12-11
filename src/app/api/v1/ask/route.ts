import { requireApiKey } from '@/auth/api-key';
import { askQuestion, askQuestionSchema } from '@/core/ask/service';
import { corsHeaders, preflightResponse, withCors } from '@/lib/cors';
import { checkPublicAskRateLimit, type PublicAskRateLimitResult } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request';

const requireAskKey = requireApiKey('ask');

function json(
  request: Request,
  body: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  const headers = corsHeaders(request);
  headers.set('cache-control', 'no-store');

  for (const [key, value] of Object.entries(extraHeaders)) {
    headers.set(key, value);
  }

  return Response.json(body, { status, headers });
}

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function OPTIONS(request: Request): Promise<Response> {
  return preflightResponse(request);
}

export async function POST(request: Request): Promise<Response> {
  const auth = await requireAskKey(request);

  if (!auth.authorized) {
    return withCors(request, auth.response);
  }

  let limit: PublicAskRateLimitResult;

  try {
    limit = await checkPublicAskRateLimit({
      apiKeyId: auth.apiKey.id,
      ip: getClientIp(request),
    });
  } catch {
    return json(request, { error: 'Ask temporarily unavailable' }, 503);
  }

  if (!limit.allowed) {
    return json(request, { error: 'Too many requests. Please try again later.' }, 429, {
      'retry-after': String(limit.retryAfterSeconds),
    });
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return json(request, { error: 'Invalid request' }, 400);
  }

  const parsed = askQuestionSchema.safeParse(body);

  if (!parsed.success) {
    return json(request, { error: 'Invalid request' }, 400);
  }

  const outcome = await askQuestion(parsed.data, { visibility: 'public' });

  if (!outcome.ok) {
    return json(request, { error: 'Answer generation failed' }, 502);
  }

  return json(request, outcome.result);
}
