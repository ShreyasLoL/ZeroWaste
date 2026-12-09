import { useState, type ReactNode } from 'react';
import { Inbox, Info, X } from 'lucide-react';
import { clsx } from 'clsx';

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={clsx(
        'flex flex-col items-center justify-center rounded-[var(--zw-radius-card)] border border-dashed border-[var(--zw-border-strong)] bg-[var(--zw-surface)]/70 px-6 py-10 text-center',
        className,
      )}
    >
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-[var(--zw-surface-muted)]/60 text-[var(--zw-ink-muted)]">
        {icon ?? <Inbox className="h-5 w-5" aria-hidden="true" />}
      </div>
      <h3 className="text-[16px] font-semibold text-[var(--zw-ink)]">{title}</h3>
      <p className="mt-1 max-w-md text-[14px] text-[var(--zw-ink-muted)]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={clsx('animate-pulse rounded-[var(--zw-radius-control)] bg-[var(--zw-surface-muted)]/70', className)}
    />
  );
}

export function DemoBanner({
  contextLabel,
  className,
  dismissible = true,
}: {
  contextLabel: string;
  className?: string;
  dismissible?: boolean;
}) {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) {
    return null;
  }

  return (
    <div
      role="status"
      className={clsx(
        'flex items-center gap-2 rounded-[var(--zw-radius-control)] border border-[var(--zw-info-border)] bg-[var(--zw-info-bg)]/70 px-3.5 py-2 text-[12.5px] text-[var(--zw-info-fg)]',
        className,
      )}
    >
      <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <strong>Demonstration mode:</strong> {contextLabel}
      </span>
      {dismissible && (
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss notice"
          className="ml-auto inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[var(--zw-radius-control)] text-[var(--zw-info-fg)]/80 transition-[background-color,color,transform] duration-150 ease-[var(--ease-out)] hover:bg-[var(--zw-info-border)]/25 hover:text-[var(--zw-info-fg)] active:scale-[0.95] focus-visible:outline-2 focus-visible:outline-[var(--zw-oxblood)] cursor-pointer"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
