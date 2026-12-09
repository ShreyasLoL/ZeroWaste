import { lazy, Suspense, useMemo } from 'react';
import {
  BANGALORE_DONORS,
  BANGALORE_NGOS,
  createBangaloreHeroDonations,
} from '@/data/bangaloreNetwork';
import { runAllStrategies, type OptimizerDonation, type OptimizerNgo } from '@/lib/optimizer';
import { Skeleton } from '@/components/ui/EmptyState';

export interface BangaloreHeroMapProps {
  anchorMode?: 'right' | 'center';
  replayNonce?: number;
  className?: string;
}

const LazyBangaloreHeroMapInner = lazy(() => import('./BangaloreHeroMapInner'));

function detectWebGLSupport(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

function projectToSvg(lat: number, lng: number, w: number, h: number) {
  // Bounds around Bengaluru metro: lat 12.82..13.11, lng 77.50..77.75
  const minLng = 77.50;
  const maxLng = 77.75;
  const minLat = 12.82;
  const maxLat = 13.11;
  const x = ((lng - minLng) / (maxLng - minLng || 0.25)) * w;
  const y = (1 - (lat - minLat) / (maxLat - minLat || 0.29)) * h;
  return { x, y };
}

function StaticBangaloreSvgFallback({ className }: { className?: string }) {
  const network = useMemo(() => {
    const donorLookup = new Map(BANGALORE_DONORS.map((d) => [d.id, d]));
    const ngoLookup = new Map(BANGALORE_NGOS.map((n) => [n.id, n]));
    const donations: OptimizerDonation[] = createBangaloreHeroDonations().map((d) => {
      const donor = donorLookup.get(d.donorId)!;
      return {
        id: d.id,
        donorId: d.donorId,
        lat: donor.lat,
        lng: donor.lng,
        category: d.category,
        remainingServings: d.remainingServings,
        expiresInMinutes: d.expiresInMinutes,
        requiresColdChain: d.requiresColdChain,
        allergens: d.allergens,
        dietaryTags: d.dietaryTags,
      };
    });
    const ngos: OptimizerNgo[] = BANGALORE_NGOS.map((n) => ({
      id: n.id,
      name: n.name,
      lat: n.lat,
      lng: n.lng,
      remainingCapacity: n.dailyCapacityServings ?? 150,
      hasColdChain: n.hasColdChainTransport,
      acceptedCategories: n.acceptedCategories,
      dietaryCapabilities: n.dietaryCapabilities,
      avoidedAllergens: n.avoidedAllergens,
    }));

    const res = runAllStrategies(donations, ngos, { kNearest: 6, includeAllocations: true });
    return {
      donorLookup,
      ngoLookup,
      allocations: res.min_cost_max_flow.allocations,
      metrics: res.min_cost_max_flow.metrics,
    };
  }, []);

  const W = 900;
  const H = 620;

  return (
    <div
      className={className}
      style={{ position: 'relative', overflow: 'hidden', background: 'var(--zw-canvas)' }}
      aria-label="Bengaluru food redistribution network map preview"
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-full w-full opacity-90"
        role="img"
        aria-label={`60 donors and 40 NGOs across Bengaluru (${network.metrics.servingsRescued} servings matched)`}
      >
        {/* Subtle Bengaluru radial grid */}
        <circle cx={W * 0.56} cy={H * 0.48} r={120} fill="none" stroke="var(--zw-border)" strokeDasharray="4 4" />
        <circle cx={W * 0.56} cy={H * 0.48} r={220} fill="none" stroke="var(--zw-border)" strokeDasharray="4 4" />

        {/* Solved Min-Cost Max-Flow corridors */}
        {network.allocations.map((edge, idx) => {
          const donor = network.donorLookup.get(edge.donorId);
          const ngo = network.ngoLookup.get(edge.ngoId);
          if (!donor || !ngo) return null;
          const p1 = projectToSvg(donor.lat, donor.lng, W, H);
          const p2 = projectToSvg(ngo.lat, ngo.lng, W, H);
          return (
            <line
              key={`${edge.donationId}-${edge.ngoId}-${idx}`}
              x1={p1.x}
              y1={p1.y}
              x2={p2.x}
              y2={p2.y}
              stroke="var(--zw-success-fg)"
              strokeWidth={1.6}
              strokeOpacity={0.68}
            />
          );
        })}

        {/* 60 Bangalore Donors */}
        {BANGALORE_DONORS.map((donor) => {
          const p = projectToSvg(donor.lat, donor.lng, W, H);
          return (
            <circle
              key={donor.id}
              cx={p.x}
              cy={p.y}
              r={4.2}
              fill="var(--zw-oxblood)"
              stroke="var(--zw-surface)"
              strokeWidth={1.2}
            />
          );
        })}

        {/* 40 Bangalore NGOs */}
        {BANGALORE_NGOS.map((ngo) => {
          const p = projectToSvg(ngo.lat, ngo.lng, W, H);
          return (
            <circle
              key={ngo.id}
              cx={p.x}
              cy={p.y}
              r={5.2}
              fill="var(--zw-success-fg)"
              stroke="var(--zw-surface)"
              strokeWidth={1.4}
            />
          );
        })}
      </svg>

      <div className="pointer-events-none absolute top-4 right-4 rounded-full border border-[var(--zw-border)] bg-[var(--zw-surface)]/92 px-3 py-1.5 text-[12px] font-medium text-[var(--zw-ink)]">
        Bengaluru · 60 kitchens · 40 NGOs · {network.metrics.servingsRescued} servings matched
      </div>
    </div>
  );
}

export function BangaloreHeroMap(props: BangaloreHeroMapProps) {
  const hasWebGL = useMemo(() => detectWebGLSupport(), []);

  if (!hasWebGL) {
    return <StaticBangaloreSvgFallback className={props.className} />;
  }

  return (
    <Suspense
      fallback={
        <div className={props.className} aria-label="Loading interactive Bengaluru map">
          <Skeleton className="h-full w-full" />
        </div>
      }
    >
      <LazyBangaloreHeroMapInner {...props} />
    </Suspense>
  );
}
