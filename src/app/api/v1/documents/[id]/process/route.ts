import { z } from 'zod';

import { requireOwner } from '@/auth/owner';
import { processDocument, type ProcessDocumentOutcome } from '@/core/ingestion/process';
import { errorResponse, handleRouteError, jsonResponse } from '@/lib/http';

const ERROR_RESPONSES: Record<
  Extract<ProcessDocumentOutcome, { ok: false }>['error'],
  { status: number; message: string }
> = {
  not_found: { status: 404, message: 'Not found' },
  already_processed: { status: 409, message: 'Document already processed' },
  extraction_failed: { status: 502, message: 'Fact extraction failed' },
};

interface DocumentRouteContext {
  params: Promise<{ id: string }>;
}

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: Request, context: DocumentRouteContext): Promise<Response> {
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

    const outcome = await processDocument(parsedId.data);

    if (!outcome.ok) {
      const response = ERROR_RESPONSES[outcome.error];
      return errorResponse(response.message, response.status);
    }

    return jsonResponse(outcome.result);
  } catch (error) {
    return handleRouteError('api.documents.process', request, error);
  }
}
