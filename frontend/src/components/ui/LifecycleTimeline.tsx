import { clsx } from 'clsx';
import { AlertTriangle, Check, CircleDot } from 'lucide-react';
import { formatDateTime } from '@/lib/format';
import type { DonationStatus, StatusEvent } from '@/types/domain';
import { DonationStatusBadge } from './Badge';

const TRACK_STAGES: Array<{ key: DonationStatus; label: string }> = [
  { key: 'created', label: 'Created' },
  { key: 'screening', label: 'Screening' },
  { key: 'available', label: 'Available' },
  { key: 'allocated', label: 'Allocated' },
  { key: 'pickup_scheduled', label: 'Pickup' },
  { key: 'collected', label: 'Collected' },
  { key: 'distributed', label: 'Distributed' },
  { key: 'completed', label: 'Completed' },
];

const STAGE_ORDER: Record<DonationStatus, number> = {
  created: 0,
  screening: 1,
  requires_review: 1,
  ineligible: 1,
  available: 2,
  matched: 2,
  allocated: 3,
  pickup_scheduled: 4,
  pickup_unsuccessful: 4,
  collected: 5,
  distributed: 6,
  completed: 7,
  cancelled: -1,
  expired: -1,
};

const EXCEPTIONAL = new Set<DonationStatus>([
  'requires_review',
  'ineligible',
  'cancelled',
  'expired',
  'pickup_unsuccessful',
]);

export function LifecycleTimeline({
  currentStatus,
  events,
}: {
  currentStatus: DonationStatus;
  events: StatusEvent[];
}) {
  const activeIdx = STAGE_ORDER[currentStatus] ?? 0;
  const isExceptional = EXCEPTIONAL.has(currentStatus);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[13px] font-semibold text-[var(--zw-ink)]">
          Lifecycle progression
        </span>
        <DonationStatusBadge status={currentStatus} />
      </div>

      {/* Horizontal compact milestone track */}
      <ol className="grid grid-cols-4 sm:grid-cols-8 gap-1.5" aria-label="Donation lifecycle stages">
        {TRACK_STAGES.map((stage, idx) => {
          const isCompleted = !isExceptional && idx < activeIdx;
          const isCurrent = idx === activeIdx;
          return (
            <li
              key={stage.key}
              className={clsx(
                'flex flex-col gap-1 rounded-[var(--zw-radius-control)] border px-2 py-2 text-[11px]',
                isCurrent && isExceptional && 'border-[var(--zw-review-border)] bg-[var(--zw-review-bg)] text-[var(--zw-review-fg)]',
                isCurrent && !isExceptional && 'border-[var(--zw-oxblood)] bg-[var(--zw-rose-wash)]/70 text-[var(--zw-oxblood)] font-semibold',
                isCompleted && 'border-[var(--zw-success-border)] bg-[var(--zw-success-bg)]/60 text-[var(--zw-success-fg)]',
                !isCurrent && !isCompleted && 'border-[var(--zw-border)] bg-[var(--zw-canvas)]/60 text-[var(--zw-ink-muted)]',
              )}
            >
              <div className="flex items-center gap-1">
                {isCompleted ? (
                  <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                ) : isCurrent && isExceptional ? (
                  <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                ) : (
                  <CircleDot className="h-3 w-3 shrink-0" aria-hidden="true" />
                )}
                <span className="truncate">{stage.label}</span>
              </div>
            </li>
          );
        })}
      </ol>

      {/* Chronological audit log */}
      {events.length > 0 && (
        <ul className="space-y-2 border-t border-[var(--zw-border)] pt-3">
          {events.map((evt) => (
            <li
              key={evt.id}
              className="flex flex-col gap-0.5 rounded-[var(--zw-radius-control)] bg-[var(--zw-canvas)]/70 px-3 py-2 text-[13px]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-[var(--zw-ink)]">{evt.actorLabel}</span>
                <span className="font-mono text-[11px] tabular-nums text-[var(--zw-ink-muted)]">
                  {formatDateTime(evt.timestamp)}
                </span>
              </div>
              <p className="text-[var(--zw-ink-muted)]">{evt.note}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
