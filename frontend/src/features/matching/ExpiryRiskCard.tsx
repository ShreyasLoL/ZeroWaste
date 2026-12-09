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
  className,
}: {
  prediction: ExpiryRiskPrediction;
  className?: string;
}) {
  const tierMeta = TIER_META[prediction.tier];
  const meta = getSpoilageModelMetadata();

  return (
    <div
      className={clsx(
        'space-y-3 rounded-[var(--zw-radius-card)] border border-[var(--zw-border)] bg-[var(--zw-canvas)]/70 p-4',
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--zw-border)] pb-3">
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
          <div className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[var(--zw-ink-muted)]">
            Top model drivers
          </div>
          <ul className="space-y-1.5">
            {prediction.topDrivers.map((driver) => {
              const increases = driver.direction === 'increases_risk';
              return (
                <li
                  key={driver.key}
                  className="flex items-center justify-between gap-2 rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-surface)]/80 px-2.5 py-1.5 text-[12px]"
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

      <div className="border-t border-[var(--zw-border)] pt-2.5 text-[11px] text-[var(--zw-ink-muted)] space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
          <span>
            MLP {meta.architecture.join('→')} · v{prediction.modelVersion}
          </span>
          <span>
            ROC-AUC {meta.metrics.rocAuc.toFixed(3)} · Brier {meta.metrics.brierScore.toFixed(3)}
          </span>
        </div>
        <p>
          Predictive risk estimate to prioritize dispatch; food safety remains governed by deterministic rules and physical check.
        </p>
      </div>
    </div>
  );
}
