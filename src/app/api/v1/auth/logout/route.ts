import { clearSessionCookie } from '@/auth/cookies';

export const dynamic = 'force-dynamic';

export async function POST(): Promise<Response> {
  return Response.json(
    { authenticated: false },
    {
      headers: {
        'cache-control': 'no-store',
        'set-cookie': clearSessionCookie(),
      },
    },
  );
}
