import { createApiKeySchema, createOwnerApiKey, listOwnerApiKeys } from '@/auth/api-key-service';
import { requireOwner } from '@/auth/owner';
import { errorResponse, handleRouteError, jsonResponse } from '@/lib/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request): Promise<Response> {
  try {
    const auth = await requireOwner(request);

    if (!auth.authorized) {
      return auth.response;
    }

    return jsonResponse({ items: await listOwnerApiKeys() });
  } catch (error) {
    return handleRouteError('api.api_keys.list', request, error);
  }
}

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

    const parsed = createApiKeySchema.safeParse(body);

    if (!parsed.success) {
      return errorResponse('Invalid request', 400);
    }

    const created = await createOwnerApiKey(parsed.data);
    return jsonResponse({ apiKey: created.apiKey, key: created.key }, 201);
  } catch (error) {
    return handleRouteError('api.api_keys.create', request, error);
  }
}
