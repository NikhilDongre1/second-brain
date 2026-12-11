import 'server-only';

import { createHmac, randomUUID } from 'node:crypto';

type LogLevel = 'info' | 'warn' | 'error';
type LogValue = string | number | boolean | null;

export type LogFields = Record<string, LogValue | undefined>;

function write(level: LogLevel, event: string, fields: LogFields): void {
  const record = {
    level,
    event,
    time: new Date().toISOString(),
    ...fields,
  };
  const line = JSON.stringify(record);

  if (level === 'error') {
    console.error(line);
    return;
  }

  if (level === 'warn') {
    console.warn(line);
    return;
  }

  console.info(line);
}

function errorFields(error: unknown): LogFields {
  const fields: LogFields = {};

  if (error instanceof Error) {
    fields.errorName = error.name;
  }

  if (typeof error === 'object' && error !== null) {
    const candidate = error as { code?: unknown; status?: unknown };

    if (typeof candidate.code === 'string') {
      fields.errorCode = candidate.code;
    }

    if (typeof candidate.status === 'number') {
      fields.errorStatus = candidate.status;
    }
  }

  return fields;
}

export function newRequestId(): string {
  return randomUUID();
}

// HMAC keeps logs correlatable without storing raw client IP addresses.
export function hashIp(ip: string, secret: string): string {
  return createHmac('sha256', secret).update(ip).digest('hex').slice(0, 16);
}

export function requestLogFields(request: Request): LogFields {
  return {
    method: request.method,
    path: new URL(request.url).pathname,
  };
}

export function logInfo(event: string, fields: LogFields = {}): void {
  write('info', event, fields);
}

export function logWarn(event: string, fields: LogFields = {}): void {
  write('warn', event, fields);
}

export function logError(event: string, error: unknown, fields: LogFields = {}): void {
  write('error', event, { ...fields, ...errorFields(error) });
}
