import { z } from 'zod';

import { requireOwner } from '@/auth/owner';
import { editFact, editFactSchema } from '@/core/facts/service';
import { errorResponse, handleRouteError } from '@/lib/http';

import { factActionResponse } from '../http';

interface FactRouteContext {
  params: Promise<{ id: string }>;
}

export const dynamic = 'force-dynamic';

export async function PATCH(request: Request, context: FactRouteContext): Promise<Response> {
  try {
    const auth = await requireOwner(request);

    if (!auth.authorized) {
      return auth.response;
    }

    const { id } = await context.params;
    const parsedId = z.uuid().safeParse(id);

    if (!parsedId.success) {
      return errorResponse('Invalid request', 400);
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return errorResponse('Invalid request', 400);
    }

    const parsed = editFactSchema.safeParse(body);

    if (!parsed.success) {
      return errorResponse('Invalid request', 400);
    }

    const outcome = await editFact(parsedId.data, parsed.data);
    return factActionResponse(outcome, 'Fact cannot be edited');
  } catch (error) {
    return handleRouteError('api.facts.edit', request, error);
  }
}
