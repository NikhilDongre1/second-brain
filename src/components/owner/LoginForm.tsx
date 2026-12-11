'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { ApiError, apiRequest } from '@/lib/api-client';

import styles from './LoginForm.module.css';

function loginError(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return 'Something went wrong. Try again.';
  }

  if (error.status === 401) {
    return 'That password is not correct.';
  }

  if (error.status === 429) {
    if (error.retryAfterSeconds) {
      if (error.retryAfterSeconds < 60) {
        return `Too many attempts. Try again in ${error.retryAfterSeconds} seconds.`;
      }

      const minutes = Math.ceil(error.retryAfterSeconds / 60);
      return `Too many attempts. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`;
    }

    return 'Too many attempts. Try again later.';
  }

  if (error.status === 503) {
    return 'Login is temporarily unavailable. Try again shortly.';
  }

  return error.message;
}

export function LoginForm() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();

    if (!password || submitting) {
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await apiRequest<{ authenticated: true }>('/api/v1/auth/login', {
        method: 'POST',
        body: { password },
        redirectOnUnauthorized: false,
      });
      setPassword('');
      router.replace('/chat');
    } catch (loginFailure) {
      setError(loginError(loginFailure));
      setSubmitting(false);
    }
  }

  return (
    <>
      <form className={styles.form} onSubmit={(event) => void submit(event)}>
        <div className="field">
          <label className="field-label" htmlFor="owner-password">
            Owner password
          </label>
          <input
            id="owner-password"
            className="input"
            type="password"
            autoComplete="current-password"
            autoFocus
            required
            maxLength={1024}
            value={password}
            disabled={submitting}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'login-error' : undefined}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>
        {error ? (
          <div className="notice" id="login-error" role="alert" data-tone="error">
            {error}
          </div>
        ) : null}
        <button
          type="submit"
          className={`button-primary ${styles.submit}`}
          disabled={submitting || password.length === 0}
        >
          {submitting ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <p className={styles.legal}>
        Private owner access only. The session is stored in a secure, HttpOnly cookie.
      </p>
    </>
  );
}
