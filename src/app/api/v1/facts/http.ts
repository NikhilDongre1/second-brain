import type { FactActionOutcome } from '@/core/facts/service';
import { toSafeFact } from '@/core/facts/service';

const NO_STORE = { 'cache-control': 'no-store' };

export function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: NO_STORE });
}

export function factActionResponse(outcome: FactActionOutcome, conflictMessage: string): Response {
  switch (outcome.outcome) {
    case 'updated':
      return json({ fact: toSafeFact(outcome.fact) });
    case 'not_found':
      return json({ error: 'Not found' }, 404);
    case 'invalid_status':
      return json({ error: conflictMessage }, 409);
  }
}
