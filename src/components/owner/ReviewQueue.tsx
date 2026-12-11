'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';

import { apiRequest, describeApiError } from '@/lib/api-client';

import { EmptyState, ErrorNotice, LoadingCard } from './Feedback';
import { formatDate } from './format';
import { FactScores } from './FactScores';
import { Pagination } from './Pagination';
import { StatusBadge, VisibilityBadge } from './StatusBadge';
import styles from './ReviewQueue.module.css';
import type { FactListResponse, FactResponse, FactVisibility, OwnerFact } from './types';

const LIMIT = 20;

interface EditDraft {
  text: string;
  importance: string;
  confidence: string;
  reason: string;
  visibility: FactVisibility;
}

interface ConfirmAction {
  id: string;
  action: 'reject' | 'publish' | 'approve-public';
}

function toDraft(fact: OwnerFact): EditDraft {
  return {
    text: fact.text,
    importance: String(fact.importance),
    confidence: String(fact.confidence),
    reason: fact.reason ?? '',
    visibility: fact.visibility,
  };
}

export function ReviewQueue() {
  const [data, setData] = useState<FactListResponse | null>(null);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<EditDraft | null>(null);
  const [confirm, setConfirm] = useState<ConfirmAction | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function load(): Promise<void> {
      setLoading(true);
      setError(null);

      const params = new URLSearchParams({
        status: 'pending',
        limit: String(LIMIT),
        offset: String(offset),
      });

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
  }, [offset, refresh]);

  function reloadAfterRemoval(): void {
    setLoading(true);

    if (data && data.items.length <= 1 && offset >= LIMIT) {
      setOffset(offset - LIMIT);
      return;
    }

    setRefresh((current) => current + 1);
  }

  function replaceFact(fact: OwnerFact): void {
    setData((current) => {
      if (!current) {
        return current;
      }

      return {
        ...current,
        items: current.items.map((item) => (item.id === fact.id ? fact : item)),
      };
    });
  }

  async function approve(fact: OwnerFact): Promise<void> {
    if (busyId) {
      return;
    }

    setBusyId(fact.id);
    setActionError(null);
    setConfirm(null);

    try {
      await apiRequest<FactResponse>(`/api/v1/facts/${fact.id}/approve`, { method: 'POST' });
      reloadAfterRemoval();
    } catch (actionFailure) {
      setActionError(describeApiError(actionFailure));
    } finally {
      setBusyId(null);
    }
  }

  async function reject(fact: OwnerFact): Promise<void> {
    if (busyId) {
      return;
    }

    setBusyId(fact.id);
    setActionError(null);
    setConfirm(null);

    try {
      await apiRequest<FactResponse>(`/api/v1/facts/${fact.id}/reject`, { method: 'POST' });
      reloadAfterRemoval();
    } catch (actionFailure) {
      setActionError(describeApiError(actionFailure));
    } finally {
      setBusyId(null);
    }
  }

  async function changeVisibility(fact: OwnerFact, visibility: FactVisibility): Promise<void> {
    if (busyId) {
      return;
    }

    setBusyId(fact.id);
    setActionError(null);
    setConfirm(null);

    try {
      const result = await apiRequest<FactResponse>(`/api/v1/facts/${fact.id}`, {
        method: 'PATCH',
        body: { visibility },
      });

      replaceFact(result.fact);
    } catch (actionFailure) {
      setActionError(describeApiError(actionFailure));
    } finally {
      setBusyId(null);
    }
  }

  function startEditing(fact: OwnerFact): void {
    setEditingId(fact.id);
    setDraft(toDraft(fact));
    setActionError(null);
    setConfirm(null);
  }

  function cancelEditing(): void {
    setEditingId(null);
    setDraft(null);
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>, fact: OwnerFact): Promise<void> {
    event.preventDefault();

    if (!draft || busyId) {
      return;
    }

    const text = draft.text.trim();
    const importance = Number(draft.importance);
    const confidence = Number(draft.confidence);
    const reason = draft.reason.trim();

    if (!text) {
      setActionError('Fact text is required.');
      return;
    }

    if (!Number.isInteger(importance) || importance < 1 || importance > 5) {
      setActionError('Importance must be a whole number from 1 to 5.');
      return;
    }

    if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
      setActionError('Confidence must be between 0 and 1.');
      return;
    }

    setBusyId(fact.id);
    setActionError(null);

    try {
      const result = await apiRequest<FactResponse>(`/api/v1/facts/${fact.id}`, {
        method: 'PATCH',
        body: {
          text,
          importance,
          confidence,
          reason: reason || null,
          visibility: draft.visibility,
        },
      });

      replaceFact(result.fact);
      setEditingId(null);
      setDraft(null);
    } catch (actionFailure) {
      setActionError(describeApiError(actionFailure));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      {actionError ? <ErrorNotice message={actionError} /> : null}

      {loading ? <LoadingCard label="Loading the review queue…" /> : null}

      {!loading && error ? (
        <ErrorNotice message={error}>
          <button
            type="button"
            className="button-pearl"
            onClick={() => {
              setLoading(true);
              setRefresh((current) => current + 1);
            }}
          >
            Try again
          </button>
        </ErrorNotice>
      ) : null}

      {!loading && !error && data && data.items.length === 0 ? (
        <EmptyState
          title="You’re all caught up."
          description="New chat and document facts land here when they need a decision."
        >
          <div className="cluster">
            <Link href="/chat" className="button-primary">
              Teach via chat
            </Link>
            <Link href="/upload" className="button-secondary">
              Upload a document
            </Link>
          </div>
        </EmptyState>
      ) : null}

      {!loading && !error && data && data.items.length > 0 ? (
        <>
          <div className={styles.list}>
            {data.items.map((fact) => (
              <article className="card fact-card" key={fact.id}>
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

                {editingId === fact.id && draft ? (
                  <form
                    className={styles.editForm}
                    onSubmit={(event) => void saveEdit(event, fact)}
                  >
                    <div className="field">
                      <label className="field-label" htmlFor={`fact-text-${fact.id}`}>
                        Fact text
                      </label>
                      <textarea
                        id={`fact-text-${fact.id}`}
                        className="textarea"
                        rows={4}
                        value={draft.text}
                        disabled={busyId === fact.id}
                        onChange={(event) =>
                          setDraft((current) =>
                            current ? { ...current, text: event.target.value } : current,
                          )
                        }
                      />
                    </div>
                    <div className="field-row">
                      <div className="field">
                        <label className="field-label" htmlFor={`fact-importance-${fact.id}`}>
                          Importance
                        </label>
                        <input
                          id={`fact-importance-${fact.id}`}
                          className="input"
                          type="number"
                          min={1}
                          max={5}
                          step={1}
                          value={draft.importance}
                          disabled={busyId === fact.id}
                          onChange={(event) =>
                            setDraft((current) =>
                              current ? { ...current, importance: event.target.value } : current,
                            )
                          }
                        />
                        <p className="field-hint">Whole number from 1 to 5.</p>
                      </div>
                      <div className="field">
                        <label className="field-label" htmlFor={`fact-confidence-${fact.id}`}>
                          Confidence
                        </label>
                        <input
                          id={`fact-confidence-${fact.id}`}
                          className="input"
                          type="number"
                          min={0}
                          max={1}
                          step={0.01}
                          value={draft.confidence}
                          disabled={busyId === fact.id}
                          onChange={(event) =>
                            setDraft((current) =>
                              current ? { ...current, confidence: event.target.value } : current,
                            )
                          }
                        />
                        <p className="field-hint">Between 0 and 1.</p>
                      </div>
                    </div>
                    <div className="field">
                      <label className="field-label" htmlFor={`fact-reason-${fact.id}`}>
                        Reason
                      </label>
                      <textarea
                        id={`fact-reason-${fact.id}`}
                        className="textarea"
                        rows={2}
                        value={draft.reason}
                        disabled={busyId === fact.id}
                        onChange={(event) =>
                          setDraft((current) =>
                            current ? { ...current, reason: event.target.value } : current,
                          )
                        }
                      />
                    </div>
                    <div className="field">
                      <label className="field-label" htmlFor={`fact-visibility-${fact.id}`}>
                        Visibility
                      </label>
                      <select
                        id={`fact-visibility-${fact.id}`}
                        className="select"
                        value={draft.visibility}
                        disabled={busyId === fact.id}
                        onChange={(event) =>
                          setDraft((current) =>
                            current
                              ? {
                                  ...current,
                                  visibility: event.target.value as FactVisibility,
                                }
                              : current,
                          )
                        }
                      >
                        <option value="private">Private</option>
                        <option value="public">Public</option>
                      </select>
                      <p className="field-hint">
                        Public facts can answer through the portfolio API.
                      </p>
                    </div>
                    <div className={styles.editActions}>
                      <button
                        type="submit"
                        className="button-primary"
                        disabled={busyId === fact.id}
                      >
                        {busyId === fact.id ? 'Saving…' : 'Save changes'}
                      </button>
                      <button
                        type="button"
                        className="button-pearl"
                        disabled={busyId === fact.id}
                        onClick={cancelEditing}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <p className="fact-text">{fact.text}</p>
                    <FactScores importance={fact.importance} confidence={fact.confidence} />
                    {fact.reason ? (
                      <p className="fact-reason">
                        <span className="body-strong">Why: </span>
                        {fact.reason}
                      </p>
                    ) : null}
                    <div className="meta-row">
                      <span>Updated {formatDate(fact.updatedAt)}</span>
                      <span>Source: {fact.sourceType === 'document' ? 'Document' : 'Chat'}</span>
                    </div>

                    {confirm?.id === fact.id ? (
                      <div className={styles.actions}>
                        <p className={styles.actionNote}>
                          {confirm.action === 'reject'
                            ? 'Rejected facts are kept but never used again.'
                            : confirm.action === 'publish'
                              ? 'Public facts can answer through the portfolio API.'
                              : 'This fact is already public. Approving it exposes it to the public API.'}
                        </p>
                        {confirm.action === 'reject' ? (
                          <button
                            type="button"
                            className="button-dark"
                            disabled={busyId === fact.id}
                            onClick={() => void reject(fact)}
                          >
                            {busyId === fact.id ? 'Rejecting…' : 'Confirm reject'}
                          </button>
                        ) : confirm.action === 'publish' ? (
                          <button
                            type="button"
                            className="button-primary"
                            disabled={busyId === fact.id}
                            onClick={() => void changeVisibility(fact, 'public')}
                          >
                            {busyId === fact.id ? 'Publishing…' : 'Confirm public'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="button-primary"
                            disabled={busyId === fact.id}
                            onClick={() => void approve(fact)}
                          >
                            {busyId === fact.id ? 'Approving…' : 'Confirm approve'}
                          </button>
                        )}
                        <button
                          type="button"
                          className="button-pearl"
                          disabled={busyId === fact.id}
                          onClick={() => setConfirm(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className={styles.actions}>
                        {busyId === fact.id ? (
                          <p className={styles.actionNote} role="status">
                            Working…
                          </p>
                        ) : null}
                        <button
                          type="button"
                          className="button-primary"
                          disabled={busyId === fact.id}
                          onClick={() => {
                            if (fact.visibility === 'public') {
                              setConfirm({ id: fact.id, action: 'approve-public' });
                            } else {
                              void approve(fact);
                            }
                          }}
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          className="button-pearl"
                          disabled={busyId === fact.id}
                          onClick={() => startEditing(fact)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="button-pearl"
                          disabled={busyId === fact.id}
                          onClick={() => {
                            if (fact.visibility === 'public') {
                              void changeVisibility(fact, 'private');
                            } else {
                              setConfirm({ id: fact.id, action: 'publish' });
                            }
                          }}
                        >
                          {fact.visibility === 'public' ? 'Keep private' : 'Make public'}
                        </button>
                        <button
                          type="button"
                          className="button-dark"
                          disabled={busyId === fact.id}
                          onClick={() => setConfirm({ id: fact.id, action: 'reject' })}
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </>
                )}
              </article>
            ))}
          </div>
          <Pagination
            offset={offset}
            limit={LIMIT}
            count={data.items.length}
            total={data.total}
            disabled={busyId !== null || editingId !== null}
            onOffsetChange={(next) => {
              setOffset(next);
              setEditingId(null);
              setDraft(null);
              setConfirm(null);
            }}
          />
        </>
      ) : null}
    </div>
  );
}
