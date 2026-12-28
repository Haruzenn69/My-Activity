import { Progress } from 'material/react';
import type { ReactNode } from 'react';
import { Icon } from './Icon';

interface LoadingStateProps {
  label: string;
  className?: string;
}

export function LoadingState({ label, className }: LoadingStateProps) {
  return (
    <div
      className={className ? `page-state ${className}` : 'page-state'}
      role="status"
      aria-live="polite"
    >
      <div className="page-state__spinner">
        <Progress variant="circular" indeterminate ariaLabel={label} />
      </div>
      <p>{label}</p>
    </div>
  );
}

interface ErrorStateProps {
  message: string;
  retryLabel: string;
  onRetry: () => void;
  compact?: boolean;
  title?: string;
}

export function ErrorState({
  message,
  retryLabel,
  onRetry,
  compact = false,
  title,
}: ErrorStateProps) {
  return (
    <div
      className={
        compact ? 'page-state page-state--compact' : 'page-state'
      }
      role="alert"
    >
      <span className="page-state__icon">
        <Icon name="error" size={32} />
      </span>
      {title && <h2>{title}</h2>}
      <p>{message}</p>
      <button type="button" className="outlined-action" onClick={onRetry}>
        <Icon name="refresh" size={20} />
        {retryLabel}
      </button>
    </div>
  );
}

interface EmptyStateProps {
  icon: string;
  title?: string;
  body?: string;
  children?: ReactNode;
  compact?: boolean;
}

export function EmptyState({
  icon,
  title,
  body,
  children,
  compact = false,
}: EmptyStateProps) {
  return (
    <div
      className={
        compact
          ? 'empty-state empty-state--compact'
          : 'empty-state'
      }
    >
      <span className="empty-state__icon">
        <Icon name={icon} size={compact ? 28 : 36} />
      </span>
      {title && <h2>{title}</h2>}
      {body && <p>{body}</p>}
      {children}
    </div>
  );
}
