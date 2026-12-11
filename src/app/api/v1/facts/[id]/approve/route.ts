import { z } from 'zod';

import { requireOwner } from '@/auth/owner';
import { approveFact } from '@/core/facts/service';
import { errorResponse, handleRouteError } from '@/lib/http';

import { factActionResponse } from '../../http';

interface FactRouteContext {
  params: Promise<{ id: string }>;
}

export const dynamic = 'force-dynamic';

export async function POST(request: Request, context: FactRouteContext): Promise<Response> {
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

    const outcome = await approveFact(parsedId.data);
    return factActionResponse(outcome, 'Fact is not pending');
  } catch (error) {
    return handleRouteError('api.facts.approve', request, error);
  }
}
