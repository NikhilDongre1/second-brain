import { pingDatabase } from '@/db/health';

export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  try {
    await pingDatabase();

    return Response.json(
      { status: 'ok', checks: { database: 'ok' } },
      { headers: { 'cache-control': 'no-store' } },
    );
  } catch {
    return Response.json(
      { status: 'error', checks: { database: 'down' } },
      { status: 503, headers: { 'cache-control': 'no-store' } },
    );
  }
}
