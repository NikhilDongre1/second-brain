import type { ReactNode } from 'react';

export function LoadingCard({ label }: { label: string }) {
  return (
    <div className="feedback-card" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <p>{label}</p>
    </div>
  );
}

interface EmptyStateProps {
  title: string;
  description: string;
  children?: ReactNode;
}

export function EmptyState({ title, description, children }: EmptyStateProps) {
  return (
    <div className="feedback-card">
      <h2>{title}</h2>
      <p>{description}</p>
      {children}
    </div>
  );
}

interface ErrorNoticeProps {
  message: string;
  children?: ReactNode;
}

export function ErrorNotice({ message, children }: ErrorNoticeProps) {
  return (
    <div className="notice" role="alert" data-tone="error">
      <p>{message}</p>
      {children}
    </div>
  );
}

export function SuccessNotice({ message }: { message: string }) {
  return (
    <div className="notice" role="status" data-tone="success">
      {message}
    </div>
  );
}

export function InlineNotice({ message }: { message: string }) {
  return (
    <div className="notice" role="status">
      {message}
    </div>
  );
}
