import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { clsx } from 'clsx';
import type { ScreeningAssessment } from '@/types/domain';
import { ScreeningOutcomeBadge } from '@/components/ui/Badge';
import { formatDateTime } from '@/lib/format';

export function ScreeningPanel({
  screening,
  compact = false,
  variant = 'card',
}: {
  screening: ScreeningAssessment;
  compact?: boolean;
  variant?: 'card' | 'inline';
}) {
  return (
    <section
      className={
        variant === 'inline'
          ? 'border-t border-[var(--zw-border)] pt-5 space-y-3'
          : 'space-y-3 rounded-[var(--zw-radius-card)] border border-[var(--zw-border)] bg-[var(--zw-canvas)]/65 p-4'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[13.5px] font-semibold text-[var(--zw-ink)]">
          Preliminary screening assessment
        </span>
        <ScreeningOutcomeBadge outcome={screening.outcome} />
      </div>

      <p className="text-[13px] text-[var(--zw-ink)]">{screening.summary}</p>

      {!compact && (
        <ul className="space-y-1.5">
          {screening.rules.map((rule) => (
            <li
              key={rule.ruleId}
              className={clsx(
                'flex items-start gap-2 rounded-[var(--zw-radius-control)] border px-3 py-2 text-[12px]',
                rule.status === 'pass' && 'border-[var(--zw-success-border)] bg-[var(--zw-success-bg)]/45 text-[var(--zw-success-fg)]',
                rule.status === 'warn' && 'border-[var(--zw-review-border)] bg-[var(--zw-review-bg)]/60 text-[var(--zw-review-fg)]',
                rule.status === 'fail' && 'border-[var(--zw-error-border)] bg-[var(--zw-error-bg)]/65 text-[var(--zw-error-fg)]',
              )}
            >
              {rule.status === 'pass' ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : rule.status === 'warn' ? (
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <div>
                <div className="font-semibold">{rule.label}</div>
                <div className="opacity-90">{rule.detail}</div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {screening.reviewedByHuman && screening.humanReviewNotes && (
        <div className="rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-surface)] px-3 py-2 text-[12px] text-[var(--zw-ink)]">
          <span className="font-semibold">Coordinator note: </span>
          {screening.humanReviewNotes}
        </div>
      )}

      <p className="pt-1 text-[11.5px] leading-[1.5] text-[var(--zw-ink-muted)]">
        <strong className="font-semibold text-[var(--zw-ink)]">Safety boundary:</strong>{' '}
        {screening.disclaimer} Checked {formatDateTime(screening.evaluatedAt)}.
      </p>
    </section>
  );
}
