'use client';

import Link from 'next/link';
import { useRef, useState, type FormEvent } from 'react';

import { apiRequest, describeApiError } from '@/lib/api-client';

import { ErrorNotice, InlineNotice, SuccessNotice } from './Feedback';
import { formatBytes, formatCount, formatDate } from './format';
import styles from './UploadPanel.module.css';
import type {
  ProcessDocumentResult,
  ProcessedDocument,
  ProcessedFact,
  UploadedDocument,
} from './types';

export function UploadPanel() {
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [document, setDocument] = useState<UploadedDocument | null>(null);
  const [progress, setProgress] = useState<ProcessedDocument | null>(null);
  const [createdTotal, setCreatedTotal] = useState(0);
  const [duplicatesTotal, setDuplicatesTotal] = useState(0);
  const [lastCreated, setLastCreated] = useState<ProcessedFact[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [processError, setProcessError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  async function upload(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();

    if (!file || uploading) {
      return;
    }

    setUploading(true);
    setUploadError(null);

    try {
      const form = new FormData();
      form.append('file', file);
      const result = await apiRequest<{ document: UploadedDocument }>('/api/v1/documents', {
        method: 'POST',
        body: form,
      });

      setDocument(result.document);
      setProgress(null);
      setCreatedTotal(0);
      setDuplicatesTotal(0);
      setLastCreated([]);
      setProcessError(null);
      setFile(null);

      if (fileInput.current) {
        fileInput.current.value = '';
      }
    } catch (uploadFailure) {
      setUploadError(describeApiError(uploadFailure));
    } finally {
      setUploading(false);
    }
  }

  async function processNextChunk(): Promise<void> {
    if (!document || processing || progress?.status === 'processed') {
      return;
    }

    setProcessing(true);
    setProcessError(null);

    try {
      const result = await apiRequest<ProcessDocumentResult>(
        `/api/v1/documents/${document.id}/process`,
        { method: 'POST' },
      );

      setProgress(result.document);
      setCreatedTotal((current) => current + result.created.length);
      setDuplicatesTotal((current) => current + result.duplicates.length);
      setLastCreated(result.created);
    } catch (processFailure) {
      setProcessError(describeApiError(processFailure));
    } finally {
      setProcessing(false);
    }
  }

  const totalChunks = progress?.totalChunks ?? 0;
  const processedChunks = progress?.processedChunks ?? 0;
  const percent = totalChunks > 0 ? Math.round((processedChunks / totalChunks) * 100) : 0;
  const complete = progress?.status === 'processed';

  return (
    <div className={styles.stack}>
      <form className={`card ${styles.uploadCard}`} onSubmit={(event) => void upload(event)}>
        <div className={styles.picker}>
          <label className="field-label" htmlFor="document-file">
            Document
          </label>
          <p className="field-hint">
            PDF, DOCX, or TXT. Up to 4 MB. Text is extracted on upload; facts are created one chunk
            at a time.
          </p>
          <div className={styles.fileActions}>
            <input
              id="document-file"
              ref={fileInput}
              className={styles.fileInput}
              type="file"
              accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
              disabled={uploading}
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                setUploadError(null);
              }}
            />
            {file ? <p className={styles.fileMeta}>{formatBytes(file.size)} selected.</p> : null}
          </div>
        </div>
        {uploadError ? <ErrorNotice message={uploadError} /> : null}
        <div className={styles.actions}>
          <button type="submit" className="button-primary" disabled={!file || uploading}>
            {uploading ? 'Uploading…' : 'Upload document'}
          </button>
        </div>
      </form>

      {!document ? (
        <InlineNotice message="No document uploaded yet. Choose a file to begin." />
      ) : null}

      {document ? (
        <section className={`card ${styles.documentCard}`} aria-labelledby="document-title">
          <header className={styles.documentHead}>
            <div>
              <p className="eyebrow">Document</p>
              <h2 className={`tagline ${styles.filename}`} id="document-title">
                {document.filename}
              </h2>
            </div>
            <div className="badge-row">
              <span className="badge" data-tone={progress?.status ?? document.status}>
                {complete ? 'Processed' : 'Pending'}
              </span>
              <span className="badge">{formatCount(document.characterCount, 'character')}</span>
            </div>
          </header>

          <div className="meta-row">
            <span>Uploaded {formatDate(document.createdAt)}</span>
            <span>
              {progress
                ? `${processedChunks} of ${totalChunks} chunks processed`
                : 'Not processed yet'}
            </span>
            <span>{formatCount(createdTotal, 'fact')} created</span>
            <span>{formatCount(duplicatesTotal, 'duplicate')} skipped</span>
          </div>

          <div
            className={styles.progressTrack}
            role="progressbar"
            aria-label="Document processing progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
          >
            <div className={styles.progressBar} style={{ width: `${percent}%` }} />
          </div>
          <div className={styles.progressMeta}>
            <span>{totalChunks > 0 ? `${percent}% complete` : 'Waiting to start'}</span>
            <span>One chunk per request</span>
          </div>

          {processError ? <ErrorNotice message={processError} /> : null}
          {complete ? (
            <SuccessNotice message="This document is fully processed. Its facts are waiting in the review queue." />
          ) : null}

          {lastCreated.length > 0 ? (
            <div className="stack">
              <p className="field-label">Created in the last chunk</p>
              <div className={styles.createdList}>
                {lastCreated.map((fact) => (
                  <p className={styles.createdItem} key={fact.id}>
                    {fact.text}
                  </p>
                ))}
              </div>
            </div>
          ) : null}

          <div className={styles.actions}>
            {!complete ? (
              <button
                type="button"
                className="button-primary"
                disabled={processing}
                onClick={() => void processNextChunk()}
              >
                {processing ? 'Processing…' : progress ? 'Process next chunk' : 'Start processing'}
              </button>
            ) : null}
            {complete ? (
              <Link href="/review" className="button-primary">
                Open review queue
              </Link>
            ) : null}
            <Link href="/vault" className="button-secondary">
              View vault
            </Link>
          </div>
        </section>
      ) : null}
    </div>
  );
}
