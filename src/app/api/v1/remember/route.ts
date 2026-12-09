import { requireOwner } from '@/auth/owner';
import { rememberInputSchema, rememberText } from '@/core/remember/service';

const NO_STORE = { 'cache-control': 'no-store' };

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: NO_STORE });
}

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: Request): Promise<Response> {
  const auth = await requireOwner(request);

  if (!auth.authorized) {
    return auth.response;
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid request' }, 400);
  }

  const parsed = rememberInputSchema.safeParse(body);

  if (!parsed.success) {
    return json({ error: 'Invalid request' }, 400);
  }

  const outcome = await rememberText(parsed.data);

  if (!outcome.ok) {
    return json({ error: 'Fact extraction failed' }, 502);
  }

  return json(outcome.result);
}
