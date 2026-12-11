import 'server-only';

import { logError, requestLogFields, type LogFields } from './logger';

export function jsonResponse(body: unknown, status = 200, extraHeaders?: HeadersInit): Response {
  const headers = new Headers(extraHeaders);
  headers.set('cache-control', 'no-store');

  return Response.json(body, { status, headers });
}

export function errorResponse(message: string, status = 400, extraHeaders?: HeadersInit): Response {
  return jsonResponse({ error: message }, status, extraHeaders);
}

export interface RouteErrorOptions {
  headers?: HeadersInit;
  fields?: LogFields;
}

export function handleRouteError(
  event: string,
  request: Request,
  error: unknown,
  options: RouteErrorOptions = {},
): Response {
  logError(event, error, {
    ...requestLogFields(request),
    ...options.fields,
    status: 500,
  });

  return errorResponse('Internal server error', 500, options.headers);
}
