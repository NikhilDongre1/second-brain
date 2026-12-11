'use client';

import { useEffect, useState, type FormEvent } from 'react';

import { apiRequest, describeApiError } from '@/lib/api-client';

import { EmptyState, ErrorNotice, LoadingCard } from './Feedback';
import { formatDate } from './format';
import styles from './ApiKeysPanel.module.css';
import type { ApiKeyListResponse, ApiKeyResponse, CreatedApiKey, SafeApiKey } from './types';

export function ApiKeysPanel() {
  const [keys, setKeys] = useState<SafeApiKey[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function load(): Promise<void> {
      setLoading(true);
      setError(null);

      try {
        const result = await apiRequest<ApiKeyListResponse>('/api/v1/api-keys', {
          signal: controller.signal,
        });

        if (!controller.signal.aborted) {
          setKeys(result.items);
        }
      } catch (loadFailure) {
        if (!controller.signal.aborted) {
          setError(describeApiError(loadFailure));
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => controller.abort();
  }, [refresh]);

  async function create(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const trimmed = name.trim();

    if (!trimmed || creating) {
      return;
    }

    setCreating(true);
    setCreateError(null);
    setCopied(false);
    setCopyError(null);

    try {
      const result = await apiRequest<CreatedApiKey>('/api/v1/api-keys', {
        method: 'POST',
        body: { name: trimmed },
      });

      setKeys((current) => (current ? [result.apiKey, ...current] : [result.apiKey]));
      setCreatedKey(result.key);
      setName('');
    } catch (createFailure) {
      setCreateError(describeApiError(createFailure));
    } finally {
      setCreating(false);
    }
  }

  async function copyKey(): Promise<void> {
    if (!createdKey) {
      return;
    }

    try {
      if (!navigator.clipboard) {
        throw new Error('Clipboard unavailable');
      }

      await navigator.clipboard.writeText(createdKey);
      setCopied(true);
      setCopyError(null);
    } catch {
      setCopied(false);
      setCopyError('Copy failed. Select the key and copy it manually.');
    }
  }

  async function revoke(key: SafeApiKey): Promise<void> {
    if (revokingId) {
      return;
    }

    setRevokingId(key.id);
    setActionError(null);
    setConfirmRevokeId(null);

    try {
      const result = await apiRequest<ApiKeyResponse>(`/api/v1/api-keys/${key.id}`, {
        method: 'DELETE',
      });

      setKeys((current) =>
        current ? current.map((item) => (item.id === key.id ? result.apiKey : item)) : current,
      );
    } catch (revokeFailure) {
      setActionError(describeApiError(revokeFailure));
    } finally {
      setRevokingId(null);
    }
  }

  return (
    <div className={styles.stack}>
      <form className={`card ${styles.createCard}`} onSubmit={(event) => void create(event)}>
        <div className="field">
          <label className="field-label" htmlFor="api-key-name">
            Key name
          </label>
          <input
            id="api-key-name"
            className="input"
            type="text"
            maxLength={100}
            placeholder="Portfolio website"
            value={name}
            disabled={creating}
            onChange={(event) => setName(event.target.value)}
          />
          <p className="field-hint">
            Use a name that tells you where the key lives. Keys have the ask scope only.
          </p>
        </div>
        {createError ? <ErrorNotice message={createError} /> : null}
        <div className={styles.createFooter}>
          <p className="fine-print">The full key is shown once, immediately after creation.</p>
          <button
            type="submit"
            className="button-primary"
            disabled={creating || name.trim().length === 0}
          >
            {creating ? 'Creating…' : 'Create API key'}
          </button>
        </div>
      </form>

      {createdKey ? (
        <section className={`card card-dark ${styles.secretCard}`} aria-labelledby="new-key-title">
          <div className={styles.secretHeading}>
            <h2 className="tagline" id="new-key-title">
              Copy this key now
            </h2>
            <span className="badge" data-tone="public">
              Shown once
            </span>
          </div>
          <p className="caption">
            This is the only time the full key will be visible. Store it in your portfolio
            environment, never in client-side code.
          </p>
          <code className={styles.secretKey}>{createdKey}</code>
          <div className={styles.secretActions}>
            <button type="button" className="button-primary" onClick={() => void copyKey()}>
              Copy key
            </button>
            <button
              type="button"
              className="button-pearl"
              onClick={() => {
                setCreatedKey(null);
                setCopied(false);
                setCopyError(null);
              }}
            >
              I saved it
            </button>
            {copied ? (
              <span className={styles.copyStatus} role="status">
                Copied.
              </span>
            ) : null}
            {copyError ? (
              <span className={styles.copyStatus} role="alert">
                {copyError}
              </span>
            ) : null}
          </div>
        </section>
      ) : null}

      {actionError ? <ErrorNotice message={actionError} /> : null}

      {loading ? <LoadingCard label="Loading API keys…" /> : null}

      {!loading && error ? (
        <ErrorNotice message={error}>
          <button
            type="button"
            className="button-pearl"
            onClick={() => setRefresh((current) => current + 1)}
          >
            Try again
          </button>
        </ErrorNotice>
      ) : null}

      {!loading && !error && keys && keys.length === 0 ? (
        <EmptyState
          title="No API keys yet."
          description="Create one to let your portfolio call the public ask API."
        />
      ) : null}

      {!loading && !error && keys && keys.length > 0 ? (
        <div className={styles.list}>
          {keys.map((key) => {
            const active = key.revokedAt === null;

            return (
              <article className={`card ${styles.keyCard}`} key={key.id}>
                <div className={styles.keyHead}>
                  <div>
                    <p className="eyebrow">API key</p>
                    <h2 className={`tagline ${styles.keyName}`}>{key.name}</h2>
                  </div>
                  <div className="badge-row">
                    <span className="badge">Scope: {key.scope}</span>
                    <span className="badge" data-tone={active ? 'active' : 'revoked'}>
                      {active ? 'Active' : 'Revoked'}
                    </span>
                  </div>
                </div>
                <div className="meta-row">
                  <span>Created {formatDate(key.createdAt)}</span>
                  <span>Last used {key.lastUsedAt ? formatDate(key.lastUsedAt) : 'not yet'}</span>
                  {key.revokedAt ? <span>Revoked {formatDate(key.revokedAt)}</span> : null}
                </div>

                {active ? (
                  confirmRevokeId === key.id ? (
                    <div className={styles.revokeConfirm}>
                      <p className={styles.revokeNote}>
                        Revoking is immediate. Requests using this key will fail.
                      </p>
                      <button
                        type="button"
                        className="button-dark"
                        disabled={revokingId !== null}
                        onClick={() => void revoke(key)}
                      >
                        {revokingId === key.id ? 'Revoking…' : 'Confirm revoke'}
                      </button>
                      <button
                        type="button"
                        className="button-pearl"
                        disabled={revokingId !== null}
                        onClick={() => setConfirmRevokeId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div>
                      <button
                        type="button"
                        className="button-pearl"
                        disabled={revokingId !== null}
                        onClick={() => setConfirmRevokeId(key.id)}
                      >
                        Revoke key
                      </button>
                    </div>
                  )
                ) : null}
              </article>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
