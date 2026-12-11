import { z } from 'zod';

import { revokeOwnerApiKey } from '@/auth/api-key-service';
import { requireOwner } from '@/auth/owner';
import { errorResponse, handleRouteError, jsonResponse } from '@/lib/http';

interface ApiKeyRouteContext {
  params: Promise<{ id: string }>;
}

export const dynamic = 'force-dynamic';

export async function DELETE(request: Request, context: ApiKeyRouteContext): Promise<Response> {
  try {
    const auth = await requireOwner(request);

    if (!auth.authorized) {
      return auth.response;
    }

    const { id } = await context.params;
    const parsed = z.uuid().safeParse(id);

    if (!parsed.success) {
      return errorResponse('Invalid request', 400);
    }

    const revoked = await revokeOwnerApiKey(parsed.data);

    if (!revoked) {
      return errorResponse('Not found', 404);
    }

    return jsonResponse({ apiKey: revoked });
  } catch (error) {
    return handleRouteError('api.api_keys.revoke', request, error);
  }
}
