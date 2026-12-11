import { requireOwner } from '@/auth/owner';
import { listFactsQuerySchema, listOwnerFacts } from '@/core/facts/service';
import { errorResponse, handleRouteError, jsonResponse } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  try {
    const auth = await requireOwner(request);

    if (!auth.authorized) {
      return auth.response;
    }

    const query = Object.fromEntries(new URL(request.url).searchParams);
    const parsed = listFactsQuerySchema.safeParse(query);

    if (!parsed.success) {
      return errorResponse('Invalid request', 400);
    }

    return jsonResponse(await listOwnerFacts(parsed.data));
  } catch (error) {
    return handleRouteError('api.facts.list', request, error);
  }
}
