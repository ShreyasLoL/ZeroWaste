import { useState } from 'react';
import { clsx } from 'clsx';
import type { DonationRecommendation } from '@/types/domain';

export function CompatibilityPanel({
  recommendation,
  variant = 'card',
}: {
  recommendation: DonationRecommendation;
  variant?: 'card' | 'inline';
}) {
  const [showDetails, setShowDetails] = useState(false);

  const wrapperClass =
    variant === 'inline'
      ? 'border-t border-[var(--zw-border)] pt-5 space-y-3.5'
      : 'space-y-3 rounded-[var(--zw-radius-card)] border border-[var(--zw-border)] bg-[var(--zw-canvas)]/70 p-4';

  return (
    <section className={wrapperClass}>
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
        <div>
          <h3 className="text-[14px] font-semibold text-[var(--zw-ink)]">
            Explainable compatibility breakdown
          </h3>
          <div className="mt-0.5 flex items-center gap-2 text-[12px] text-[var(--zw-ink-muted)]">
            <span>7 weighted operational factors</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setShowDetails((v) => !v)}
              className="text-[11.5px] font-medium text-[var(--zw-oxblood)] hover:underline cursor-pointer"
            >
              {showDetails ? 'Hide details' : 'Details'}
            </button>
          </div>
        </div>
        <div className="text-right">
          <div className="font-serif text-[26px] font-semibold leading-none tabular-nums text-[var(--zw-oxblood)]">
            {recommendation.compatibilityIndex}%
          </div>
          <div className="text-[11px] text-[var(--zw-ink-muted)]">Compatibility index</div>
        </div>
      </div>

      <ul className="space-y-2.5">
        {recommendation.factors.map((factor) => (
          <li key={factor.key} className="space-y-1 text-[12.5px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[var(--zw-ink)]">{factor.label}</span>
              <span
                className={clsx(
                  'font-mono text-[11.5px] tabular-nums',
                  factor.strength === 'constraint'
                    ? 'font-semibold text-[var(--zw-review-fg)]'
                    : 'text-[var(--zw-ink-muted)]',
                )}
              >
                {factor.score}/100 · {Math.round(factor.weight * 100)}%
              </span>
            </div>

            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--zw-surface-muted)]">
              <div
                style={{ width: `${factor.score}%` }}
                className={clsx(
                  'h-full rounded-full transition-[width] duration-220 ease-[var(--ease-out)]',
                  factor.strength === 'strong' && 'bg-[var(--zw-oxblood)]',
                  factor.strength === 'moderate' && 'bg-[var(--zw-dusty-rose)]',
                  factor.strength === 'constraint' && 'bg-[var(--zw-review-fg)]',
                )}
              />
            </div>

            {(showDetails || factor.strength === 'constraint') && (
              <p className="text-[12px] leading-snug text-[var(--zw-ink-muted)]">{factor.explanation}</p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
