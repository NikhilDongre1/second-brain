import type { FactActionOutcome } from '@/core/facts/service';
import { toSafeFact } from '@/core/facts/service';
import { errorResponse, jsonResponse } from '@/lib/http';

export function factActionResponse(outcome: FactActionOutcome, conflictMessage: string): Response {
  switch (outcome.outcome) {
    case 'updated':
      return jsonResponse({ fact: toSafeFact(outcome.fact) });
    case 'not_found':
      return errorResponse('Not found', 404);
    case 'invalid_status':
      return errorResponse(conflictMessage, 409);
  }
}
