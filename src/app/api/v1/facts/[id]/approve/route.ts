import { z } from 'zod';

import { requireOwner } from '@/auth/owner';
import { approveFact } from '@/core/facts/service';

import { factActionResponse, json } from '../../http';

interface FactRouteContext {
  params: Promise<{ id: string }>;
}

export const dynamic = 'force-dynamic';

export async function POST(request: Request, context: FactRouteContext): Promise<Response> {
  const auth = await requireOwner(request);

  if (!auth.authorized) {
    return auth.response;
  }

  const { id } = await context.params;
  const parsedId = z.uuid().safeParse(id);

  if (!parsedId.success) {
    return json({ error: 'Invalid request' }, 400);
  }

  const outcome = await approveFact(parsedId.data);
  return factActionResponse(outcome, 'Fact is not pending');
}
