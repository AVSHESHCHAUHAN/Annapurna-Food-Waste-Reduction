import React from 'react';
import { EmptyState } from './EmptyState';

/**
 * Shown when data could not be loaded.
 *
 * This exists because the alternative is much worse than it looks. Without
 * it, a failed request leaves the list empty, and an empty list renders the
 * ordinary empty state — so the app tells you your kitchen is fine when it
 * simply could not find out. On the expiring screen that means reassuring
 * someone about food that may be going off.
 *
 * Every screen that loads data uses this, so a failure always reads as a
 * failure and always offers a way to try again.
 */
export function LoadFailed({
  message,
  onRetry,
  subject = 'this',
}: {
  message?: string | null;
  onRetry?: () => void;
  /** What could not be loaded, for the sentence: "We could not load ___." */
  subject?: string;
}) {
  return (
    <EmptyState
      icon="cloud-offline-outline"
      title="Could not load"
      message={
        message ||
        `We could not load ${subject}. Check your connection and try again — nothing has been lost.`
      }
      actionLabel={onRetry ? 'Try again' : undefined}
      onAction={onRetry}
      tone="error"
    />
  );
}
