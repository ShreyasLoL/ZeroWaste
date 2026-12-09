import { clsx } from 'clsx';
import { Activity, ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import {
  getSpoilageModelMetadata,
  type ExpiryRiskPrediction,
  type ExpiryRiskTier,
} from '@/lib/spoilageRiskModel';

const TIER_META: Record<
  ExpiryRiskTier,
  { label: string; tone: 'success' | 'review' | 'error'; accentClass: string }
> = {
  low: {
    label: 'Low risk',
    tone: 'success',
    accentClass: 'text-[var(--zw-success-fg)]',
  },
  elevated: {
    label: 'Elevated risk',
    tone: 'review',
    accentClass: 'text-[var(--zw-review-fg)]',
  },
  critical: {
    label: 'Critical risk',
    tone: 'error',
    accentClass: 'text-[var(--zw-error-fg)]',
  },
};

export function ExpiryRiskCard({
  prediction,
  variant = 'card',
  className,
}: {
  prediction: ExpiryRiskPrediction;
  variant?: 'card' | 'inline';
  className?: string;
}) {
  const tierMeta = TIER_META[prediction.tier];
  const meta = getSpoilageModelMetadata();

  return (
    <section
      className={clsx(
        variant === 'inline'
          ? 'border-t border-[var(--zw-border)] pt-5 space-y-3.5'
          : 'space-y-3 rounded-[var(--zw-radius-card)] border border-[var(--zw-border)] bg-[var(--zw-canvas)]/70 p-4',
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[var(--zw-ink)]">
              <Activity className="h-4 w-4 text-[var(--zw-oxblood)]" aria-hidden="true" />
              ML uncollected-expiry forecast
            </h3>
            <Badge tone={tierMeta.tone}>{tierMeta.label}</Badge>
          </div>
          <p className="text-[12px] text-[var(--zw-ink-muted)]">{prediction.headline}</p>
        </div>

        <div className="text-right shrink-0">
          <div
            className={clsx(
              'font-serif text-[26px] font-semibold leading-none tabular-nums',
              tierMeta.accentClass,
            )}
          >
            {prediction.riskPct}%
          </div>
          <div className="text-[11px] text-[var(--zw-ink-muted)]">Expiry probability</div>
        </div>
      </div>

      {prediction.topDrivers.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[12px] font-medium text-[var(--zw-ink-muted)]">
            Primary risk drivers
          </div>
          <ul className="divide-y divide-[var(--zw-border)]/70 border-y border-[var(--zw-border)]/70">
            {prediction.topDrivers.map((driver) => {
              const increases = driver.direction === 'increases_risk';
              return (
                <li
                  key={driver.key}
                  className="flex items-center justify-between gap-2 py-2 text-[12.5px]"
                >
                  <span className="inline-flex items-center gap-1.5 text-[var(--zw-ink)]">
                    {increases ? (
                      <ArrowUpRight className="h-3.5 w-3.5 text-[var(--zw-error-fg)] shrink-0" aria-hidden="true" />
                    ) : (
                      <ArrowDownRight className="h-3.5 w-3.5 text-[var(--zw-success-fg)] shrink-0" aria-hidden="true" />
                    )}
                    <span>{driver.label}</span>
                  </span>
                  <span
                    className={clsx(
                      'font-mono text-[11.5px] font-medium tabular-nums shrink-0',
                      increases ? 'text-[var(--zw-error-fg)]' : 'text-[var(--zw-success-fg)]',
                    )}
                  >
                    {increases ? '+' : '−'}
                    {driver.impactPct}% risk
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="pt-1 text-[11px] text-[var(--zw-ink-muted)] space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
          <span>
            MLP {meta.architecture.join('→')} · v{prediction.modelVersion}
          </span>
          <span>
            ROC-AUC {meta.metrics.rocAuc.toFixed(3)} · Brier {meta.metrics.brierScore.toFixed(3)}
          </span>
        </div>
        <p>
          Predictive dispatch aid only; food safety remains governed by rules and physical check.
        </p>
      </div>
    </section>
  );
}
