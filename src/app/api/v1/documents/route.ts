import { requireOwner } from '@/auth/owner';
import { ingestDocument, type IngestOutcome } from '@/core/ingestion/service';
import { errorResponse, handleRouteError, jsonResponse } from '@/lib/http';

const ERROR_RESPONSES: Record<
  Extract<IngestOutcome, { ok: false }>['error'],
  { status: number; message: string }
> = {
  invalid_file: { status: 400, message: 'Invalid file' },
  empty_file: { status: 400, message: 'File is empty' },
  unsupported_type: { status: 415, message: 'Unsupported file type' },
  file_too_large: { status: 413, message: 'File is too large' },
  extraction_failed: { status: 422, message: 'Could not extract text' },
};

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: Request): Promise<Response> {
  try {
    const auth = await requireOwner(request);

    if (!auth.authorized) {
      return auth.response;
    }

    let form: FormData;

    try {
      form = await request.formData();
    } catch {
      return errorResponse('Invalid request', 400);
    }

    const file = form.get('file');

    if (!(file instanceof File)) {
      return errorResponse('A file is required', 400);
    }

    const outcome = await ingestDocument(file);

    if (!outcome.ok) {
      const response = ERROR_RESPONSES[outcome.error];
      return errorResponse(response.message, response.status);
    }

    return jsonResponse({ document: outcome.document }, 201);
  } catch (error) {
    return handleRouteError('api.documents.create', request, error);
  }
}
