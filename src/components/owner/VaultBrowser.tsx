'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { apiRequest, describeApiError } from '@/lib/api-client';

import { EmptyState, ErrorNotice, LoadingCard } from './Feedback';
import { formatDate } from './format';
import { FactScores } from './FactScores';
import { Pagination } from './Pagination';
import { StatusBadge, VisibilityBadge } from './StatusBadge';
import styles from './VaultBrowser.module.css';
import type { FactListResponse, FactStatus, FactVisibility, OwnerFact } from './types';

const LIMIT = 20;

export function VaultBrowser() {
  const [status, setStatus] = useState<FactStatus | 'all'>('all');
  const [visibility, setVisibility] = useState<FactVisibility | 'all'>('all');
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState<FactListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function load(): Promise<void> {
      setLoading(true);
      setError(null);

      const params = new URLSearchParams({
        limit: String(LIMIT),
        offset: String(offset),
      });

      if (status !== 'all') {
        params.set('status', status);
      }

      if (visibility !== 'all') {
        params.set('visibility', visibility);
      }

      try {
        const result = await apiRequest<FactListResponse>(`/api/v1/facts?${params.toString()}`, {
          signal: controller.signal,
        });

        if (!controller.signal.aborted) {
          setData(result);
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
  }, [status, visibility, offset, refresh]);

  const filtered = status !== 'all' || visibility !== 'all';

  function changeStatus(next: FactStatus | 'all'): void {
    setStatus(next);
    setOffset(0);
  }

  function changeVisibility(next: FactVisibility | 'all'): void {
    setVisibility(next);
    setOffset(0);
  }

  function clearFilters(): void {
    setStatus('all');
    setVisibility('all');
    setOffset(0);
  }

  return (
    <div>
      <div className={styles.toolbar}>
        <label className={styles.filter}>
          <span className="field-label">Status</span>
          <select
            className="select"
            value={status}
            onChange={(event) => changeStatus(event.target.value as FactStatus | 'all')}
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="pending">Pending</option>
            <option value="superseded">Superseded</option>
            <option value="rejected">Rejected</option>
          </select>
        </label>
        <label className={styles.filter}>
          <span className="field-label">Visibility</span>
          <select
            className="select"
            value={visibility}
            onChange={(event) => changeVisibility(event.target.value as FactVisibility | 'all')}
          >
            <option value="all">All visibility</option>
            <option value="public">Public</option>
            <option value="private">Private</option>
          </select>
        </label>
        {data ? <p className={styles.summary}>{data.total} total</p> : null}
      </div>

      {loading ? <LoadingCard label="Loading your vault…" /> : null}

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

      {!loading && !error && data && data.items.length === 0 ? (
        <EmptyState
          title={filtered ? 'No facts match these filters.' : 'Your vault is empty.'}
          description={
            filtered
              ? 'Try a different status or visibility.'
              : 'Teach the vault in chat or upload a document to create your first facts.'
          }
        >
          {filtered ? (
            <button type="button" className="button-secondary" onClick={clearFilters}>
              Clear filters
            </button>
          ) : (
            <div className="cluster">
              <Link href="/chat" className="button-primary">
                Teach via chat
              </Link>
              <Link href="/upload" className="button-secondary">
                Upload a document
              </Link>
            </div>
          )}
        </EmptyState>
      ) : null}

      {!loading && !error && data && data.items.length > 0 ? (
        <>
          <div className={styles.list}>
            {data.items.map((fact) => (
              <FactCard key={fact.id} fact={fact} />
            ))}
          </div>
          <Pagination
            offset={offset}
            limit={LIMIT}
            count={data.items.length}
            total={data.total}
            onOffsetChange={setOffset}
          />
        </>
      ) : null}
    </div>
  );
}

function FactCard({ fact }: { fact: OwnerFact }) {
  return (
    <article className="card fact-card">
      <div className={styles.factHead}>
        <div className="badge-row">
          <StatusBadge status={fact.status} />
          <VisibilityBadge visibility={fact.visibility} />
          <span className="badge">
            {fact.sourceType === 'document' ? (fact.sourceRef ?? 'Document') : 'Chat'}
          </span>
        </div>
        <p className="fine-print">Added {formatDate(fact.createdAt)}</p>
      </div>
      <p className="fact-text">{fact.text}</p>
      <FactScores
        importance={fact.importance}
        confidence={fact.confidence}
        useCount={fact.useCount}
      />
      {fact.reason ? (
        <p className="fact-reason">
          <span className="body-strong">Why: </span>
          {fact.reason}
        </p>
      ) : null}
      <div className="meta-row">
        <span>Updated {formatDate(fact.updatedAt)}</span>
        <span>Last used {fact.lastUsedAt ? formatDate(fact.lastUsedAt) : 'not yet'}</span>
      </div>
    </article>
  );
}
