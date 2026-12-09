import { requireOwner } from '@/auth/owner';
import { listFactsQuerySchema, listOwnerFacts } from '@/core/facts/service';

import { json } from './http';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const auth = await requireOwner(request);

  if (!auth.authorized) {
    return auth.response;
  }

  const query = Object.fromEntries(new URL(request.url).searchParams);
  const parsed = listFactsQuerySchema.safeParse(query);

  if (!parsed.success) {
    return json({ error: 'Invalid request' }, 400);
  }

  return json(await listOwnerFacts(parsed.data));
}
