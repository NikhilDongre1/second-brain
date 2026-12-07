import { requireOwner } from '@/auth/owner';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const auth = await requireOwner(request);

  if (!auth.authorized) {
    return auth.response;
  }

  return Response.json({ authenticated: true }, { headers: { 'cache-control': 'no-store' } });
}
