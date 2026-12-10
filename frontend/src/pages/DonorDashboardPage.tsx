import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import NumberFlow from '@number-flow/react';
import { clsx } from 'clsx';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Copy,
  Plus,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/components/layout/AppShell';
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
import { CreateDonationDialog } from '@/features/donations/CreateDonationDialog';
import { ScreeningPanel } from '@/features/donations/ScreeningPanel';
import { ExpiryRiskCard } from '@/features/matching/ExpiryRiskCard';
import { CollectionVerificationDialog } from '@/features/pickups/CollectionVerificationDialog';
import { useLiveExpiryMonitor } from '@/hooks/useLiveClock';
import { usePlatformStore } from '@/hooks/usePlatformStore';
import { computeRecommendationsForNgo } from '@/lib/matching';
import {
  predictDonationExpiryRisk,
  type ExpiryRiskPrediction,
} from '@/lib/spoilageRiskModel';
import {
  ALLERGEN_LABELS,
  CATEGORY_LABELS,
  formatDateTime,
  formatQuantity,
  formatRemainingDuration,
  formatTimeWindow,
  STORAGE_LABELS,
  VEHICLE_LABELS,
} from '@/lib/format';
import type { Donation, Pickup } from '@/types/domain';

const ACTIVE_STATUSES = new Set<Donation['status']>([
  'created',
  'screening',
  'available',
  'matched',
  'allocated',
  'pickup_scheduled',
  'collected',
  'distributed',
]);

const HISTORY_STATUSES = new Set<Donation['status']>([
  'completed',
  'cancelled',
  'expired',
  'ineligible',
  'pickup_unsuccessful',
]);

export function DonorDashboardPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const nowMs = useLiveExpiryMonitor();
  const {
    organizations,
    donations,
    allocations,
    pickups,
    statusEvents,
    profile,
    activeDonorId,
    reviewFlaggedDonation,
    cancelDonation,
    completeCollection,
  } = usePlatformStore();

  const isDemo = Boolean(profile?.isDemo);
  const resolvedDonorId = profile && !profile.isDemo ? profile.organizationId : activeDonorId;
  const activeDonor =
    organizations.find((o) => o.id === resolvedDonorId && o.role === 'donor') ??
    organizations.find((o) => o.role === 'donor')!;

  const [createOpen, setCreateOpen] = useState(searchParams.get('new') === '1');
  const [duplicateTemplate, setDuplicateTemplate] = useState<Donation | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'urgent' | 'risk'>('newest');
  const [scopeAllDonors, setScopeAllDonors] = useState(false);
  const effectiveScopeAll = isDemo && scopeAllDonors;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [reviewNotes, setReviewNotes] = useState('');
  const [cancelTarget, setCancelTarget] = useState<Donation | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [verifyPickupTarget, setVerifyPickupTarget] = useState<{
    pickup: Pickup;
    donationTitle: string;
    servings: number;
  } | null>(null);

  const tab = searchParams.get('tab') ?? 'active';
  const setTab = (next: string) => {
    const p = new URLSearchParams(searchParams);
    p.set('tab', next);
    setSearchParams(p, { replace: true });
  };

  useEffect(() => {
    setReviewNotes('');
  }, [selectedId]);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setCreateOpen(true);
      const p = new URLSearchParams(searchParams);
      p.delete('new');
      setSearchParams(p, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const scopedDonations = useMemo(() => {
    const base = effectiveScopeAll
      ? donations
      : donations.filter((d) => d.donorId === activeDonor.id);
    return [...base].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [donations, activeDonor.id, effectiveScopeAll]);

  const counts = useMemo(() => {
    const active = scopedDonations.filter((d) => ACTIVE_STATUSES.has(d.status)).length;
    const review = scopedDonations.filter((d) => d.status === 'requires_review').length;
    const history = scopedDonations.filter((d) => HISTORY_STATUSES.has(d.status)).length;
    return { active, review, history, all: scopedDonations.length };
  }, [scopedDonations]);

  const ngoOrganizations = useMemo(
    () => organizations.filter((o) => o.role === 'ngo'),
    [organizations],
  );

  const expiryRisksByDonationId = useMemo(() => {
    const map = new Map<string, ExpiryRiskPrediction>();
    for (const don of scopedDonations) {
      if (!ACTIVE_STATUSES.has(don.status) || don.remainingServings <= 0) continue;
      const donorOrg = organizations.find((o) => o.id === don.donorId);
      map.set(don.id, predictDonationExpiryRisk(don, donorOrg, ngoOrganizations, nowMs));
    }
    return map;
  }, [scopedDonations, organizations, ngoOrganizations, nowMs]);

  const filteredDonations = useMemo(() => {
    const filtered = scopedDonations.filter((d) => {
      if (tab === 'active' && !ACTIVE_STATUSES.has(d.status)) return false;
      if (tab === 'review' && d.status !== 'requires_review') return false;
      if (tab === 'history' && !HISTORY_STATUSES.has(d.status)) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (!d.title.toLowerCase().includes(q) && !CATEGORY_LABELS[d.category].toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });

    if (sortBy === 'newest') return filtered;
    return [...filtered].sort((a, b) => {
      if (sortBy === 'urgent') {
        return new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime();
      }
      const riskA = expiryRisksByDonationId.get(a.id)?.riskPct ?? -1;
      const riskB = expiryRisksByDonationId.get(b.id)?.riskPct ?? -1;
      return riskB - riskA;
    });
  }, [scopedDonations, tab, searchQuery, sortBy, expiryRisksByDonationId]);

  const selectedDonation =
    filteredDonations.find((d) => d.id === selectedId) ??
    scopedDonations.find((d) => d.id === selectedId) ??
    filteredDonations[0] ??
    null;

  const selectedRisk =
    selectedDonation && ACTIVE_STATUSES.has(selectedDonation.status) && selectedDonation.remainingServings > 0
      ? expiryRisksByDonationId.get(selectedDonation.id) ?? null
      : null;

  const selectedNearbyNgos = useMemo(() => {
    if (
      !selectedDonation ||
      !ACTIVE_STATUSES.has(selectedDonation.status) ||
      selectedDonation.remainingServings <= 0 ||
      selectedDonation.screening.outcome !== 'eligible_for_consideration'
    ) {
      return null;
    }
    let count = 0;
    let minDistanceKm = Number.POSITIVE_INFINITY;
    for (const ngo of ngoOrganizations) {
      const recs = computeRecommendationsForNgo(
        ngo,
        [selectedDonation],
        organizations,
        allocations,
        nowMs,
      );
      if (recs.length > 0) {
        count += 1;
        minDistanceKm = Math.min(minDistanceKm, recs[0]!.schematicDistanceKm);
      }
    }
    return {
      count,
      nearestKm: Number.isFinite(minDistanceKm) ? minDistanceKm : null,
    };
  }, [selectedDonation, ngoOrganizations, organizations, allocations, nowMs]);

  const metrics = useMemo(() => {
    const activeList = scopedDonations.filter((d) => ACTIVE_STATUSES.has(d.status));
    const totalOffered = scopedDonations
      .filter((d) => d.status !== 'ineligible' && d.status !== 'cancelled')
      .reduce((s, d) => s + d.totalServings, 0);
    const totalAllocated = scopedDonations
      .filter((d) => d.status !== 'ineligible' && d.status !== 'cancelled')
      .reduce((s, d) => s + (d.totalServings - d.remainingServings), 0);
    const urgentCount = activeList.filter(
      (d) => formatRemainingDuration(d.expiresAt, nowMs).isUrgent,
    ).length;
    const scheduledPickupsCount = pickups.filter(
      (p) =>
        p.status === 'scheduled' &&
        scopedDonations.some((d) => d.id === p.donationId),
    ).length;

    return {
      activeCount: activeList.length,
      totalOffered,
      totalAllocated,
      urgentCount,
      scheduledPickupsCount,
    };
  }, [scopedDonations, pickups, nowMs]);

  const impactSummary = useMemo(() => {
    const delivered = scopedDonations.filter(
      (d) => d.status === 'distributed' || d.status === 'completed',
    );
    const deliveredServings = delivered.reduce((s, d) => s + d.totalServings, 0);
    const totalKg = scopedDonations
      .filter((d) => d.status !== 'ineligible' && d.status !== 'cancelled')
      .reduce(
        (s, d) =>
          s + (d.quantityUnit === 'kg' ? d.quantityValue : Math.round(d.totalServings * 0.32)),
        0,
      );
    return {
      deliveredCount: delivered.length,
      deliveredServings,
      totalKg,
      deliveredList: delivered,
    };
  }, [scopedDonations]);

  const urgentOrReview = useMemo(() => {
    return scopedDonations.filter(
      (d) =>
        d.status === 'requires_review' ||
        (ACTIVE_STATUSES.has(d.status) && formatRemainingDuration(d.expiresAt, nowMs).isUrgent),
    );
  }, [scopedDonations, nowMs]);

  const selectedAllocations = useMemo(
    () => (selectedDonation ? allocations.filter((a) => a.donationId === selectedDonation.id) : []),
    [allocations, selectedDonation],
  );

  const selectedEvents = useMemo(
    () => (selectedDonation ? statusEvents.filter((e) => e.donationId === selectedDonation.id) : []),
    [statusEvents, selectedDonation],
  );

  return (
    <AppShell workspaceRole="donor">
      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 space-y-6">
        {isDemo && (
          <DemoBanner contextLabel="Running on local sample records." />
        )}

        {/* Header & Primary Action */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-serif text-[32px] font-semibold leading-tight text-[var(--zw-ink)]">
              {effectiveScopeAll ? 'All donor institutions' : activeDonor.name}
            </h1>
            <p className="mt-1 text-[14px] text-[var(--zw-ink-muted)]">
              {effectiveScopeAll
                ? 'Network-wide donor surplus ledger'
                : `${activeDonor.institutionType} · ${activeDonor.addressLabel}`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isDemo && (
              <label className="inline-flex items-center gap-2 rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-surface)] px-3 py-2 text-[13px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={scopeAllDonors}
                  onChange={(e) => setScopeAllDonors(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[var(--zw-oxblood)]"
                />
                Show all network donors
              </label>
            )}
            <Button
              variant="primary"
              onClick={() => {
                setDuplicateTemplate(null);
                setCreateOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Post surplus food
            </Button>
          </div>
        </div>

        {/* Unified Operational Metrics Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 overflow-hidden rounded-[var(--zw-radius-card)] border border-[var(--zw-border)] bg-[var(--zw-surface)] [&>*]:border-[var(--zw-border)] [&>*:nth-child(n+3)]:border-t lg:[&>*:nth-child(n+3)]:border-t-0 [&>*:nth-child(2n)]:border-l lg:[&>*:nth-child(n+2)]:border-l">
          <div className="px-5 py-3.5">
            <div className="text-[12.5px] font-medium text-[var(--zw-ink-muted)]">Active listings</div>
            <div className="mt-1 font-serif text-[30px] sm:text-[32px] font-semibold leading-tight tabular-nums text-[var(--zw-ink)]">
              <NumberFlow value={metrics.activeCount} />
            </div>
          </div>

          <div className="px-5 py-3.5">
            <div className="text-[12.5px] font-medium text-[var(--zw-ink-muted)]">Servings allocated</div>
            <div className="mt-1 flex items-baseline gap-1.5 font-serif text-[30px] sm:text-[32px] font-semibold leading-tight tabular-nums text-[var(--zw-oxblood)]">
              <NumberFlow value={metrics.totalAllocated} />
              <span className="font-sans text-[14px] font-normal text-[var(--zw-ink-muted)]">
                / {metrics.totalOffered}
              </span>
            </div>
          </div>

          <div className={clsx('px-5 py-3.5', metrics.urgentCount > 0 && 'bg-[var(--zw-rose-wash)]/45')}>
            <div className="text-[12.5px] font-medium text-[var(--zw-ink-muted)]">Expiring &lt; 2h</div>
            <div className="mt-1 font-serif text-[30px] sm:text-[32px] font-semibold leading-tight tabular-nums text-[var(--zw-ink)]">
              <NumberFlow value={metrics.urgentCount} />
            </div>
          </div>

          <div className="px-5 py-3.5">
            <div className="text-[12.5px] font-medium text-[var(--zw-ink-muted)]">Scheduled pickups</div>
            <div className="mt-1 font-serif text-[30px] sm:text-[32px] font-semibold leading-tight tabular-nums text-[var(--zw-ink)]">
              <NumberFlow value={metrics.scheduledPickupsCount} />
            </div>
          </div>
        </div>

        {/* Attention strip for deadline/review items */}
        {urgentOrReview.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--zw-radius-control)] border border-[var(--zw-review-border)] bg-[var(--zw-review-bg)]/45 px-4 py-2.5">
            <div className="flex items-center gap-2.5 text-[13px] text-[var(--zw-ink)]">
              <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--zw-review-fg)]" aria-hidden="true" />
              <span>
                <strong>{urgentOrReview.length}</strong> urgent or awaiting review
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {urgentOrReview.slice(0, 3).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(d.id);
                    if (d.status === 'requires_review') setTab('review');
                    if (typeof window !== 'undefined' && window.matchMedia?.('(max-width: 1023px)').matches) {
                      setMobileInspectorOpen(true);
                    }
                  }}
                  className="rounded-full border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-1 text-[12px] font-medium text-[var(--zw-ink)] transition-[border-color,transform] duration-150 ease-[var(--ease-out)] hover:border-[var(--zw-oxblood)] active:scale-[0.97] cursor-pointer"
                >
                  {d.title.slice(0, 28)}{d.title.length > 28 ? '…' : ''}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Workspace Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs
            value={tab}
            onValueChange={setTab}
            options={[
              { value: 'active', label: 'Active', count: counts.active },
              { value: 'review', label: 'Needs review', count: counts.review },
              { value: 'history', label: 'History', count: counts.history },
              { value: 'all', label: 'All', count: counts.all },
              { value: 'impact', label: 'Impact' },
            ]}
          />

          {tab !== 'impact' && (
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-60">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--zw-ink-muted)]" aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Filter donor listings"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter by food or category…"
                  className="h-9 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-surface)] pl-9 pr-3 text-[13px]"
                />
              </div>
              <select
                aria-label="Sort donor listings"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'newest' | 'urgent' | 'risk')}
                className="h-9 rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-surface)] px-3 text-[13px] text-[var(--zw-ink)]"
              >
                <option value="newest">Newest</option>
                <option value="urgent">Expiring soon</option>
                <option value="risk">Highest risk</option>
              </select>
            </div>
          )}
        </div>

        {tab === 'impact' ? (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[var(--zw-border)] overflow-hidden rounded-[var(--zw-radius-card)] border border-[var(--zw-border)] bg-[var(--zw-surface)]">
              <div className="px-5 py-4">
                <div className="text-[12.5px] font-medium text-[var(--zw-ink-muted)]">Delivered batches</div>
                <div className="mt-1 font-serif text-[32px] font-semibold leading-tight tabular-nums text-[var(--zw-ink)]">
                  <NumberFlow value={impactSummary.deliveredCount} />
                </div>
              </div>
              <div className="px-5 py-4">
                <div className="text-[12.5px] font-medium text-[var(--zw-ink-muted)]">Servings delivered</div>
                <div className="mt-1 font-serif text-[32px] font-semibold leading-tight tabular-nums text-[var(--zw-oxblood)]">
                  <NumberFlow value={impactSummary.deliveredServings} />
                </div>
              </div>
              <div className="px-5 py-4">
                <div className="text-[12.5px] font-medium text-[var(--zw-ink-muted)]">Estimated food rescued</div>
                <div className="mt-1 font-serif text-[32px] font-semibold leading-tight tabular-nums text-[var(--zw-ink)]">
                  <NumberFlow value={impactSummary.totalKg} /> kg
                </div>
              </div>
            </div>

            <Panel surface="paper" padding="lg" className="space-y-3">
              <h2 className="font-serif text-[20px] font-semibold text-[var(--zw-ink)]">
                Delivered donation ledger
              </h2>
              {impactSummary.deliveredList.length === 0 ? (
                <EmptyState
                  title="No completed deliveries yet"
                  description="Once claimed food is collected and distributed by a partner NGO, completed batches appear here."
                />
              ) : (
                <div className="space-y-2.5">
                  {impactSummary.deliveredList.map((don) => (
                    <div
                      key={don.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-canvas)]/60 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[14.5px] text-[var(--zw-ink)]">
                          {don.title}
                        </div>
                        <div className="text-[12.5px] text-[var(--zw-ink-muted)]">
                          {CATEGORY_LABELS[don.category]} · {don.totalServings} servings ·{' '}
                          {formatQuantity(don.quantityValue, don.quantityUnit)}
                        </div>
                      </div>
                      <DonationStatusBadge status={don.status} />
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          </div>
        ) : (
        <div className="grid gap-5 lg:grid-cols-12 items-start">
          <div className="lg:col-span-7 space-y-4">

            {filteredDonations.length === 0 ? (
              <EmptyState
                title="No listings in this view"
                description={
                  searchQuery.trim()
                    ? 'No surplus listings match your current search query.'
                    : 'Create a new surplus food donation or switch tabs to inspect earlier listings.'
                }
                action={
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {searchQuery.trim() && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setSearchQuery('');
                        }}
                      >
                        Clear search
                      </Button>
                    )}
                    <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Create donation
                    </Button>
                  </div>
                }
              />
            ) : (
              <div className="space-y-2.5">
                {filteredDonations.map((don) => {
                  const selected = selectedDonation?.id === don.id;
                  const timeInfo = formatRemainingDuration(don.expiresAt, nowMs);
                  const allocatedPct =
                    don.totalServings > 0
                      ? Math.round(((don.totalServings - don.remainingServings) / don.totalServings) * 100)
                      : 0;
                  const donorOrg = organizations.find((o) => o.id === don.donorId);
                  const riskPred = expiryRisksByDonationId.get(don.id);

                  return (
                    <button
                      key={don.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(don.id);
                        if (typeof window !== 'undefined' && window.matchMedia?.('(max-width: 1023px)').matches) {
                          setMobileInspectorOpen(true);
                        }
                      }}
                      className={clsx(
                        'w-full text-left rounded-[var(--zw-radius-card)] border p-4 transition-[background-color,border-color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.992] cursor-pointer',
                        selected
                          ? 'border-[var(--zw-oxblood)] bg-[var(--zw-surface)] ring-1 ring-[var(--zw-oxblood)]/25'
                          : 'border-[var(--zw-border)] bg-[var(--zw-surface)]/80 hover:border-[var(--zw-border-strong)] hover:bg-[var(--zw-surface)]',
                      )}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-[15.5px] font-semibold text-[var(--zw-ink)] truncate">
                            {don.title}
                          </h3>
                          <p className="mt-0.5 text-[12.5px] text-[var(--zw-ink-muted)]">
                            {CATEGORY_LABELS[don.category]} · {formatQuantity(don.quantityValue, don.quantityUnit)}
                            {effectiveScopeAll && donorOrg ? ` · ${donorOrg.name}` : ''}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {riskPred && (riskPred.tier === 'critical' || riskPred.tier === 'elevated') && (
                            <Badge tone={riskPred.tier === 'critical' ? 'error' : 'review'}>
                              {riskPred.tier === 'critical'
                                ? `Critical risk · ${riskPred.riskPct}%`
                                : `Elevated risk · ${riskPred.riskPct}%`}
                            </Badge>
                          )}
                          <DonationStatusBadge status={don.status} />
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2 text-[12.5px]">
                        <div>
                          <span className="text-[var(--zw-ink-muted)]">Servings: </span>
                          <span className="font-semibold tabular-nums text-[var(--zw-ink)]">
                            {don.remainingServings} open / {don.totalServings}
                          </span>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--zw-surface-muted)]">
                            <div
                              style={{ width: `${allocatedPct}%` }}
                              className="h-full bg-[var(--zw-oxblood)]"
                            />
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 text-[var(--zw-ink-muted)]">
                          <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span className={clsx('tabular-nums', timeInfo.isUrgent && 'font-semibold text-[var(--zw-error-fg)]')}>
                            {timeInfo.label}
                          </span>
                        </div>

                        <div className="text-[var(--zw-ink-muted)] sm:text-right">
                          {STORAGE_LABELS[don.storageCondition]}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Contextual Side Inspector (Desktop inline, Mobile slide-over drawer) */}
          <div className="hidden lg:block lg:col-span-5">
            {selectedDonation ? (
              <Panel
                surface="paper"
                padding="lg"
                className="space-y-5 sticky top-20 lg:max-h-[calc(100vh-6.5rem)] lg:overflow-y-auto"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--zw-border)] pb-4">
                  <div className="min-w-0">
                    <h2 className="font-serif text-[22px] font-semibold leading-snug text-[var(--zw-ink)]">
                      {selectedDonation.title}
                    </h2>
                    <p className="mt-1 text-[13px] text-[var(--zw-ink-muted)]">
                      {selectedDonation.locationLabel} · Pickup {formatTimeWindow(selectedDonation.pickupWindowStart, selectedDonation.pickupWindowEnd)}
                    </p>
                  </div>
                  <DonationStatusBadge status={selectedDonation.status} />
                </div>

                {/* Key factual specs */}
                <dl className="grid grid-cols-2 sm:grid-cols-3 border-y border-[var(--zw-border)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--zw-border)] text-[13px]">
                  <div className="py-2.5 sm:pr-3">
                    <dt className="text-[var(--zw-ink-muted)]">Remaining / Total</dt>
                    <dd className="mt-0.5 font-semibold tabular-nums text-[var(--zw-ink)]">
                      {selectedDonation.remainingServings} / {selectedDonation.totalServings} servings
                    </dd>
                  </div>
                  <div className="py-2.5 sm:px-3">
                    <dt className="text-[var(--zw-ink-muted)]">Prepared at</dt>
                    <dd className="mt-0.5 font-medium tabular-nums text-[var(--zw-ink)]">
                      {formatDateTime(selectedDonation.preparedAt)}
                    </dd>
                  </div>
                  <div className="col-span-2 sm:col-span-1 py-2.5 sm:pl-3">
                    <dt className="text-[var(--zw-ink-muted)]">Nearby NGOs</dt>
                    <dd className="mt-0.5 font-medium tabular-nums text-[var(--zw-ink)]">
                      {selectedNearbyNgos
                        ? selectedNearbyNgos.count > 0 && selectedNearbyNgos.nearestKm !== null
                          ? `${selectedNearbyNgos.count} matched · ${selectedNearbyNgos.nearestKm.toFixed(1)} km`
                          : 'None matched'
                        : selectedDonation.status === 'requires_review'
                          ? 'Awaiting release'
                          : 'Closed'}
                    </dd>
                  </div>
                </dl>

                {/* Allergens & Handling */}
                <div className="space-y-2 text-[13px]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-[var(--zw-ink)]">Allergens:</span>
                    {selectedDonation.allergens.length === 0 ? (
                      <Badge tone="neutral">None declared</Badge>
                    ) : (
                      selectedDonation.allergens.map((a) => (
                        <Badge key={a} tone="review" icon={<ShieldAlert className="h-3 w-3" />}>
                          {ALLERGEN_LABELS[a]}
                        </Badge>
                      ))
                    )}
                  </div>
                  <p className="text-[var(--zw-ink-muted)]">{selectedDonation.handlingNotes}</p>
                </div>

                {/* Manual review actions when requires_review */}
                {selectedDonation.status === 'requires_review' && (
                  <div className="rounded-[var(--zw-radius-control)] border border-[var(--zw-review-border)] bg-[var(--zw-review-bg)]/55 p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-[var(--zw-review-fg)]">
                        Manual safety review action
                      </span>
                      <Badge tone="review">Staff check</Badge>
                    </div>
                    <p className="text-[12.5px] text-[var(--zw-ink)]">
                      Verify core temperature and remaining transport window physically before releasing to the NGO feed.
                    </p>
                    <div>
                      <label htmlFor="manual-review-note" className="block text-[12px] font-medium text-[var(--zw-ink)]">
                        Dock inspection note (optional)
                      </label>
                      <input
                        id="manual-review-note"
                        type="text"
                        value={reviewNotes}
                        onChange={(e) => setReviewNotes(e.target.value)}
                        placeholder="e.g. Core probe 64 °C verified, sealed Cambros…"
                        className="mt-1 h-9 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-2.5 text-[12.5px]"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={async () => {
                          await reviewFlaggedDonation({
                            donationId: selectedDonation.id,
                            decision: 'approve_to_available',
                            reviewerName: `${activeDonor.contactName} (Safety check)`,
                            notes:
                              reviewNotes.trim() ||
                              'Physical core temperature verified; cleared for NGO feed.',
                          });
                          setReviewNotes('');
                          toast.success('Listing cleared to NGO discovery feed.');
                        }}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Approve to NGO feed
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={async () => {
                          await reviewFlaggedDonation({
                            donationId: selectedDonation.id,
                            decision: 'mark_ineligible',
                            reviewerName: `${activeDonor.contactName} (Safety check)`,
                            notes:
                              reviewNotes.trim() ||
                              'Withheld after manual temperature check.',
                          });
                          setReviewNotes('');
                          toast.info('Listing marked ineligible.');
                        }}
                      >
                        Mark ineligible
                      </Button>
                    </div>
                  </div>
                )}

                {/* Preliminary Screening Breakdown */}
                <ScreeningPanel screening={selectedDonation.screening} variant="inline" />

                {/* ML Expiry-Risk Forecast */}
                {selectedRisk && <ExpiryRiskCard prediction={selectedRisk} variant="inline" />}

                {/* Allocations & Pickups for this donation */}
                <div className="space-y-2.5">
                  <div className="text-[13px] font-semibold text-[var(--zw-ink)]">
                    Recipient NGO allocations ({selectedAllocations.length})
                  </div>
                  {selectedAllocations.length === 0 ? (
                    <p className="rounded-[var(--zw-radius-control)] border border-dashed border-[var(--zw-border)] px-3 py-2.5 text-[12.5px] text-[var(--zw-ink-muted)]">
                      No NGO reservations yet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {selectedAllocations.map((alc) => {
                        const ngo = organizations.find((o) => o.id === alc.ngoId);
                        const pickup = pickups.find((p) => p.allocationId === alc.id);
                        return (
                          <div
                            key={alc.id}
                            className="rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-canvas)]/70 p-3 text-[13px] space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-[var(--zw-ink)]">
                                {ngo?.name ?? alc.ngoId}
                              </span>
                              <AllocationStatusBadge status={alc.status} />
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--zw-ink-muted)] tabular-nums">
                              <span>{alc.allocatedServings} servings reserved</span>
                              {pickup && (
                                <span className="inline-flex items-center gap-1">
                                  <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                                  {formatDateTime(pickup.scheduledFor)} · {VEHICLE_LABELS[pickup.vehicleType]}
                                </span>
                              )}
                            </div>
                            {pickup && pickup.status === 'scheduled' && (
                              <div className="pt-1">
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() =>
                                    setVerifyPickupTarget({
                                      pickup,
                                      donationTitle: selectedDonation.title,
                                      servings: alc.allocatedServings,
                                    })
                                  }
                                >
                                  Confirm handoff collected
                                </Button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Lifecycle timeline */}
                <LifecycleTimeline
                  currentStatus={selectedDonation.status}
                  events={selectedEvents}
                />

                {/* Inspector footer actions */}
                <div className="border-t border-[var(--zw-border)] pt-3 flex flex-wrap items-center justify-between gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setDuplicateTemplate(selectedDonation);
                      setCreateOpen(true);
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Duplicate batch
                  </Button>
                  {['available', 'matched', 'allocated', 'requires_review'].includes(selectedDonation.status) && (
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => setCancelTarget(selectedDonation)}
                    >
                      Cancel donation
                    </Button>
                  )}
                </div>
              </Panel>
            ) : (
              <EmptyState
                title="Select a donation"
                description="Choose a listing on the left to inspect screening results, NGO reservations, and pickup progress."
              />
            )}
          </div>
        </div>
        )}
      </div>

      {selectedDonation && (
        <Dialog
          open={mobileInspectorOpen}
          onOpenChange={setMobileInspectorOpen}
          variant="drawer"
          title={selectedDonation.title}
          description={`${selectedDonation.locationLabel} · Pickup ${formatTimeWindow(selectedDonation.pickupWindowStart, selectedDonation.pickupWindowEnd)}`}
        >
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <DonationStatusBadge status={selectedDonation.status} />
              <span className="text-[12.5px] font-medium tabular-nums text-[var(--zw-ink-muted)]">
                {selectedDonation.remainingServings} / {selectedDonation.totalServings} servings open
              </span>
            </div>
            <ScreeningPanel screening={selectedDonation.screening} variant="inline" />
            {selectedRisk && <ExpiryRiskCard prediction={selectedRisk} variant="inline" />}
            <div className="space-y-2">
              <div className="text-[13px] font-semibold text-[var(--zw-ink)]">
                Recipient NGO allocations ({selectedAllocations.length})
              </div>
              {selectedAllocations.length === 0 ? (
                <p className="rounded-[var(--zw-radius-control)] border border-dashed border-[var(--zw-border)] px-3 py-2.5 text-[12.5px] text-[var(--zw-ink-muted)]">
                  No NGO reservations yet.
                </p>
              ) : (
                selectedAllocations.map((alc) => {
                  const ngo = organizations.find((o) => o.id === alc.ngoId);
                  const pickup = pickups.find((p) => p.allocationId === alc.id);
                  return (
                    <div
                      key={alc.id}
                      className="rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-canvas)]/70 p-3 text-[13px] space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[var(--zw-ink)]">{ngo?.name ?? alc.ngoId}</span>
                        <AllocationStatusBadge status={alc.status} />
                      </div>
                      <div className="text-[12px] text-[var(--zw-ink-muted)] tabular-nums">
                        {alc.allocatedServings} servings reserved
                        {pickup && ` · ${formatDateTime(pickup.scheduledFor)}`}
                      </div>
                      {pickup && pickup.status === 'scheduled' && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setMobileInspectorOpen(false);
                            setVerifyPickupTarget({
                              pickup,
                              donationTitle: selectedDonation.title,
                              servings: alc.allocatedServings,
                            });
                          }}
                        >
                          Confirm handoff collected
                        </Button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
            <LifecycleTimeline currentStatus={selectedDonation.status} events={selectedEvents} />
            <div className="border-t border-[var(--zw-border)] pt-3 flex flex-wrap items-center justify-between gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setMobileInspectorOpen(false);
                  setDuplicateTemplate(selectedDonation);
                  setCreateOpen(true);
                }}
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Duplicate batch
              </Button>
              {['available', 'matched', 'allocated', 'requires_review'].includes(selectedDonation.status) && (
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => {
                    setMobileInspectorOpen(false);
                    setCancelTarget(selectedDonation);
                  }}
                >
                  Cancel donation
                </Button>
              )}
            </div>
          </div>
        </Dialog>
      )}

      <CreateDonationDialog
        open={createOpen}
        onOpenChange={(next) => {
          setCreateOpen(next);
          if (!next) setDuplicateTemplate(null);
        }}
        donor={activeDonor}
        initialTemplate={duplicateTemplate}
        onCreated={(created) => {
          setDuplicateTemplate(null);
          setSelectedId(created.id);
          if (created.status === 'requires_review') setTab('review');
          else if (created.status === 'ineligible') setTab('history');
          else setTab('active');
        }}
      />

      <Dialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setCancelTarget(null);
            setCancelReason('');
          }
        }}
        title="Cancel surplus donation?"
        description={cancelTarget?.title}
        maxWidthClassName="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-[13.5px] text-[var(--zw-ink-muted)]">
            Any uncollected reservations on this listing will be cancelled and participating NGOs notified.
          </p>
          <div>
            <label htmlFor="cancel-reason" className="block text-[13px] font-semibold">
              Reason (optional)
            </label>
            <input
              id="cancel-reason"
              type="text"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g. Consumed internally or kitchen closed early…"
              className="mt-1.5 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[14px]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCancelTarget(null)}>
              Keep listing
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                if (!cancelTarget) return;
                await cancelDonation(cancelTarget.id, cancelReason);
                toast.info(`Cancelled "${cancelTarget.title}".`);
                setCancelTarget(null);
                setCancelReason('');
              }}
            >
              Confirm cancellation
            </Button>
          </div>
        </div>
      </Dialog>

      {verifyPickupTarget && (
        <CollectionVerificationDialog
          open={Boolean(verifyPickupTarget)}
          onOpenChange={(open) => {
            if (!open) setVerifyPickupTarget(null);
          }}
          donationTitle={verifyPickupTarget.donationTitle}
          servings={verifyPickupTarget.servings}
          defaultVerifierName={activeDonor.contactName}
          onConfirm={async (checklist) => {
            await completeCollection(verifyPickupTarget.pickup.id, checklist);
            toast.success('Pickup handoff confirmed as collected.');
          }}
        />
      )}
    </AppShell>
  );
}
