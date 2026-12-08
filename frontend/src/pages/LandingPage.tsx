import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import NumberFlow from '@number-flow/react';
import {
  ArrowRight,
  Clock,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { HeroMapRedistribution } from '@/components/graphics/HeroMapRedistribution';
import {
  type DispatchStateSnapshot,
  MAP_CORRIDORS,
} from '@/components/graphics/heroMapEngine';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { Wordmark } from '@/components/layout/Wordmark';
import { AllocationNetworkViz } from '@/components/visualization/AllocationNetworkViz';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Panel';
import { TabPanel, Tabs } from '@/components/ui/Tabs';
import { useLiveExpiryMonitor } from '@/hooks/useLiveClock';
import { usePlatformStore } from '@/hooks/usePlatformStore';
import {
  EXCEPTIONAL_LIFECYCLE_STATES,
  PRIMARY_LIFECYCLE_STAGES,
} from '@/lib/lifecycle';
import { STORAGE_AGE_THRESHOLDS } from '@/lib/screening';

const STORAGE_WINDOWS = [
  {
    id: 'hot',
    label: 'Hot-held (≥ 60 °C)',
    eligibleHours: STORAGE_AGE_THRESHOLDS.hot_held_above_60c.eligibleMaxHours,
    reviewMaxHours: STORAGE_AGE_THRESHOLDS.hot_held_above_60c.reviewMaxHours,
    scaleMaxHours: 24,
    note: 'Cooked institutional trays held in electric warmers or insulated Cambro carriers. Rapid dispatch prioritized.',
  },
  {
    id: 'chilled',
    label: 'Refrigerated (≤ 5 °C)',
    eligibleHours: STORAGE_AGE_THRESHOLDS.refrigerated_below_5c.eligibleMaxHours,
    reviewMaxHours: STORAGE_AGE_THRESHOLDS.refrigerated_below_5c.reviewMaxHours,
    scaleMaxHours: 28,
    note: 'Blast-chilled prepared meals and dairy. Requires insulated totes or refrigerated van transport.',
  },
  {
    id: 'ambient',
    label: 'Ambient dry',
    eligibleHours: STORAGE_AGE_THRESHOLDS.ambient_dry.eligibleMaxHours,
    reviewMaxHours: STORAGE_AGE_THRESHOLDS.ambient_dry.reviewMaxHours,
    scaleMaxHours: 40,
    note: 'Unstuffed bakery goods, produce, and sealed dry staples. Excluded for cooked meals or chilled dairy.',
  },
  {
    id: 'frozen',
    label: 'Frozen (≤ −18 °C)',
    eligibleHours: STORAGE_AGE_THRESHOLDS.frozen_below_minus18c.eligibleMaxHours,
    reviewMaxHours: STORAGE_AGE_THRESHOLDS.frozen_below_minus18c.reviewMaxHours,
    scaleMaxHours: 128,
    note: 'Longer redistribution horizon when recipient NGOs confirm freezer receiving capacity.',
  },
] as const;

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return true;
    return window.matchMedia('(min-width: 768px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = () => setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isDesktop;
}

export function LandingPage() {
  useLiveExpiryMonitor();
  const isDesktop = useIsDesktop();
  const [heroPaused, setHeroPaused] = useState(false);
  const [selectedRouteIndex, setSelectedRouteIndex] = useState<number | null>(null);
  const [replayNonce, setReplayNonce] = useState(0);
  const [dispatchSnap, setDispatchSnap] = useState<DispatchStateSnapshot | null>(null);

  const handleReplayStory = () => {
    setSelectedRouteIndex(null);
    setHeroPaused(false);
    setReplayNonce((n) => n + 1);
  };
  const [selectedStorageId, setSelectedStorageId] = useState<(typeof STORAGE_WINDOWS)[number]['id']>('hot');
  const [selectedStageIdx, setSelectedStageIdx] = useState(3);
  const [selectedExceptionIdx, setSelectedExceptionIdx] = useState<number | null>(null);

  const donations = usePlatformStore((s) => s.donations);
  const allocations = usePlatformStore((s) => s.allocations);
  const getImpactSnapshot = usePlatformStore((s) => s.getImpactSnapshot);
  const impact = getImpactSnapshot();
  void donations;
  void allocations;

  const activeStorage = STORAGE_WINDOWS.find((w) => w.id === selectedStorageId) ?? STORAGE_WINDOWS[0];
  const activeStage = PRIMARY_LIFECYCLE_STAGES[selectedStageIdx] ?? PRIMARY_LIFECYCLE_STAGES[0]!;
  const activeException =
    selectedExceptionIdx !== null ? EXCEPTIONAL_LIFECYCLE_STATES[selectedExceptionIdx] : null;

  return (
    <div className="min-h-screen bg-[var(--zw-canvas)] text-[var(--zw-ink)]">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <SiteHeader />

      <main id="main-content">
        {/* HERO — Integrated editorial typography + Parchment Map Redistribution */}
        <section className="relative overflow-hidden border-b border-[var(--zw-border)]">
          {/* Desktop full-bleed map entering zone (mounted only at md+ so one engine runs) */}
          {isDesktop && (
            <div className="absolute inset-0 z-0">
              <HeroMapRedistribution
                paused={heroPaused}
                anchorMode="right"
                selectedRouteIndex={selectedRouteIndex}
                replayNonce={replayNonce}
                onDispatchChange={setDispatchSnap}
                onSelectRoute={setSelectedRouteIndex}
                className="h-full w-full"
              />
            </div>
          )}

          {/* Seamless parchment fade protecting left editorial typography without washing out the right map */}
          <div
            aria-hidden="true"
            className="hidden md:block pointer-events-none absolute inset-y-0 left-0 z-[1] w-[48%] bg-[linear-gradient(90deg,rgba(240,235,227,1)_0%,rgba(240,235,227,0.96)_60%,rgba(240,235,227,0.52)_84%,rgba(240,235,227,0)_100%)]"
          />

          <div className="pointer-events-none relative z-10 mx-auto grid md:min-h-[620px] lg:min-h-[680px] max-w-[1440px] grid-cols-1 md:grid-cols-12 items-center px-4 pt-12 pb-8 sm:px-6 md:py-16 lg:px-10">
            <div className="pointer-events-auto md:col-span-6 lg:col-span-5 space-y-6">
              <h1 className="font-serif text-[clamp(42px,6.2vw,82px)] font-semibold leading-[1.04] tracking-[-0.028em] text-[var(--zw-ink)]">
                Surplus has somewhere to go.
              </h1>

              <p className="max-w-[52ch] text-[17px] leading-[1.62] text-[var(--zw-ink-muted)]">
                ZeroWaste connects institutional kitchens, hostels, and event caterers with nearby NGOs through time-sensitive pickup coordination, preliminary screening rules, and transparent allocation matching.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link to="/donor?new=1">
                  <Button variant="primary" size="lg">
                    Donate food
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Link>
                <Link to="/ngo">
                  <Button variant="secondary" size="lg">
                    Find available donations
                  </Button>
                </Link>
              </div>

              <div className="pt-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-[var(--zw-border)]/80 text-[13px] text-[var(--zw-ink-muted)]">
                <span>Multi-recipient allocations</span>
                <span>Explicit allergen &amp; holding disclosures</span>
                <span>Auditable pickup handoffs</span>
              </div>
            </div>

            {/* Mobile framed map view (mounted only below md) */}
            {!isDesktop && (
              <div className="pointer-events-auto mt-8">
                <HeroMapRedistribution
                  paused={heroPaused}
                  anchorMode="center"
                  selectedRouteIndex={selectedRouteIndex}
                  replayNonce={replayNonce}
                  onDispatchChange={setDispatchSnap}
                  onSelectRoute={setSelectedRouteIndex}
                  className="h-[320px] w-full rounded-[var(--zw-radius-card)] border border-[var(--zw-border)]"
                />
              </div>
            )}

            {/* Live animated dispatch state & motion control */}
            <div className="mt-4 md:mt-0 md:col-span-6 lg:col-span-7 flex md:min-h-[440px] items-end justify-end">
              <div className="pointer-events-auto w-full md:w-auto rounded-[var(--zw-radius-card)] border border-[var(--zw-border)] bg-[var(--zw-surface)]/95 px-3.5 py-2.5 text-[12px] text-[var(--zw-ink-muted)] shadow-[var(--zw-shadow-subtle)] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      aria-hidden="true"
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                        dispatchSnap?.phase === 'arrived'
                          ? 'bg-[var(--zw-success-fg)]'
                          : 'bg-[var(--zw-oxblood)]'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--zw-ink)] truncate">
                        {dispatchSnap
                          ? `${dispatchSnap.donor.shortLabel} → ${dispatchSnap.needZone.shortLabel} · ${dispatchSnap.corridor.servingsLabel}`
                          : 'Central Bistro → East Ridge Zone · 45 servings'}
                      </div>
                      <div className="text-[11px] tabular-nums text-[var(--zw-ink-muted)]">
                        {dispatchSnap?.phaseLabel ?? 'Courier navigating streets'}
                        {dispatchSnap?.remainingKmLabel ? ` · ${dispatchSnap.remainingKmLabel}` : ''}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="flex items-center gap-1" role="group" aria-label="Select simulated dispatch route">
                      {MAP_CORRIDORS.map((c, idx) => {
                        const active = (dispatchSnap?.routeIndex ?? 0) === idx;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setSelectedRouteIndex(idx)}
                            aria-label={`Show route ${idx + 1}: ${c.itemLabel}`}
                            aria-pressed={active}
                            className={`h-5 w-5 rounded-full text-[10px] font-semibold tabular-nums transition-colors duration-150 cursor-pointer ${
                              active
                                ? 'bg-[var(--zw-oxblood)] text-[var(--zw-surface)]'
                                : 'bg-[var(--zw-canvas)] text-[var(--zw-ink-muted)] hover:text-[var(--zw-ink)]'
                            }`}
                          >
                            {idx + 1}
                          </button>
                        );
                      })}
                    </div>
                    <span aria-hidden="true" className="text-[var(--zw-border-strong)]">|</span>
                    <button
                      type="button"
                      onClick={handleReplayStory}
                      aria-label="Replay 3D to 2D dispatch story"
                      className="inline-flex items-center gap-1 font-medium text-[var(--zw-ink-muted)] hover:text-[var(--zw-oxblood)] cursor-pointer transition-colors duration-150"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      Replay
                    </button>
                    <span aria-hidden="true" className="text-[var(--zw-border-strong)]">|</span>
                    <button
                      type="button"
                      onClick={() => setHeroPaused((p) => !p)}
                      aria-pressed={heroPaused}
                      className="inline-flex items-center gap-1 font-medium text-[var(--zw-oxblood)] hover:underline cursor-pointer"
                    >
                      {heroPaused ? (
                        <>
                          <Play className="h-3 w-3" aria-hidden="true" />
                          Resume
                        </>
                      ) : (
                        <>
                          <Pause className="h-3 w-3" aria-hidden="true" />
                          Pause
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Live street route progress hairline */}
                <div className="h-[2px] w-full overflow-hidden rounded-full bg-[var(--zw-surface-muted)]/80">
                  <div
                    style={{ width: `${Math.round((dispatchSnap?.progress ?? 0.22) * 100)}%` }}
                    className={`h-full transition-[width] duration-150 ${
                      dispatchSnap?.phase === 'arrived'
                        ? 'bg-[var(--zw-success-fg)]'
                        : 'bg-[var(--zw-oxblood)]'
                    }`}
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2 — The coordination & perishability window */}
        <section id="problem" className="border-b border-[var(--zw-border)] bg-[var(--zw-surface)]">
          <div className="mx-auto grid max-w-[1440px] gap-10 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:px-10 lg:py-24">
            <div className="lg:col-span-5 space-y-4">
              <h2 className="font-serif text-[clamp(28px,3.2vw,40px)] font-semibold leading-[1.12] tracking-[-0.02em] text-[var(--zw-ink)]">
                Edible surplus fails in the hours between preparation and dispatch.
              </h2>
              <p className="text-[16px] leading-[1.65] text-[var(--zw-ink-muted)]">
                Institutional kitchens know what went unserved as soon as a meal period ends. Nearby shelters and community kitchens often lack visibility into quantity, storage temperature, allergens, and whether a courier can reach the dock before the holding window closes.
              </p>
              <p className="text-[16px] leading-[1.65] text-[var(--zw-ink-muted)]">
                ZeroWaste turns ad-hoc phone trees into structured coordination: every listing records preparation age, storage mode, and collection deadlines up front.
              </p>
            </div>

            <div className="lg:col-span-7">
              <Panel surface="parchment" padding="lg" className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[14px] font-semibold text-[var(--zw-ink)]">
                    Configured preliminary screening horizons (demo criteria)
                  </span>
                  <Badge tone="neutral" icon={<Clock className="h-3.5 w-3.5" />}>
                    Rule-based thresholds
                  </Badge>
                </div>

                <Tabs
                  value={selectedStorageId}
                  onValueChange={(next) =>
                    setSelectedStorageId(next as (typeof STORAGE_WINDOWS)[number]['id'])
                  }
                  options={STORAGE_WINDOWS.map((w) => ({
                    value: w.id,
                    label: w.label,
                  }))}
                >
                  <TabPanel value={activeStorage.id} className="space-y-4 pt-4">
                    {/* Proportional timeline bar */}
                    <div className="space-y-2.5">
                      <div className="h-5 w-full overflow-hidden rounded-full border border-[var(--zw-border)] bg-[var(--zw-surface)] flex">
                        <div
                          style={{ width: `${(activeStorage.eligibleHours / activeStorage.scaleMaxHours) * 100}%` }}
                          className="h-full bg-[var(--zw-oxblood)] transition-[width] duration-300 ease-[var(--ease-out)]"
                          title={`Eligible consideration window: 0–${activeStorage.eligibleHours}h`}
                        />
                        <div
                          style={{
                            width: `${((activeStorage.reviewMaxHours - activeStorage.eligibleHours) / activeStorage.scaleMaxHours) * 100}%`,
                          }}
                          className="h-full bg-[var(--zw-dusty-rose)] transition-[width] duration-300 ease-[var(--ease-out)]"
                          title={`Coordinator review zone: ${activeStorage.eligibleHours}–${activeStorage.reviewMaxHours}h`}
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-3 text-[12px] tabular-nums text-[var(--zw-ink-muted)]">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-sm bg-[var(--zw-oxblood)]" aria-hidden="true" />
                          Eligible for consideration: 0–{activeStorage.eligibleHours}h
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-sm bg-[var(--zw-dusty-rose)]" aria-hidden="true" />
                          Requires coordinator review: {activeStorage.eligibleHours}–{activeStorage.reviewMaxHours}h
                        </span>
                        <span>
                          &gt; {activeStorage.reviewMaxHours}h: Ineligible
                        </span>
                      </div>
                    </div>

                    <p className="text-[14px] leading-[1.6] text-[var(--zw-ink-muted)]">
                      {activeStorage.note}
                    </p>
                  </TabPanel>
                </Tabs>

                <p className="border-t border-[var(--zw-border)] pt-3 text-[12px] text-[var(--zw-ink-muted)]">
                  Preliminary software screening checks configured time and storage criteria only; it never substitutes for physical human food-safety inspection at handoff.
                </p>
              </Panel>
            </div>
          </div>
        </section>

        {/* SECTION 3 — Interactive Donation Lifecycle */}
        <section id="lifecycle" className="border-b border-[var(--zw-border)] bg-[var(--zw-canvas)]">
          <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:px-10 lg:py-24 space-y-10">
            <div className="max-w-2xl space-y-3">
              <h2 className="font-serif text-[clamp(28px,3.2vw,40px)] font-semibold leading-[1.12] tracking-[-0.02em] text-[var(--zw-ink)]">
                Every handoff follows an explicit state contract.
              </h2>
              <p className="text-[16px] text-[var(--zw-ink-muted)]">
                Allocations live independently from donation records so one surplus batch can serve multiple NGOs without misreporting partial interest as collected food.
              </p>
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {PRIMARY_LIFECYCLE_STAGES.map((stage, idx) => {
                    const active = selectedExceptionIdx === null && selectedStageIdx === idx;
                    return (
                      <button
                        key={stage.status}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setSelectedStageIdx(idx);
                          setSelectedExceptionIdx(null);
                        }}
                        className={`text-left rounded-[var(--zw-radius-control)] border px-3.5 py-3 transition-[background-color,border-color] duration-150 cursor-pointer ${
                          active
                            ? 'border-[var(--zw-oxblood)] bg-[var(--zw-surface)]'
                            : 'border-[var(--zw-border)] bg-[var(--zw-surface)]/55 hover:bg-[var(--zw-surface)]'
                        }`}
                      >
                        <div className="font-mono text-[11px] tabular-nums text-[var(--zw-ink-muted)]">
                          Stage {idx + 1}
                        </div>
                        <div className={`mt-0.5 text-[14px] font-semibold ${active ? 'text-[var(--zw-oxblood)]' : 'text-[var(--zw-ink)]'}`}>
                          {stage.label}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="pt-2">
                  <div className="mb-2 text-[12px] font-semibold text-[var(--zw-ink-muted)]">
                    Exceptional &amp; guarded states
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {EXCEPTIONAL_LIFECYCLE_STATES.map((exc, idx) => {
                      const active = selectedExceptionIdx === idx;
                      return (
                        <button
                          key={exc.status}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setSelectedExceptionIdx(idx)}
                          className={`rounded-full border px-3 py-1 text-[12px] font-medium transition-[background-color,border-color] duration-150 cursor-pointer ${
                            active
                              ? 'border-[var(--zw-oxblood)] bg-[var(--zw-rose-wash)] text-[var(--zw-oxblood)]'
                              : 'border-[var(--zw-border)] bg-[var(--zw-surface)] text-[var(--zw-ink-muted)] hover:text-[var(--zw-ink)]'
                          }`}
                        >
                          {exc.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5">
                <Panel surface="paper" padding="lg" className="h-full flex flex-col justify-between gap-5">
                  {activeException ? (
                    <div className="space-y-3">
                      <Badge tone="review">Exceptional state</Badge>
                      <h3 className="font-serif text-[26px] font-semibold text-[var(--zw-ink)]">
                        {activeException.label}
                      </h3>
                      <p className="text-[15px] leading-[1.6] text-[var(--zw-ink-muted)]">
                        {activeException.summary}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <Badge tone="oxblood">{activeStage.actor}</Badge>
                      <h3 className="font-serif text-[26px] font-semibold text-[var(--zw-ink)]">
                        {activeStage.label}
                      </h3>
                      <p className="text-[15px] leading-[1.6] text-[var(--zw-ink-muted)]">
                        {activeStage.summary}
                      </p>
                    </div>
                  )}

                  <div className="border-t border-[var(--zw-border)] pt-4 flex items-center justify-between text-[13px]">
                    <span className="text-[var(--zw-ink-muted)]">System authority</span>
                    <span className="font-mono text-[12px] text-[var(--zw-ink)]">
                      {activeException ? 'Supabase Postgres transition guard' : activeStage.backendOwner}
                    </span>
                  </div>
                </Panel>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 4 — Role Workflows: Donor vs NGO */}
        <section className="border-b border-[var(--zw-border)] bg-[var(--zw-surface)]">
          <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:px-10 lg:py-24 space-y-10">
            <div className="max-w-2xl">
              <h2 className="font-serif text-[clamp(28px,3.2vw,40px)] font-semibold leading-[1.12] tracking-[-0.02em] text-[var(--zw-ink)]">
                Built for clarity on both sides of the handoff.
              </h2>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <Panel surface="parchment" padding="lg" className="flex flex-col justify-between gap-6">
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-[var(--zw-oxblood)]">
                    <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                    <span className="text-[14px] font-semibold">Donor institutions</span>
                  </div>
                  <h3 className="font-serif text-[24px] font-semibold text-[var(--zw-ink)]">
                    Structured intake with immediate preliminary screening.
                  </h3>
                  <p className="text-[15px] leading-[1.6] text-[var(--zw-ink-muted)]">
                    Log batch weight, servings, preparation time, temperature controls, and allergens in under a minute. Flagged batches route to coordinator review before appearing on any NGO feed.
                  </p>
                  <ul className="space-y-2 pt-2 text-[14px] text-[var(--zw-ink)]">
                    <li className="flex items-center justify-between border-b border-[var(--zw-border)]/70 pb-1.5">
                      <span>Partial multi-NGO allocation tracking</span>
                      <span className="font-mono text-[12px] text-[var(--zw-ink-muted)]">Atomic servings</span>
                    </li>
                    <li className="flex items-center justify-between border-b border-[var(--zw-border)]/70 pb-1.5">
                      <span>Approaching-deadline alerts</span>
                      <span className="font-mono text-[12px] text-[var(--zw-ink-muted)]">&lt; 2h window</span>
                    </li>
                    <li className="flex items-center justify-between">
                      <span>Courier verification at collection dock</span>
                      <span className="font-mono text-[12px] text-[var(--zw-ink-muted)]">3-point check</span>
                    </li>
                  </ul>
                </div>

                <div>
                  <Link to="/donor">
                    <Button variant="primary">
                      Open donor portal
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </Link>
                </div>
              </Panel>

              <Panel surface="limestone" padding="lg" className="flex flex-col justify-between gap-6">
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-[var(--zw-oxblood)]">
                    <Truck className="h-5 w-5" aria-hidden="true" />
                    <span className="text-[14px] font-semibold">Recipient NGOs</span>
                  </div>
                  <h3 className="font-serif text-[24px] font-semibold text-[var(--zw-ink)]">
                    Explainable recommendations instead of opaque AI scores.
                  </h3>
                  <p className="text-[15px] leading-[1.6] text-[var(--zw-ink-muted)]">
                    Every recommended donation breaks down seven concrete factors—distance, remaining window, daily kitchen capacity, serving fit, category match, dietary fit, and pickup overlap.
                  </p>
                  <div className="grid grid-cols-2 gap-2 pt-2 text-[13px]">
                    <div className="rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-surface)] px-3 py-2">
                      <div className="text-[var(--zw-ink-muted)]">Distance &amp; transit</div>
                      <div className="font-semibold tabular-nums text-[var(--zw-ink)]">22% weight</div>
                    </div>
                    <div className="rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-surface)] px-3 py-2">
                      <div className="text-[var(--zw-ink-muted)]">Remaining window</div>
                      <div className="font-semibold tabular-nums text-[var(--zw-ink)]">18% weight</div>
                    </div>
                    <div className="rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-surface)] px-3 py-2">
                      <div className="text-[var(--zw-ink-muted)]">Collection capacity</div>
                      <div className="font-semibold tabular-nums text-[var(--zw-ink)]">16% weight</div>
                    </div>
                    <div className="rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-surface)] px-3 py-2">
                      <div className="text-[var(--zw-ink-muted)]">Dietary &amp; window fit</div>
                      <div className="font-semibold tabular-nums text-[var(--zw-ink)]">18% combined</div>
                    </div>
                  </div>
                </div>

                <div>
                  <Link to="/ngo">
                    <Button variant="secondary">
                      Explore NGO feed
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </Link>
                </div>
              </Panel>
            </div>
          </div>
        </section>

        {/* SECTION 5 — Live Intelligence Topology Preview */}
        <section className="border-b border-[var(--zw-border)] bg-[var(--zw-canvas)]">
          <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:px-10 lg:py-24 space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-2xl space-y-2">
                <h2 className="font-serif text-[clamp(28px,3.2vw,40px)] font-semibold leading-[1.12] tracking-[-0.02em] text-[var(--zw-ink)]">
                  Allocation paths across the active demonstration session.
                </h2>
                <p className="text-[16px] text-[var(--zw-ink-muted)]">
                  Solid lines trace active reservations; dashed paths show compatible candidate matches computed deterministically from open capacity and deadlines.
                </p>
              </div>
              <Link to="/intelligence">
                <Button variant="secondary">
                  Open full intelligence view
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
            </div>

            <AllocationNetworkViz compact />
          </div>
        </section>

        {/* SECTION 6 — Transparent Session Totals (no fabricated real-world claims) */}
        <section className="border-b border-[var(--zw-border)] bg-[var(--zw-surface)]">
          <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:px-10 space-y-6">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h2 className="font-serif text-[28px] font-semibold text-[var(--zw-ink)]">
                Demonstration session ledger
              </h2>
              <span className="text-[13px] text-[var(--zw-ink-muted)]">
                Live totals from local browser demonstration state (updates as you test workflows)
              </span>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-[var(--zw-radius-card)] border border-[var(--zw-border)] bg-[var(--zw-canvas)] p-5">
                <div className="text-[13px] text-[var(--zw-ink-muted)]">Servings offered</div>
                <div className="mt-1 font-serif text-[36px] font-semibold tabular-nums text-[var(--zw-ink)]">
                  <NumberFlow value={impact.totalServingsOffered} />
                </div>
              </div>
              <div className="rounded-[var(--zw-radius-card)] border border-[var(--zw-border)] bg-[var(--zw-canvas)] p-5">
                <div className="text-[13px] text-[var(--zw-ink-muted)]">Servings allocated</div>
                <div className="mt-1 font-serif text-[36px] font-semibold tabular-nums text-[var(--zw-oxblood)]">
                  <NumberFlow value={impact.totalServingsAllocated} />
                </div>
              </div>
              <div className="rounded-[var(--zw-radius-card)] border border-[var(--zw-border)] bg-[var(--zw-canvas)] p-5">
                <div className="text-[13px] text-[var(--zw-ink-muted)]">Servings distributed</div>
                <div className="mt-1 font-serif text-[36px] font-semibold tabular-nums text-[var(--zw-ink)]">
                  <NumberFlow value={impact.totalServingsDistributed} />
                </div>
              </div>
              <div className="rounded-[var(--zw-radius-card)] border border-[var(--zw-border)] bg-[var(--zw-canvas)] p-5">
                <div className="text-[13px] text-[var(--zw-ink-muted)]">Active allocation routes</div>
                <div className="mt-1 font-serif text-[36px] font-semibold tabular-nums text-[var(--zw-ink)]">
                  <NumberFlow value={impact.activeAllocationRoutes} />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 7 — Closing Invitation */}
        <section className="bg-[var(--zw-canvas)]">
          <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:px-10 lg:py-20 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div className="max-w-xl space-y-2">
              <h2 className="font-serif text-[clamp(28px,3vw,38px)] font-semibold leading-tight text-[var(--zw-ink)]">
                Walk through the full redistribution cycle.
              </h2>
              <p className="text-[16px] text-[var(--zw-ink-muted)]">
                Create a surplus batch as a donor, inspect compatibility and reserve shares as an NGO, and verify collection through completion.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link to="/donor?new=1">
                <Button variant="primary" size="lg">
                  Create sample donation
                </Button>
              </Link>
              <Link to="/ngo">
                <Button variant="secondary" size="lg">
                  Inspect NGO feed
                </Button>
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--zw-border)] bg-[var(--zw-surface)]">
        <div className="mx-auto flex max-w-[1440px] flex-col sm:flex-row items-start sm:items-center justify-between gap-4 px-4 py-8 sm:px-6 lg:px-10 text-[13px] text-[var(--zw-ink-muted)]">
          <div className="flex items-center gap-4">
            <Wordmark />
            <span>Frontend product foundation · Simulated demonstration data</span>
          </div>
          <nav className="flex flex-wrap gap-5" aria-label="Footer navigation">
            <Link to="/donor" className="hover:text-[var(--zw-ink)]">Donor portal</Link>
            <Link to="/ngo" className="hover:text-[var(--zw-ink)]">NGO feed</Link>
            <Link to="/intelligence" className="hover:text-[var(--zw-ink)]">Intelligence</Link>
            <Link to="/network-lab" className="hover:text-[var(--zw-ink)]">Network lab</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
