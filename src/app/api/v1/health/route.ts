import { pingDatabase } from '@/db/health';
import { jsonResponse } from '@/lib/http';
import { logError } from '@/lib/logger';

export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  try {
    await pingDatabase();

    return jsonResponse({
      status: 'ok',
      checks: { database: 'ok' },
    });
  } catch (error) {
    logError('api.health', error, { status: 503, reason: 'database_unavailable' });

    return jsonResponse(
      {
        error: 'Database unavailable',
        status: 'error',
        checks: { database: 'down' },
      },
      503,
    );
  }
}
