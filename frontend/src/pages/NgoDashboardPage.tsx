import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import NumberFlow from '@number-flow/react';
import { clsx } from 'clsx';
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  List,
  MapPin,
  Search,
  ShieldAlert,
  Truck,
} from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/components/layout/AppShell';
import { DonationMapView } from '@/components/map/DonationMapView';
import {
  AllocationStatusBadge,
  Badge,
  DonationStatusBadge,
} from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { DemoBanner, EmptyState } from '@/components/ui/EmptyState';
import { LifecycleTimeline } from '@/components/ui/LifecycleTimeline';
import { Panel } from '@/components/ui/Panel';
import { Tabs } from '@/components/ui/Tabs';
import { ScreeningPanel } from '@/features/donations/ScreeningPanel';
import { CompatibilityPanel } from '@/features/matching/CompatibilityPanel';
import { ExpiryRiskCard } from '@/features/matching/ExpiryRiskCard';
import { CollectionVerificationDialog } from '@/features/pickups/CollectionVerificationDialog';
import { useLiveExpiryMonitor } from '@/hooks/useLiveClock';
import { usePlatformStore } from '@/hooks/usePlatformStore';
import {
  ALLERGEN_LABELS,
  CATEGORY_LABELS,
  DIETARY_LABELS,
  formatDateTime,
  formatQuantity,
  formatRemainingDuration,
  formatTimeWindow,
  STORAGE_LABELS,
  toDatetimeLocalValue,
  VEHICLE_LABELS,
} from '@/lib/format';
import { computeNgoUsedServings, validateAllocationRequest } from '@/lib/lifecycle';
import { computeRecommendationsForNgo } from '@/lib/matching';
import {
  predictDonationExpiryRisk,
  type ExpiryRiskPrediction,
} from '@/lib/spoilageRiskModel';
import type {
  Allocation,
  DonationCategory,
  Pickup,
  VehicleType,
} from '@/types/domain';

const COURIER_STORAGE_KEY = 'zerowaste-last-courier-v1';

function readStoredCourierName(): string {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(COURIER_STORAGE_KEY) || 'Ananya Menon';
    }
  } catch {
    // Ignore storage access errors in restricted/headless contexts
  }
  return 'Ananya Menon';
}

export function NgoDashboardPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const nowMs = useLiveExpiryMonitor();
  const {
    organizations,
    donations,
    allocations,
    pickups,
    statusEvents,
    profile,
    activeNgoId,
    reserveAllocation,
    schedulePickup,
    completeCollection,
    markPickupUnsuccessful,
    recordDistribution,
    completeAllocation,
  } = usePlatformStore();

  const isDemo = Boolean(profile?.isDemo);
  const resolvedNgoId = profile && !profile.isDemo ? profile.organizationId : activeNgoId;
  const activeNgo =
    organizations.find((o) => o.id === resolvedNgoId && o.role === 'ngo') ??
    organizations.find((o) => o.role === 'ngo')!;

  const tab = searchParams.get('tab') ?? 'feed';
  const setTab = (next: string) => {
    const p = new URLSearchParams(searchParams);
    p.set('tab', next);
    setSearchParams(p, { replace: true });
  };

  const [feedViewMode, setFeedViewMode] = useState<'list' | 'map'>('list');

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<DonationCategory | 'all'>('all');
  const [sortBy, setSortBy] = useState<'match' | 'urgent' | 'nearest' | 'risk'>('match');
  const [hideAvoidedAllergens, setHideAvoidedAllergens] = useState(false);
  const [selectedDonationId, setSelectedDonationId] = useState<string | null>(null);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [reserveServingsInput, setReserveServingsInput] = useState('30');
  const [reserveNotes, setReserveNotes] = useState('');
  const [reserveError, setReserveError] = useState<string | null>(null);
  const [reserving, setReserving] = useState(false);

  // Pickup scheduling state
  const [scheduleTarget, setScheduleTarget] = useState<Allocation | null>(null);
  const [pickupTime, setPickupTime] = useState('');
  const [pickupError, setPickupError] = useState<string | null>(null);
  const [vehicleType, setVehicleType] = useState<VehicleType>(
    activeNgo.hasColdChainTransport ? 'insulated_van' : 'sedan_totes',
  );
  const [courierName, setCourierName] = useState(readStoredCourierName);
  const [containersCount, setContainersCount] = useState('2');

  // Collection & Distribution dialogs
  const [verifyPickupTarget, setVerifyPickupTarget] = useState<{
    pickup: Pickup;
    title: string;
    servings: number;
  } | null>(null);
  const [unsuccessfulTarget, setUnsuccessfulTarget] = useState<Pickup | null>(null);
  const [unsuccessfulReason, setUnsuccessfulReason] = useState('');
  const [distributeTarget, setDistributeTarget] = useState<Allocation | null>(null);
  const [distributedServingsInput, setDistributedServingsInput] = useState('');
  const [distributionNotes, setDistributionNotes] = useState('');
  const [distributionError, setDistributionError] = useState<string | null>(null);

  useEffect(() => {
    setVehicleType(activeNgo.hasColdChainTransport ? 'insulated_van' : 'sedan_totes');
    setSelectedDonationId(null);
    setReserveError(null);
    setMobileInspectorOpen(false);
  }, [activeNgo.id, activeNgo.hasColdChainTransport]);

  const ngoCapacityMax = activeNgo.dailyCapacityServings ?? 150;
  const ngoUsedServings = useMemo(
    () => computeNgoUsedServings(activeNgo.id, allocations),
    [activeNgo.id, allocations],
  );
  const ngoRemainingCapacity = Math.max(0, ngoCapacityMax - ngoUsedServings);

  const recommendations = useMemo(
    () => computeRecommendationsForNgo(activeNgo, donations, organizations, allocations, nowMs),
    [activeNgo, donations, organizations, allocations, nowMs],
  );

  const filteredRecommendations = useMemo(() => {
    return recommendations.filter((rec) => {
      const don = donations.find((d) => d.id === rec.donationId);
      if (!don) return false;
      if (categoryFilter !== 'all' && don.category !== categoryFilter) return false;
      if (hideAvoidedAllergens && (rec.avoidedAllergenMatches?.length ?? 0) > 0) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const donor = organizations.find((o) => o.id === don.donorId);
        if (
          !don.title.toLowerCase().includes(q) &&
          !(donor?.name.toLowerCase().includes(q) ?? false)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [recommendations, donations, organizations, categoryFilter, hideAvoidedAllergens, searchQuery]);

  const ngoOrganizations = useMemo(
    () => organizations.filter((o) => o.role === 'ngo'),
    [organizations],
  );

  const expiryRisksByDonationId = useMemo(() => {
    const map = new Map<string, ExpiryRiskPrediction>();
    for (const rec of filteredRecommendations) {
      const don = donations.find((d) => d.id === rec.donationId);
      if (!don) continue;
      const donor = organizations.find((o) => o.id === don.donorId);
      map.set(don.id, predictDonationExpiryRisk(don, donor, ngoOrganizations, nowMs));
    }
    return map;
  }, [filteredRecommendations, donations, organizations, ngoOrganizations, nowMs]);

  const sortedRecommendations = useMemo(() => {
    if (sortBy === 'match') return filteredRecommendations;
    const list = [...filteredRecommendations];
    list.sort((a, b) => {
      if (sortBy === 'nearest') {
        return a.schematicDistanceKm - b.schematicDistanceKm;
      }
      if (sortBy === 'urgent') {
        const donA = donations.find((d) => d.id === a.donationId);
        const donB = donations.find((d) => d.id === b.donationId);
        const expA = donA ? new Date(donA.expiresAt).getTime() : Number.MAX_SAFE_INTEGER;
        const expB = donB ? new Date(donB.expiresAt).getTime() : Number.MAX_SAFE_INTEGER;
        return expA - expB;
      }
      const riskA = expiryRisksByDonationId.get(a.donationId)?.riskPct ?? 0;
      const riskB = expiryRisksByDonationId.get(b.donationId)?.riskPct ?? 0;
      return riskB - riskA;
    });
    return list;
  }, [filteredRecommendations, sortBy, donations, expiryRisksByDonationId]);

  const selectedRec =
    sortedRecommendations.find((r) => r.donationId === selectedDonationId) ??
    sortedRecommendations[0] ??
    null;
  const selectedDonation = selectedRec
    ? donations.find((d) => d.id === selectedRec.donationId) ?? null
    : null;
  const selectedDonor = selectedDonation
    ? organizations.find((o) => o.id === selectedDonation.donorId)
    : undefined;

  const selectedRisk = selectedDonation
    ? expiryRisksByDonationId.get(selectedDonation.id) ??
      predictDonationExpiryRisk(selectedDonation, selectedDonor, ngoOrganizations, nowMs)
    : null;

  useEffect(() => {
    if (selectedRec && selectedDonation) {
      const suggested = Math.max(
        1,
        Math.min(
          selectedRec.recommendedServings || selectedDonation.remainingServings,
          selectedDonation.remainingServings,
          Math.max(1, ngoRemainingCapacity),
        ),
      );
      setReserveServingsInput(String(suggested));
      setReserveError(null);
    }
  }, [selectedRec?.donationId]);

  const myAllocations = useMemo(
    () =>
      allocations
        .filter((a) => a.ngoId === activeNgo.id)
        .sort((a, b) => new Date(b.reservedAt).getTime() - new Date(a.reservedAt).getTime()),
    [allocations, activeNgo.id],
  );

  const activeAllocations = useMemo(
    () =>
      myAllocations.filter((a) =>
        ['reserved', 'pickup_scheduled', 'collected', 'distributed'].includes(a.status),
      ),
    [myAllocations],
  );

  const historyAllocations = useMemo(
    () =>
      myAllocations.filter((a) =>
        ['completed', 'cancelled', 'pickup_unsuccessful'].includes(a.status),
      ),
    [myAllocations],
  );

  const handleReserve = async (e: React.FormEvent): Promise<boolean> => {
    e.preventDefault();
    if (!selectedDonation) return false;

    const requested = Number(reserveServingsInput);
    const check = validateAllocationRequest(
      selectedDonation,
      activeNgo,
      requested,
      allocations,
    );
    if (!check.valid) {
      setReserveError(check.error ?? 'Invalid allocation quantity.');
      return false;
    }

    setReserveError(null);
    setReserving(true);
    try {
      await reserveAllocation({
        donationId: selectedDonation.id,
        ngoId: activeNgo.id,
        requestedServings: requested,
        notes: reserveNotes,
      });
      setReserveNotes('');
      toast.success(`Reserved ${requested} servings from "${selectedDonation.title}"`, {
        action: {
          label: 'Schedule pickup',
          onClick: () => setTab('pickups'),
        },
      });
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reserve allocation.';
      setReserveError(msg);
      toast.error(msg);
      return false;
    } finally {
      setReserving(false);
    }
  };

  const openScheduleModal = (alc: Allocation) => {
    const don = donations.find((d) => d.id === alc.donationId);
    const defaultTime = don
      ? new Date(
          Math.max(
            Date.now() + 25 * 60_000,
            new Date(don.pickupWindowStart).getTime() + 15 * 60_000,
          ),
        ).toISOString()
      : new Date(Date.now() + 30 * 60_000).toISOString();
    setPickupTime(toDatetimeLocalValue(defaultTime));
    setContainersCount(String(Math.max(1, Math.ceil(alc.allocatedServings / 25))));
    setPickupError(null);
    setScheduleTarget(alc);
  };

  return (
    <AppShell workspaceRole="ngo">
      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 space-y-6">
        {isDemo && (
          <DemoBanner contextLabel="Distance and compatibility rankings are running on local sample records in your browser." />
        )}

        {/* NGO Profile & Unified Capacity Strip */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="font-serif text-[32px] font-semibold leading-tight tracking-[-0.02em] text-[var(--zw-ink)]">
                {activeNgo.name}
              </h1>
              <p className="mt-1 text-[14px] text-[var(--zw-ink-muted)]">
                {activeNgo.institutionType} · {activeNgo.neighborhood} · Operating {activeNgo.operatingWindowLabel}
              </p>
              {(activeNgo.dietaryCapabilities?.length ?? 0) > 0 && (
                <p className="mt-0.5 text-[12.5px] text-[var(--zw-ink-muted)]">
                  Accepts {(activeNgo.dietaryCapabilities ?? []).map((tag) => DIETARY_LABELS[tag]).join(' · ')}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={activeNgo.hasColdChainTransport ? 'success' : 'neutral'}>
                {activeNgo.hasColdChainTransport ? 'Cold-chain equipped' : 'Ambient transport'}
              </Badge>
              {(activeNgo.avoidedAllergens?.length ?? 0) > 0 && (
                <Badge tone="review">
                  Avoids {activeNgo.avoidedAllergens!.map((al) => ALLERGEN_LABELS[al]).join(', ')}
                </Badge>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 divide-x divide-[var(--zw-border)] overflow-hidden rounded-[var(--zw-radius-card)] border border-[var(--zw-border)] bg-[var(--zw-surface)]">
            <div className="px-4 py-3.5 sm:px-5">
              <div className="text-[12px] font-medium text-[var(--zw-ink-muted)]">Open matches</div>
              <div className="mt-0.5 font-serif text-[28px] sm:text-[30px] font-semibold leading-tight tabular-nums text-[var(--zw-ink)]">
                <NumberFlow value={recommendations.length} />
              </div>
            </div>
            <div className="px-4 py-3.5 sm:px-5">
              <div className="text-[12px] font-medium text-[var(--zw-ink-muted)]">Capacity open</div>
              <div className="mt-0.5 flex flex-wrap items-baseline gap-1.5 font-serif text-[28px] sm:text-[30px] font-semibold leading-tight tabular-nums text-[var(--zw-oxblood)]">
                <NumberFlow value={ngoRemainingCapacity} />
                <span className="font-sans text-[12.5px] font-normal text-[var(--zw-ink-muted)]">
                  / {ngoCapacityMax} daily
                </span>
              </div>
            </div>
            <div className="px-4 py-3.5 sm:px-5">
              <div className="text-[12px] font-medium text-[var(--zw-ink-muted)]">Active pickups</div>
              <div className="mt-0.5 font-serif text-[28px] sm:text-[30px] font-semibold leading-tight tabular-nums text-[var(--zw-ink)]">
                <NumberFlow value={activeAllocations.length} />
              </div>
            </div>
          </div>
        </div>

        {/* Workspace Navigation Tabs */}
        <Tabs
          value={tab}
          onValueChange={setTab}
          options={[
            { value: 'feed', label: 'Recommended feed', count: recommendations.length },
            { value: 'pickups', label: 'My allocations & pickups', count: activeAllocations.length },
            { value: 'history', label: 'Distribution history', count: historyAllocations.length },
          ]}
        />

        {/* TAB 1: Recommended Feed */}
        {tab === 'feed' && (
          <div className="grid gap-5 lg:grid-cols-12 items-start">
            <div className="lg:col-span-6 space-y-3.5">
              <div className="flex flex-wrap gap-2.5">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--zw-ink-muted)]" aria-hidden="true" />
                  <input
                    type="search"
                    aria-label="Search available donations"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search food or donor kitchen…"
                    className="h-10 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-surface)] pl-9 pr-3 text-[13.5px]"
                  />
                </div>
                <select
                  aria-label="Filter by food category"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as DonationCategory | 'all')}
                  className="h-10 rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-surface)] px-3 text-[13.5px]"
                >
                  <option value="all">All categories</option>
                  {(Object.keys(CATEGORY_LABELS) as DonationCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Sort available donations"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'match' | 'urgent' | 'nearest' | 'risk')}
                  className="h-10 rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-surface)] px-3 text-[13.5px] text-[var(--zw-ink)]"
                >
                  <option value="match">Best match</option>
                  <option value="urgent">Expiring soon</option>
                  <option value="nearest">Nearest</option>
                  <option value="risk">Highest risk</option>
                </select>
                {(activeNgo.avoidedAllergens?.length ?? 0) > 0 && (
                  <label className="inline-flex h-10 items-center gap-2 rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-surface)] px-3 text-[13px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hideAvoidedAllergens}
                      onChange={(e) => setHideAvoidedAllergens(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[var(--zw-oxblood)]"
                    />
                    Hide avoided allergens
                  </label>
                )}

                <div
                  role="group"
                  aria-label="Discovery view mode"
                  className="inline-flex h-10 items-center rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-surface)] p-0.5 shrink-0"
                >
                  <button
                    type="button"
                    aria-pressed={feedViewMode === 'list'}
                    onClick={() => {
                      setFeedViewMode('list');
                    }}
                    className={clsx(
                      'inline-flex h-8.5 items-center gap-1.5 rounded-[calc(var(--zw-radius-control)-2px)] px-2.5 text-[13px] font-medium transition-colors cursor-pointer',
                      feedViewMode === 'list'
                        ? 'bg-[var(--zw-oxblood)] text-[var(--zw-surface)]'
                        : 'text-[var(--zw-ink-muted)] hover:text-[var(--zw-ink)]',
                    )}
                  >
                    <List className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>List</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={feedViewMode === 'map'}
                    onClick={() => {
                      setFeedViewMode('map');
                    }}
                    className={clsx(
                      'inline-flex h-8.5 items-center gap-1.5 rounded-[calc(var(--zw-radius-control)-2px)] px-2.5 text-[13px] font-medium transition-colors cursor-pointer',
                      feedViewMode === 'map'
                        ? 'bg-[var(--zw-oxblood)] text-[var(--zw-surface)]'
                        : 'text-[var(--zw-ink-muted)] hover:text-[var(--zw-ink)]',
                    )}
                  >
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Map</span>
                  </button>
                </div>
              </div>

              {feedViewMode === 'map' ? (
                <DonationMapView
                  donations={sortedRecommendations
                    .map((rec) => donations.find((d) => d.id === rec.donationId))
                    .filter((d): d is NonNullable<typeof d> => Boolean(d))}
                  organizations={organizations}
                  activeNgo={activeNgo}
                  nowMs={nowMs}
                  selectedDonationId={selectedDonation?.id ?? null}
                  onSelectDonation={(donationId) => {
                    setSelectedDonationId(donationId);
                    setReserveError(null);
                    if (
                      typeof window !== 'undefined' &&
                      window.matchMedia?.('(max-width: 1023px)').matches
                    ) {
                      setMobileInspectorOpen(true);
                    }
                  }}
                />
              ) : sortedRecommendations.length === 0 ? (
                <EmptyState
                  title="No matching eligible donations"
                  description="All currently eligible donations may already be allocated, or try clearing your active filters."
                  action={
                    searchQuery.trim() || categoryFilter !== 'all' || hideAvoidedAllergens ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setSearchQuery('');
                          setCategoryFilter('all');
                          setHideAvoidedAllergens(false);
                        }}
                      >
                        Clear filters
                      </Button>
                    ) : undefined
                  }
                />
              ) : (
                <div className="space-y-2.5">
                  {sortedRecommendations.map((rec) => {
                    const don = donations.find((d) => d.id === rec.donationId);
                    if (!don) return null;
                    const donor = organizations.find((o) => o.id === don.donorId);
                    const timeInfo = formatRemainingDuration(don.expiresAt, nowMs);
                    const selected = selectedDonation?.id === don.id;
                    const avoidedClash = rec.avoidedAllergenMatches ?? [];
                    const riskPred = expiryRisksByDonationId.get(don.id);

                    return (
                      <button
                        key={don.id}
                        type="button"
                        onClick={() => {
                          setSelectedDonationId(don.id);
                          if (typeof window !== 'undefined' && window.matchMedia?.('(max-width: 1023px)').matches) {
                            setMobileInspectorOpen(true);
                          }
                        }}
                        className={clsx(
                          'w-full text-left rounded-[var(--zw-radius-card)] border p-4 transition-[background-color,border-color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.992] cursor-pointer space-y-2.5',
                          selected
                            ? 'border-[var(--zw-oxblood)] bg-[var(--zw-surface)] ring-1 ring-[var(--zw-oxblood)]/25'
                            : 'border-[var(--zw-border)] bg-[var(--zw-surface)]/80 hover:border-[var(--zw-border-strong)] hover:bg-[var(--zw-surface)]',
                        )}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="text-[15.5px] font-semibold text-[var(--zw-ink)] truncate">
                              {don.title}
                            </h3>
                            <p className="text-[12.5px] text-[var(--zw-ink-muted)]">
                              {donor?.name} · {rec.schematicDistanceKm.toFixed(1)} km (~{rec.estimatedTransitMinutes} min)
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <div className="font-serif text-[22px] font-semibold leading-none tabular-nums text-[var(--zw-oxblood)]">
                              {rec.compatibilityIndex}%
                            </div>
                            <div className="text-[10.5px] text-[var(--zw-ink-muted)]">fit index</div>
                          </div>
                        </div>

                        <p className="text-[12.5px] text-[var(--zw-ink)]">{rec.summaryReason}</p>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] pt-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold tabular-nums text-[var(--zw-ink)]">
                              {don.remainingServings}/{don.totalServings} servings
                            </span>
                            {riskPred &&
                              (riskPred.tier === 'critical' || riskPred.tier === 'elevated' ? (
                                <Badge tone={riskPred.tier === 'critical' ? 'error' : 'review'}>
                                  {riskPred.tier === 'critical'
                                    ? `Critical risk · ${riskPred.riskPct}%`
                                    : `Elevated risk · ${riskPred.riskPct}%`}
                                </Badge>
                              ) : (
                                <span className="text-[var(--zw-ink-muted)] tabular-nums">
                                  Low risk · {riskPred.riskPct}%
                                </span>
                              ))}
                            {don.allergens.length > 0 && (
                              <Badge
                                tone={avoidedClash.length > 0 ? 'error' : 'review'}
                                icon={<ShieldAlert className="h-3 w-3" />}
                              >
                                {avoidedClash.length > 0
                                  ? `Avoided allergen: ${avoidedClash.map((a) => ALLERGEN_LABELS[a]).join(', ')}`
                                  : don.allergens.map((a) => ALLERGEN_LABELS[a]).join(', ')}
                              </Badge>
                            )}
                          </div>
                          <span
                            className={clsx(
                              'inline-flex items-center gap-1 tabular-nums',
                              timeInfo.isUrgent
                                ? 'font-semibold text-[var(--zw-error-fg)]'
                                : 'text-[var(--zw-ink-muted)]',
                            )}
                          >
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            {timeInfo.label}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right Contextual Inspector: Explainability + Reservation (Desktop inline, Mobile drawer) */}
            <div className="hidden lg:block lg:col-span-6">
              {selectedDonation && selectedRec ? (
                <Panel
                  surface="paper"
                  padding="lg"
                  className="space-y-5 sticky top-20 lg:max-h-[calc(100vh-6.5rem)] lg:overflow-y-auto"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--zw-border)] pb-4">
                    <div>
                      <h2 className="font-serif text-[22px] font-semibold leading-snug text-[var(--zw-ink)]">
                        {selectedDonation.title}
                      </h2>
                      <p className="mt-1 flex items-center gap-1.5 text-[13px] text-[var(--zw-ink-muted)]">
                        <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {selectedDonor?.name} · {selectedDonation.locationLabel}
                      </p>
                    </div>
                    <DonationStatusBadge status={selectedDonation.status} />
                  </div>

                  {/* Operational facts */}
                  <dl className="grid grid-cols-2 sm:grid-cols-3 border-y border-[var(--zw-border)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--zw-border)] text-[12.5px]">
                    <div className="py-2.5 sm:pr-3">
                      <dt className="text-[var(--zw-ink-muted)]">Open quantity</dt>
                      <dd className="mt-0.5 font-semibold tabular-nums">
                        {selectedDonation.remainingServings} servings ({formatQuantity(selectedDonation.quantityValue, selectedDonation.quantityUnit)})
                      </dd>
                    </div>
                    <div className="py-2.5 sm:px-3">
                      <dt className="text-[var(--zw-ink-muted)]">Storage</dt>
                      <dd className="mt-0.5 font-medium">{STORAGE_LABELS[selectedDonation.storageCondition]}</dd>
                    </div>
                    <div className="col-span-2 sm:col-span-1 py-2.5 sm:pl-3">
                      <dt className="text-[var(--zw-ink-muted)]">Pickup window</dt>
                      <dd className="mt-0.5 font-medium tabular-nums">
                        {formatTimeWindow(selectedDonation.pickupWindowStart, selectedDonation.pickupWindowEnd)}
                      </dd>
                    </div>
                  </dl>

                  {/* Allergen clash alert if NGO avoids any declared allergen */}
                  {(selectedRec.avoidedAllergenMatches?.length ?? 0) > 0 && (
                    <div
                      role="alert"
                      className="rounded-[var(--zw-radius-control)] border border-[var(--zw-error-border)] bg-[var(--zw-error-bg)]/70 px-3.5 py-2.5 text-[12.5px] font-medium text-[var(--zw-error-fg)]"
                    >
                      Allergen notice: This batch declares{' '}
                      <strong>
                        {selectedRec.avoidedAllergenMatches!.map((a) => ALLERGEN_LABELS[a]).join(', ')}
                      </strong>
                      , which is listed under {activeNgo.name}&apos;s avoided allergens.
                    </div>
                  )}

                  {/* Reserve allocation form */}
                  <form
                    onSubmit={handleReserve}
                    className="rounded-[var(--zw-radius-card)] border border-[var(--zw-oxblood)]/35 bg-[var(--zw-rose-wash)]/35 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[14px] font-semibold text-[var(--zw-ink)]">
                        Reserve allocation
                      </span>
                      <span className="text-[12px] tabular-nums text-[var(--zw-ink-muted)]">
                        Max allowable: {Math.min(selectedDonation.remainingServings, ngoRemainingCapacity)} servings
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <label htmlFor="reserve-servings" className="sr-only">
                        Servings to reserve
                      </label>
                      <input
                        id="reserve-servings"
                        type="number"
                        min={1}
                        step={1}
                        value={reserveServingsInput}
                        onChange={(e) => {
                          setReserveServingsInput(e.target.value);
                          setReserveError(null);
                        }}
                        className="h-10 w-28 rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 text-[14px] font-semibold tabular-nums"
                      />
                      {[
                        { label: 'Half open', val: Math.max(1, Math.floor(selectedDonation.remainingServings / 2)) },
                        { label: 'Max fit', val: Math.max(1, Math.min(selectedDonation.remainingServings, ngoRemainingCapacity)) },
                      ].map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            setReserveServingsInput(String(preset.val));
                            setReserveError(null);
                          }}
                          className="rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-surface)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--zw-ink)] hover:border-[var(--zw-oxblood)] cursor-pointer"
                        >
                          {preset.label} ({preset.val})
                        </button>
                      ))}
                    </div>

                    <input
                      type="text"
                      aria-label="Allocation note (optional)"
                      value={reserveNotes}
                      onChange={(e) => setReserveNotes(e.target.value)}
                      placeholder="Optional kitchen dispatch note…"
                      className="h-9 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-surface)] px-3 text-[13px]"
                    />

                    {reserveError && (
                      <p role="alert" className="text-[12.5px] font-medium text-[var(--zw-error-fg)]">
                        {reserveError}
                      </p>
                    )}

                    <Button
                      type="submit"
                      variant="primary"
                      loading={reserving}
                      disabled={ngoRemainingCapacity === 0}
                    >
                      Accept &amp; reserve servings
                    </Button>
                  </form>

                  {/* 7-factor Compatibility Panel */}
                  <CompatibilityPanel recommendation={selectedRec} variant="inline" />

                  {/* Trained ML Expiry-Risk Forecast */}
                  {selectedRisk && <ExpiryRiskCard prediction={selectedRisk} variant="inline" />}

                  {/* Screening details */}
                  <ScreeningPanel screening={selectedDonation.screening} compact variant="inline" />
                </Panel>
              ) : (
                <EmptyState
                  title="No donation selected"
                  description="Pick a compatible surplus batch on the left to inspect its factor breakdown and reserve servings."
                />
              )}
            </div>
          </div>
        )}

        {/* TAB 2 & 3: Active Pickups / History */}
        {(tab === 'pickups' || tab === 'history') && (
          <div className="space-y-4">
            {(tab === 'pickups' ? activeAllocations : historyAllocations).length === 0 ? (
              <EmptyState
                title={tab === 'pickups' ? 'No active allocations' : 'No completed distributions yet'}
                description={
                  tab === 'pickups'
                    ? 'Reserve servings from the Recommended feed tab to coordinate a pickup.'
                    : 'Completed and cancelled allocations for this NGO will appear here.'
                }
                action={
                  tab === 'pickups' ? (
                    <Button variant="primary" size="sm" onClick={() => setTab('feed')}>
                      Browse recommended feed
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                {(tab === 'pickups' ? activeAllocations : historyAllocations).map((alc) => {
                  const don = donations.find((d) => d.id === alc.donationId);
                  const donor = don ? organizations.find((o) => o.id === don.donorId) : undefined;
                  const pickup = pickups.find((p) => p.allocationId === alc.id);
                  const events = statusEvents.filter((e) => e.donationId === alc.donationId);

                  return (
                    <Panel key={alc.id} surface="paper" padding="lg" className="space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--zw-border)] pb-3">
                        <div>
                          <h3 className="font-serif text-[20px] font-semibold text-[var(--zw-ink)]">
                            {don?.title ?? alc.donationId}
                          </h3>
                          <p className="text-[13px] text-[var(--zw-ink-muted)]">
                            {donor?.name} · <span className="tabular-nums font-medium text-[var(--zw-ink)]">{alc.allocatedServings} servings</span>
                          </p>
                        </div>
                        <AllocationStatusBadge status={alc.status} />
                      </div>

                      {pickup && (
                        <div className="rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-canvas)]/70 p-3 text-[13px] space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--zw-ink)]">
                              <Truck className="h-4 w-4 text-[var(--zw-oxblood)]" aria-hidden="true" />
                              {VEHICLE_LABELS[pickup.vehicleType]} · {pickup.courierName}
                            </span>
                            <span className="font-mono text-[12px] tabular-nums text-[var(--zw-ink-muted)]">
                              {formatDateTime(pickup.scheduledFor)}
                            </span>
                          </div>
                          <div className="text-[12px] text-[var(--zw-ink-muted)]">
                            {pickup.insulatedContainersCount} insulated container(s)
                            {pickup.verification && ` · Verified by ${pickup.verification.verifierName}`}
                          </div>
                          {pickup.distributionNotes && (
                            <div className="text-[12px] text-[var(--zw-success-fg)]">
                              Distribution log: {pickup.distributionNotes}
                            </div>
                          )}
                          {pickup.unsuccessfulReason && (
                            <div className="text-[12px] text-[var(--zw-error-fg)]">
                              Issue: {pickup.unsuccessfulReason}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Contextual Next Actions */}
                      <div className="flex flex-wrap gap-2">
                        {alc.status === 'reserved' && (
                          <Button variant="primary" size="sm" onClick={() => openScheduleModal(alc)}>
                            <CalendarClock className="h-4 w-4" aria-hidden="true" />
                            Schedule pickup
                          </Button>
                        )}

                        {alc.status === 'pickup_scheduled' && pickup && (
                          <>
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() =>
                                setVerifyPickupTarget({
                                  pickup,
                                  title: don?.title ?? 'Donation pickup',
                                  servings: alc.allocatedServings,
                                })
                              }
                            >
                              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                              Confirm collected
                            </Button>
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => setUnsuccessfulTarget(pickup)}
                            >
                              Report pickup issue
                            </Button>
                          </>
                        )}

                        {alc.status === 'collected' && (
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => {
                              setDistributeTarget(alc);
                              setDistributedServingsInput(String(alc.allocatedServings));
                              setDistributionNotes(`Served at ${activeNgo.name} meal counter.`);
                              setDistributionError(null);
                            }}
                          >
                            Record distribution
                          </Button>
                        )}

                        {alc.status === 'distributed' && (
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={async () => {
                              await completeAllocation(alc.id);
                              toast.success('Allocation lifecycle marked completed.');
                            }}
                          >
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                            Mark completed
                          </Button>
                        )}
                      </div>

                      {don && (
                        <LifecycleTimeline
                          currentStatus={don.status}
                          events={events.slice(0, 4)}
                        />
                      )}
                    </Panel>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Schedule Pickup Dialog */}
      <Dialog
        open={Boolean(scheduleTarget)}
        onOpenChange={(open) => {
          if (!open) setScheduleTarget(null);
        }}
        title="Schedule pickup dispatch"
        description={
          scheduleTarget
            ? `${scheduleTarget.allocatedServings} servings reserved for ${activeNgo.name}`
            : undefined
        }
        maxWidthClassName="max-w-lg"
      >
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!scheduleTarget) return;
            setPickupError(null);
            try {
              await schedulePickup({
                allocationId: scheduleTarget.id,
                scheduledFor: new Date(pickupTime).toISOString(),
                vehicleType,
                courierName,
                insulatedContainersCount: Number(containersCount) || 1,
              });
              try {
                if (typeof window !== 'undefined' && window.localStorage && courierName.trim()) {
                  window.localStorage.setItem(COURIER_STORAGE_KEY, courierName.trim());
                }
              } catch {
                // Ignore storage write errors
              }
              toast.success('Pickup dispatch scheduled.');
              setScheduleTarget(null);
            } catch (err) {
              setPickupError(err instanceof Error ? err.message : 'Unable to schedule pickup.');
            }
          }}
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="pickup-time" className="block text-[13px] font-semibold">
                Scheduled arrival
              </label>
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {[
                  { label: '+20m', mins: 20 },
                  { label: '+45m', mins: 45 },
                  { label: '+1h', mins: 60 },
                ].map((eta) => (
                  <button
                    key={eta.label}
                    type="button"
                    onClick={() => {
                      const targetDon = donations.find((d) => d.id === scheduleTarget?.donationId);
                      const rawMs = Date.now() + eta.mins * 60_000;
                      let clampedMs = rawMs;
                      if (targetDon) {
                        const startMs = new Date(targetDon.pickupWindowStart).getTime();
                        const endMs = new Date(targetDon.pickupWindowEnd).getTime();
                        if (Number.isFinite(startMs) && Number.isFinite(endMs)) {
                          const maxMs = Math.max(startMs, endMs - 5 * 60_000);
                          clampedMs = Math.max(startMs, Math.min(rawMs, maxMs));
                        }
                      }
                      setPickupTime(toDatetimeLocalValue(new Date(clampedMs).toISOString()));
                    }}
                    className="min-h-[26px] rounded-full border border-[var(--zw-border)] bg-[var(--zw-canvas)] px-2.5 text-[11.5px] font-medium text-[var(--zw-ink-muted)] transition-[border-color,color,transform] duration-150 ease-[var(--ease-out)] hover:border-[var(--zw-oxblood)] hover:text-[var(--zw-ink)] active:scale-[0.97] cursor-pointer"
                  >
                    {eta.label}
                  </button>
                ))}
              </div>
            </div>
            <input
              id="pickup-time"
              type="datetime-local"
              value={pickupTime}
              onChange={(e) => setPickupTime(e.target.value)}
              required
              className="mt-1.5 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[14px]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="pickup-vehicle" className="block text-[13px] font-semibold">
                Vehicle mode
              </label>
              <select
                id="pickup-vehicle"
                value={vehicleType}
                onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                className="mt-1.5 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[14px]"
              >
                {(Object.keys(VEHICLE_LABELS) as VehicleType[]).map((v) => (
                  <option key={v} value={v}>
                    {VEHICLE_LABELS[v]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="pickup-containers" className="block text-[13px] font-semibold">
                Insulated containers
              </label>
              <input
                id="pickup-containers"
                type="number"
                min={1}
                max={40}
                value={containersCount}
                onChange={(e) => setContainersCount(e.target.value)}
                className="mt-1.5 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[14px] tabular-nums"
              />
            </div>
          </div>

          <div>
            <label htmlFor="pickup-courier" className="block text-[13px] font-semibold">
              Courier / volunteer name
            </label>
            <input
              id="pickup-courier"
              type="text"
              required
              value={courierName}
              onChange={(e) => setCourierName(e.target.value)}
              className="mt-1.5 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[14px]"
            />
          </div>

          {pickupError && (
            <p role="alert" className="text-[12.5px] font-medium text-[var(--zw-error-fg)]">
              {pickupError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--zw-border)]">
            <Button variant="secondary" onClick={() => setScheduleTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Confirm pickup schedule
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Collection Verification Dialog */}
      {verifyPickupTarget && (
        <CollectionVerificationDialog
          open={Boolean(verifyPickupTarget)}
          onOpenChange={(open) => {
            if (!open) setVerifyPickupTarget(null);
          }}
          donationTitle={verifyPickupTarget.title}
          servings={verifyPickupTarget.servings}
          defaultVerifierName={verifyPickupTarget.pickup.courierName}
          onConfirm={async (checklist) => {
            await completeCollection(verifyPickupTarget.pickup.id, checklist);
            toast.success('Handoff verified and marked collected.');
          }}
        />
      )}

      {/* Unsuccessful Pickup Dialog */}
      <Dialog
        open={Boolean(unsuccessfulTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setUnsuccessfulTarget(null);
            setUnsuccessfulReason('');
          }
        }}
        title="Report unsuccessful pickup"
        description="Uncollected servings will be returned to the donation pool if the window remains open."
        maxWidthClassName="max-w-md"
      >
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!unsuccessfulTarget) return;
            await markPickupUnsuccessful(unsuccessfulTarget.id, unsuccessfulReason);
            toast.warning('Pickup marked unsuccessful.');
            setUnsuccessfulTarget(null);
            setUnsuccessfulReason('');
          }}
        >
          <div>
            <label htmlFor="unsuccessful-reason" className="block text-[13px] font-semibold">
              Reason observed at dock
            </label>
            <input
              id="unsuccessful-reason"
              type="text"
              required
              value={unsuccessfulReason}
              onChange={(e) => setUnsuccessfulReason(e.target.value)}
              placeholder="e.g. Core temperature below holding threshold…"
              className="mt-1.5 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[14px]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setUnsuccessfulTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger">
              Record unsuccessful pickup
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Record Distribution Dialog */}
      <Dialog
        open={Boolean(distributeTarget)}
        onOpenChange={(open) => {
          if (!open) setDistributeTarget(null);
        }}
        title="Record community distribution"
        description={
          distributeTarget
            ? `Allocated batch: ${distributeTarget.allocatedServings} servings`
            : undefined
        }
        maxWidthClassName="max-w-md"
      >
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!distributeTarget) return;
            const parsedServings = Number(distributedServingsInput);
            if (
              !Number.isInteger(parsedServings) ||
              parsedServings < 1 ||
              parsedServings > distributeTarget.allocatedServings
            ) {
              setDistributionError(
                `Enter a whole number between 1 and ${distributeTarget.allocatedServings} servings.`,
              );
              return;
            }
            setDistributionError(null);
            await recordDistribution(
              distributeTarget.id,
              parsedServings,
              distributionNotes,
            );
            toast.success('Distribution logged.');
            setDistributeTarget(null);
          }}
        >
          <div>
            <label htmlFor="dist-servings" className="block text-[13px] font-semibold">
              Servings distributed
            </label>
            <input
              id="dist-servings"
              type="number"
              min={1}
              max={distributeTarget?.allocatedServings ?? 1000}
              value={distributedServingsInput}
              onChange={(e) => {
                setDistributedServingsInput(e.target.value);
                setDistributionError(null);
              }}
              className="mt-1.5 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[14px] tabular-nums"
            />
            {distributionError && (
              <p role="alert" className="mt-1 text-[12px] font-medium text-[var(--zw-error-fg)]">
                {distributionError}
              </p>
            )}
          </div>
          <div>
            <label htmlFor="dist-notes" className="block text-[13px] font-semibold">
              Service location &amp; notes
            </label>
            <textarea
              id="dist-notes"
              rows={2}
              value={distributionNotes}
              onChange={(e) => setDistributionNotes(e.target.value)}
              className="mt-1.5 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[14px]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDistributeTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save distribution record
            </Button>
          </div>
        </form>
      </Dialog>
      {/* Mobile slide-over inspector drawer */}
      {selectedDonation && selectedRec && (
        <Dialog
          open={mobileInspectorOpen}
          onOpenChange={setMobileInspectorOpen}
          variant="drawer"
          title={selectedDonation.title}
          description={`${selectedDonor?.name ?? ''} · ${selectedDonation.locationLabel}`}
        >
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <DonationStatusBadge status={selectedDonation.status} />
              <span className="font-serif text-[20px] font-semibold tabular-nums text-[var(--zw-oxblood)]">
                {selectedRec.compatibilityIndex}% fit
              </span>
            </div>
            {(selectedRec.avoidedAllergenMatches?.length ?? 0) > 0 && (
              <div
                role="alert"
                className="rounded-[var(--zw-radius-control)] border border-[var(--zw-error-border)] bg-[var(--zw-error-bg)]/70 px-3 py-2 text-[12.5px] font-medium text-[var(--zw-error-fg)]"
              >
                Avoided allergen declared: {selectedRec.avoidedAllergenMatches!.map((a) => ALLERGEN_LABELS[a]).join(', ')}
              </div>
            )}
            <form
              onSubmit={async (e) => {
                const ok = await handleReserve(e);
                if (ok) setMobileInspectorOpen(false);
              }}
              className="rounded-[var(--zw-radius-card)] border border-[var(--zw-oxblood)]/35 bg-[var(--zw-rose-wash)]/35 p-4 space-y-3"
            >
              <div className="flex items-center justify-between text-[13px]">
                <span className="font-semibold text-[var(--zw-ink)]">Reserve allocation</span>
                <span className="tabular-nums text-[var(--zw-ink-muted)]">
                  Max {Math.min(selectedDonation.remainingServings, ngoRemainingCapacity)}
                </span>
              </div>
              <input
                type="number"
                aria-label="Mobile servings to reserve"
                min={1}
                step={1}
                value={reserveServingsInput}
                onChange={(e) => {
                  setReserveServingsInput(e.target.value);
                  setReserveError(null);
                }}
                className="h-10 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 text-[14px] font-semibold tabular-nums"
              />
              {reserveError && (
                <p role="alert" className="text-[12.5px] font-medium text-[var(--zw-error-fg)]">
                  {reserveError}
                </p>
              )}
              <Button
                type="submit"
                variant="primary"
                className="w-full"
                loading={reserving}
                disabled={ngoRemainingCapacity === 0}
              >
                Accept &amp; reserve servings
              </Button>
            </form>
            <CompatibilityPanel recommendation={selectedRec} variant="inline" />
            {selectedRisk && <ExpiryRiskCard prediction={selectedRisk} variant="inline" />}
            <ScreeningPanel screening={selectedDonation.screening} compact variant="inline" />
          </div>
        </Dialog>
      )}
    </AppShell>
  );
}
