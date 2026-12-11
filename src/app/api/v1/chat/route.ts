import { requireOwner } from '@/auth/owner';
import { askQuestion, askQuestionSchema } from '@/core/ask/service';
import { errorResponse, handleRouteError, jsonResponse } from '@/lib/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: Request): Promise<Response> {
  try {
    const auth = await requireOwner(request);

    if (!auth.authorized) {
      return auth.response;
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return errorResponse('Invalid request', 400);
    }

    const parsed = askQuestionSchema.safeParse(body);

    if (!parsed.success) {
      return errorResponse('Invalid request', 400);
    }

    const outcome = await askQuestion(parsed.data, { visibility: 'all' });

    if (!outcome.ok) {
      return errorResponse('Answer generation failed', 502);
    }

    return jsonResponse(outcome.result);
  } catch (error) {
    return handleRouteError('api.chat', request, error);
  }
}
