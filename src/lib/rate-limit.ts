import { Redis } from '@upstash/redis';

import { config } from '@/lib/config';
import { env } from '@/lib/env';

const redis = new Redis({
  url: env.UPSTASH_REDIS_REST_URL,
  token: env.UPSTASH_REDIS_REST_TOKEN,
});

export interface LoginRateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

export type PublicAskRateLimitReason = 'key' | 'ip' | 'daily';

export interface PublicAskRateLimitInput {
  apiKeyId: string;
  ip: string;
  now?: Date;
}

export interface PublicAskRateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
  reason: PublicAskRateLimitReason | null;
}

async function incrementCounter(key: string, windowSeconds: number): Promise<number> {
  const count = await redis.incr(key);

  if (count === 1) {
    await redis.expire(key, windowSeconds);
  }

  return count;
}

function secondsUntilUtcMidnight(now: Date): number {
  const midnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0,
    0,
  );

  return Math.max(1, Math.ceil((midnight - now.getTime()) / 1000));
}

export async function checkLoginRateLimit(identifier: string): Promise<LoginRateLimitResult> {
  const { maxAttempts, windowSeconds } = config.auth.loginRateLimit;
  const attempts = await incrementCounter(`auth:login:${identifier}`, windowSeconds);

  return { allowed: attempts <= maxAttempts, retryAfterSeconds: windowSeconds };
}

export async function checkPublicAskRateLimit(
  input: PublicAskRateLimitInput,
): Promise<PublicAskRateLimitResult> {
  const now = input.now ?? new Date();
  const { perKey, perIp, daily } = config.publicApi.rateLimit;
  const day = now.toISOString().slice(0, 10);
  const dailyWindowSeconds = secondsUntilUtcMidnight(now);

  const [keyCount, ipCount, dailyCount] = await Promise.all([
    incrementCounter(`api:ask:key:${input.apiKeyId}`, perKey.windowSeconds),
    incrementCounter(`api:ask:ip:${input.ip}`, perIp.windowSeconds),
    incrementCounter(`api:ask:daily:${day}`, dailyWindowSeconds),
  ]);

  if (keyCount > perKey.maxRequests) {
    return { allowed: false, retryAfterSeconds: perKey.windowSeconds, reason: 'key' };
  }

  if (ipCount > perIp.maxRequests) {
    return { allowed: false, retryAfterSeconds: perIp.windowSeconds, reason: 'ip' };
  }

  if (dailyCount > daily.maxRequests) {
    return { allowed: false, retryAfterSeconds: dailyWindowSeconds, reason: 'daily' };
  }

  return { allowed: true, retryAfterSeconds: 0, reason: null };
}
