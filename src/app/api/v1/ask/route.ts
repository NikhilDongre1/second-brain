import { requireApiKey } from '@/auth/api-key';
import { askQuestion, askQuestionSchema } from '@/core/ask/service';

const NO_STORE = { 'cache-control': 'no-store' };
const requireAskKey = requireApiKey('ask');

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: NO_STORE });
}

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: Request): Promise<Response> {
  const auth = await requireAskKey(request);

  if (!auth.authorized) {
    return auth.response;
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid request' }, 400);
  }

  const parsed = askQuestionSchema.safeParse(body);

  if (!parsed.success) {
    return json({ error: 'Invalid request' }, 400);
  }

  const outcome = await askQuestion(parsed.data, { visibility: 'public' });

  if (!outcome.ok) {
    return json({ error: 'Answer generation failed' }, 502);
  }

  return json(outcome.result);
}
