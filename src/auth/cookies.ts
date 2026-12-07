import { config } from '@/lib/config';

export const SESSION_COOKIE_NAME = 'owner_session';

const COOKIE_ATTRIBUTES = 'Path=/; HttpOnly; SameSite=Strict; Secure';

export function getCookie(request: Request, name: string): string | null {
  const header = request.headers.get('cookie');

  if (!header) {
    return null;
  }

  for (const part of header.split(';')) {
    const separator = part.indexOf('=');

    if (separator === -1) {
      continue;
    }

    if (part.slice(0, separator).trim() !== name) {
      continue;
    }

    const value = part.slice(separator + 1).trim();

    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }

  return null;
}

export function createSessionCookie(token: string): string {
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; ${COOKIE_ATTRIBUTES}; Max-Age=${config.auth.sessionTtlSeconds}`;
}

export function clearSessionCookie(): string {
  return `${SESSION_COOKIE_NAME}=; ${COOKIE_ATTRIBUTES}; Max-Age=0`;
}
