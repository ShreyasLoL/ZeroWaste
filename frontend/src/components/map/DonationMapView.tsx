import { lazy, Suspense } from 'react';
import { Skeleton } from '@/components/ui/EmptyState';
import type { DonationMapViewProps } from './DonationMapInner';

const LazyDonationMapInner = lazy(() => import('./DonationMapInner'));

export function DonationMapView(props: DonationMapViewProps) {
  return (
    <div className="space-y-2.5 rounded-[var(--zw-radius-card)] border border-[var(--zw-border)] bg-[var(--zw-surface)] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--zw-ink-muted)]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--zw-error-fg)]" aria-hidden="true" />
            Urgent (&lt; 2h)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--zw-review-fg)]" aria-hidden="true" />
            Soon (2–4h)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--zw-oxblood)]" aria-hidden="true" />
            Open (&gt; 4h)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--zw-success-fg)]" aria-hidden="true" />
            Your NGO
          </span>
        </div>
        <span className="font-mono text-[11px]">Click pin to inspect</span>
      </div>

      <Suspense
        fallback={
          <div className="space-y-2.5" aria-label="Loading donation map">
            <Skeleton className="h-[340px] sm:h-[400px] w-full" />
            <Skeleton className="h-7 w-full" />
          </div>
        }
      >
        <LazyDonationMapInner {...props} />
      </Suspense>
    </div>
  );
}
