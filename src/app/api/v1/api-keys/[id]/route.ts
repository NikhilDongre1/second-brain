import { z } from 'zod';

import { revokeOwnerApiKey } from '@/auth/api-key-service';
import { requireOwner } from '@/auth/owner';

const NO_STORE = { 'cache-control': 'no-store' };

interface ApiKeyRouteContext {
  params: Promise<{ id: string }>;
}

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: NO_STORE });
}

export const dynamic = 'force-dynamic';

export async function DELETE(request: Request, context: ApiKeyRouteContext): Promise<Response> {
  const auth = await requireOwner(request);

  if (!auth.authorized) {
    return auth.response;
  }

  const { id } = await context.params;
  const parsed = z.uuid().safeParse(id);

  if (!parsed.success) {
    return json({ error: 'Invalid request' }, 400);
  }

  const revoked = await revokeOwnerApiKey(parsed.data);

  if (!revoked) {
    return json({ error: 'Not found' }, 404);
  }

  return json({ apiKey: revoked });
}
