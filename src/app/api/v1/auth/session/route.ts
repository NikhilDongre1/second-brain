import { requireOwner } from '@/auth/owner';
import { handleRouteError, jsonResponse } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  try {
    const auth = await requireOwner(request);

    if (!auth.authorized) {
      return auth.response;
    }

    return jsonResponse({ authenticated: true });
  } catch (error) {
    return handleRouteError('api.auth.session', request, error);
  }
}
