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

export async function checkLoginRateLimit(identifier: string): Promise<LoginRateLimitResult> {
  const { maxAttempts, windowSeconds } = config.auth.loginRateLimit;
  const key = `auth:login:${identifier}`;
  const attempts = await redis.incr(key);

  if (attempts === 1) {
    await redis.expire(key, windowSeconds);
  }

  return { allowed: attempts <= maxAttempts, retryAfterSeconds: windowSeconds };
}
