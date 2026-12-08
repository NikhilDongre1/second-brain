import { requireOwner } from '@/auth/owner';
import { createApiKeySchema, createOwnerApiKey, listOwnerApiKeys } from '@/auth/api-key-service';

const NO_STORE = { 'cache-control': 'no-store' };

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: NO_STORE });
}

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request): Promise<Response> {
  const auth = await requireOwner(request);

  if (!auth.authorized) {
    return auth.response;
  }

  return json({ items: await listOwnerApiKeys() });
}

export async function POST(request: Request): Promise<Response> {
  const auth = await requireOwner(request);

  if (!auth.authorized) {
    return auth.response;
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid request' }, 400);
  }

  const parsed = createApiKeySchema.safeParse(body);

  if (!parsed.success) {
    return json({ error: 'Invalid request' }, 400);
  }

  const created = await createOwnerApiKey(parsed.data);
  return json({ apiKey: created.apiKey, key: created.key }, 201);
}
