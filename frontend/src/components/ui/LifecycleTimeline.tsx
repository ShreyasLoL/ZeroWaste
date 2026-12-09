import { clsx } from 'clsx';
import { AlertTriangle, Check, CircleDot } from 'lucide-react';
import { DISPLAY_STAGE_STEPS, mapDonationStatusToDisplay } from '@/lib/lifecycle';
import { formatDateTime } from '@/lib/format';
import type { DonationStatus, StatusEvent } from '@/types/domain';
import { DonationStatusBadge } from './Badge';

export function LifecycleTimeline({
  currentStatus,
  events,
}: {
  currentStatus: DonationStatus;
  events: StatusEvent[];
}) {
  const display = mapDonationStatusToDisplay(currentStatus);
  const activeIdx = display.stepIndex;
  const isTerminalInterrupt = activeIdx < 0;
  const isAlert = Boolean(display.needsReview) || isTerminalInterrupt;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[13px] font-semibold text-[var(--zw-ink)]">
          Lifecycle progression
        </span>
        <DonationStatusBadge status={currentStatus} />
      </div>

      {/* Horizontal 4-stage milestone track */}
      <ol className="grid grid-cols-2 sm:grid-cols-4 gap-2" aria-label="Donation lifecycle stages">
        {DISPLAY_STAGE_STEPS.map((stage, idx) => {
          const isCompleted = !isTerminalInterrupt && idx < activeIdx;
          const isCurrent = idx === activeIdx;
          return (
            <li
              key={stage.key}
              className={clsx(
                'flex flex-col gap-1 rounded-[var(--zw-radius-control)] border px-2.5 py-2 text-[12px]',
                isCurrent && isAlert && 'border-[var(--zw-review-border)] bg-[var(--zw-review-bg)] text-[var(--zw-review-fg)] font-semibold',
                isCurrent && !isAlert && 'border-[var(--zw-oxblood)] bg-[var(--zw-rose-wash)]/70 text-[var(--zw-oxblood)] font-semibold',
                isCompleted && 'border-[var(--zw-success-border)] bg-[var(--zw-success-bg)]/60 text-[var(--zw-success-fg)]',
                !isCurrent && !isCompleted && 'border-[var(--zw-border)] bg-[var(--zw-canvas)]/60 text-[var(--zw-ink-muted)]',
              )}
            >
              <div className="flex items-center gap-1.5">
                {isCompleted ? (
                  <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : isCurrent && isAlert ? (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <CircleDot className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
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
