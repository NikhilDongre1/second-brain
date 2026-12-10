import { z } from 'zod';

import { requireOwner } from '@/auth/owner';
import { processDocument, type ProcessDocumentOutcome } from '@/core/ingestion/process';

const NO_STORE = { 'cache-control': 'no-store' };

const ERROR_RESPONSES: Record<
  Extract<ProcessDocumentOutcome, { ok: false }>['error'],
  { status: number; message: string }
> = {
  not_found: { status: 404, message: 'Not found' },
  already_processed: { status: 409, message: 'Document already processed' },
  extraction_failed: { status: 502, message: 'Fact extraction failed' },
};

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: NO_STORE });
}

interface DocumentRouteContext {
  params: Promise<{ id: string }>;
}

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: Request, context: DocumentRouteContext): Promise<Response> {
  const auth = await requireOwner(request);

  if (!auth.authorized) {
    return auth.response;
  }

  const { id } = await context.params;
  const parsedId = z.uuid().safeParse(id);

  if (!parsedId.success) {
    return json({ error: 'Invalid request' }, 400);
  }

  const outcome = await processDocument(parsedId.data);

  if (!outcome.ok) {
    const response = ERROR_RESPONSES[outcome.error];
    return json({ error: response.message }, response.status);
  }

  return json(outcome.result);
}
