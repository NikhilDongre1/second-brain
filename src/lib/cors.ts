import { env } from '@/lib/env';

const ALLOWED_METHODS = 'POST, OPTIONS';
const ALLOWED_HEADERS = 'authorization, content-type';
const EXPOSED_HEADERS = 'retry-after';
const MAX_AGE_SECONDS = '86400';

function allowedOrigins(): string[] {
  return env.ALLOWED_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}

export function corsHeaders(request: Request): Headers {
  const headers = new Headers({ vary: 'Origin' });
  const origin = request.headers.get('origin');

  if (!origin || !allowedOrigins().includes(origin)) {
    return headers;
  }

  headers.set('access-control-allow-origin', origin);
  headers.set('access-control-allow-methods', ALLOWED_METHODS);
  headers.set('access-control-allow-headers', ALLOWED_HEADERS);
  headers.set('access-control-expose-headers', EXPOSED_HEADERS);
  headers.set('access-control-max-age', MAX_AGE_SECONDS);

  return headers;
}

export function preflightResponse(request: Request): Response {
  const headers = corsHeaders(request);
  headers.set('cache-control', 'no-store');

  return new Response(null, { status: 204, headers });
}

export function withCors(request: Request, response: Response): Response {
  const headers = new Headers(response.headers);

  corsHeaders(request).forEach((value, key) => {
    headers.set(key, value);
  });

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
