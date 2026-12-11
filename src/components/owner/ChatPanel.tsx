'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';

import { apiRequest, describeApiError } from '@/lib/api-client';

import { ErrorNotice, InlineNotice } from './Feedback';
import styles from './ChatPanel.module.css';
import type { ChatAnswer, RememberResult } from './types';

type Mode = 'ask' | 'teach';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: string[];
}

const prompts = [
  'What have I shipped recently?',
  'What are my strongest skills?',
  'What should a recruiter know?',
];

function messageId(): string {
  return crypto.randomUUID();
}

export function ChatPanel() {
  const [mode, setMode] = useState<Mode>('ask');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [teachText, setTeachText] = useState('');
  const [teaching, setTeaching] = useState(false);
  const [teachError, setTeachError] = useState<string | null>(null);
  const [remembered, setRemembered] = useState<RememberResult | null>(null);
  const threadEnd = useRef<HTMLDivElement>(null);
  const askInput = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    threadEnd.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, asking]);

  async function ask(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const text = question.trim();

    if (!text || asking) {
      return;
    }

    const history = messages.slice(-10).map((message) => ({
      role: message.role,
      content: message.content,
    }));
    const userMessage: ChatMessage = { id: messageId(), role: 'user', content: text };

    setMessages((current) => [...current, userMessage]);
    setQuestion('');
    setAskError(null);
    setAsking(true);

    try {
      const answer = await apiRequest<ChatAnswer>('/api/v1/chat', {
        method: 'POST',
        body: { question: text, history },
      });

      setMessages((current) => [
        ...current,
        {
          id: messageId(),
          role: 'assistant',
          content: answer.answer,
          sources: answer.sources,
        },
      ]);
    } catch (askFailure) {
      setMessages((current) => current.filter((message) => message.id !== userMessage.id));
      setQuestion(text);
      setAskError(describeApiError(askFailure));
    } finally {
      setAsking(false);
    }
  }

  async function teach(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const text = teachText.trim();

    if (!text || teaching) {
      return;
    }

    setTeaching(true);
    setTeachError(null);
    setRemembered(null);

    try {
      const result = await apiRequest<RememberResult>('/api/v1/remember', {
        method: 'POST',
        body: { text },
      });

      setRemembered(result);
      setTeachText('');
    } catch (teachFailure) {
      setTeachError(describeApiError(teachFailure));
    } finally {
      setTeaching(false);
    }
  }

  function selectPrompt(prompt: string): void {
    setQuestion(prompt);
    askInput.current?.focus();
  }

  function askOnEnter(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  const resultCount = remembered
    ? remembered.saved.length +
      remembered.queued.length +
      remembered.rejected.length +
      remembered.duplicates.length
    : 0;

  return (
    <div className={styles.wrapper}>
      <div className={styles.modes} role="group" aria-label="Chat mode">
        <button
          type="button"
          className={`${styles.mode} ${mode === 'ask' ? styles.modeActive : ''}`}
          aria-pressed={mode === 'ask'}
          onClick={() => setMode('ask')}
        >
          Ask
        </button>
        <button
          type="button"
          className={`${styles.mode} ${mode === 'teach' ? styles.modeActive : ''}`}
          aria-pressed={mode === 'teach'}
          onClick={() => setMode('teach')}
        >
          Teach
        </button>
      </div>

      <section className={styles.panel} hidden={mode !== 'ask'} aria-label="Ask your vault">
        {messages.length === 0 ? (
          <div className={styles.empty}>
            <h2>Start with a question.</h2>
            <p>
              Answers use only active facts in your vault. Private facts stay available here, but
              never reach the public API.
            </p>
            <div className={styles.prompts}>
              {prompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  className={styles.prompt}
                  onClick={() => selectPrompt(prompt)}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className={styles.thread} role="log" aria-live="polite" aria-relevant="additions">
            {messages.map((message) => (
              <article
                key={message.id}
                className={`${styles.message} ${message.role === 'user' ? styles.user : styles.assistant}`}
              >
                <p className={styles.role}>{message.role === 'user' ? 'You' : 'Second Brain'}</p>
                <p className={styles.messageText}>{message.content}</p>
                {message.role === 'assistant' && message.sources && message.sources.length > 0 ? (
                  <p className={styles.sources}>
                    Grounded in {message.sources.length}{' '}
                    {message.sources.length === 1 ? 'fact' : 'facts'} ·{' '}
                    <Link href="/vault" className="text-link">
                      Review the vault
                    </Link>
                  </p>
                ) : null}
              </article>
            ))}
            {asking ? (
              <article className={`${styles.message} ${styles.assistant}`}>
                <p className={styles.role}>Second Brain</p>
                <div className="loading-row" role="status" aria-live="polite">
                  <span className="spinner" aria-hidden="true" />
                  Reading your notes…
                </div>
              </article>
            ) : null}
            <div ref={threadEnd} />
          </div>
        )}

        {askError ? <ErrorNotice message={askError} /> : null}

        <form className={styles.composer} onSubmit={(event) => void ask(event)}>
          <label className="field-label" htmlFor="ask-question">
            Your question
          </label>
          <textarea
            id="ask-question"
            ref={askInput}
            className="textarea"
            rows={3}
            maxLength={2000}
            placeholder="Ask what your vault knows…"
            value={question}
            disabled={asking}
            onChange={(event) => setQuestion(event.target.value)}
            onKeyDown={askOnEnter}
          />
          <div className={styles.composerFooter}>
            <p className={styles.count}>{question.length.toLocaleString()} / 2,000</p>
            <button
              type="submit"
              className="button-primary"
              disabled={asking || question.trim().length === 0}
            >
              {asking ? 'Thinking…' : 'Ask'}
            </button>
          </div>
        </form>
      </section>

      <section className={styles.panel} hidden={mode !== 'teach'} aria-label="Teach your vault">
        <form
          className={`${styles.composer} ${styles.teach}`}
          onSubmit={(event) => void teach(event)}
        >
          <div className="field">
            <label className="field-label" htmlFor="teach-text">
              What should I remember?
            </label>
            <p className="field-hint">
              Write naturally. The extraction prompt will split this into scored facts and queue
              uncertain ones for review.
            </p>
            <textarea
              id="teach-text"
              className="textarea"
              rows={8}
              maxLength={20000}
              placeholder="I led the checkout redesign at Acme, cutting errors by 30%…"
              value={teachText}
              disabled={teaching}
              onChange={(event) => setTeachText(event.target.value)}
            />
          </div>
          {teachError ? <ErrorNotice message={teachError} /> : null}
          <div className={styles.composerFooter}>
            <p className={styles.count}>{teachText.length.toLocaleString()} / 20,000</p>
            <button
              type="submit"
              className="button-primary"
              disabled={teaching || teachText.trim().length === 0}
            >
              {teaching ? 'Reading your note…' : 'Remember this'}
            </button>
          </div>
        </form>

        {remembered ? (
          <div className={styles.result} role="status" aria-live="polite">
            <header className={styles.resultHeader}>
              <h2 className="tagline">What I learned</h2>
              <p className="fine-print">
                {resultCount === 0
                  ? 'No facts were returned.'
                  : `${resultCount} ${resultCount === 1 ? 'fact' : 'facts'} handled.`}
              </p>
            </header>
            {resultCount === 0 ? (
              <InlineNotice message="No new facts were found in that note." />
            ) : (
              <div className={styles.resultGroups}>
                <ResultGroup title="Saved" facts={remembered.saved} />
                <ResultGroup title="Queued for review" facts={remembered.queued} />
                <ResultGroup title="Rejected" facts={remembered.rejected} />
                <ResultGroup
                  title="Duplicates skipped"
                  facts={remembered.duplicates.map((text) => ({ text }))}
                />
              </div>
            )}
          </div>
        ) : null}
      </section>
    </div>
  );
}

interface ResultGroupProps {
  title: string;
  facts: Array<{ text: string }>;
}

function ResultGroup({ title, facts }: ResultGroupProps) {
  if (facts.length === 0) {
    return null;
  }

  return (
    <div className={styles.resultGroup}>
      <div className={styles.resultGroupHead}>
        <h3>{title}</h3>
        <span>{facts.length}</span>
      </div>
      <div className={styles.resultItems}>
        {facts.map((fact, index) => (
          <p className={styles.resultItem} key={`${fact.text}-${index}`}>
            {fact.text}
          </p>
        ))}
      </div>
    </div>
  );
}
