export interface ApiRequestOptions extends Omit<RequestInit, 'body' | 'headers'> {
  body?: unknown;
  headers?: HeadersInit;
  redirectOnUnauthorized?: boolean;
}

export class ApiError extends Error {
  readonly status: number;
  readonly retryAfterSeconds: number | null;

  constructor(message: string, status: number, retryAfterSeconds: number | null = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function redirectToLogin(): void {
  if (typeof window === 'undefined' || window.location.pathname === '/login') {
    return;
  }

  window.location.replace('/login');
}

function isErrorBody(value: unknown): value is { error: string } {
  return (
    typeof value === 'object' &&
    value !== null &&
    'error' in value &&
    typeof (value as { error?: unknown }).error === 'string'
  );
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();

    if (isErrorBody(body)) {
      return body.error;
    }
  } catch {
    // Fall through to a status-based message.
  }

  if (response.status === 401) {
    return 'Your session has expired. Sign in again.';
  }

  if (response.status >= 500) {
    return 'Something went wrong. Try again.';
  }

  return `Request failed (${response.status}).`;
}

function readRetryAfter(response: Response): number | null {
  const value = response.headers.get('retry-after');

  if (!value) {
    return null;
  }

  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds >= 0 ? Math.ceil(seconds) : null;
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { body, headers: inputHeaders, redirectOnUnauthorized = true, ...requestInit } = options;
  const headers = new Headers(inputHeaders);
  let requestBody: BodyInit | undefined;

  if (body !== undefined) {
    if (body instanceof FormData) {
      requestBody = body;
    } else {
      headers.set('content-type', 'application/json');
      requestBody = JSON.stringify(body);
    }
  }

  let response: Response;

  try {
    response = await fetch(path, {
      ...requestInit,
      body: requestBody,
      cache: 'no-store',
      credentials: 'same-origin',
      headers,
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw error;
    }

    throw new ApiError('Could not reach the server. Check your connection and try again.', 0);
  }

  if (response.status === 401 && redirectOnUnauthorized) {
    redirectToLogin();
    throw new ApiError('Your session has expired. Sign in again.', 401);
  }

  if (!response.ok) {
    throw new ApiError(await readErrorMessage(response), response.status, readRetryAfter(response));
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export function describeApiError(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return 'Something went wrong. Try again.';
  }

  if (error.status === 0) {
    return error.message;
  }

  if (error.status === 500) {
    return 'Something went wrong. Try again.';
  }

  return error.message;
}
