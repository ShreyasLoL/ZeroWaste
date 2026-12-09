import { useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import { clsx } from 'clsx';
import { Pause, Play } from 'lucide-react';
import { usePlatformStore } from '@/hooks/usePlatformStore';
import { playSoundCue } from '@/lib/soundEngine';
import { computeNgoUsedServings } from '@/lib/lifecycle';
import { evaluateRecommendation } from '@/lib/matching';
import { formatInteger } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { Panel } from '@/components/ui/Panel';

interface AllocationNetworkVizProps {
  compact?: boolean;
  className?: string;
}

interface RouteEdge {
  id: string;
  kind: 'active' | 'candidate';
  donorId: string;
  ngoId: string;
  servings: number;
  label: string;
  compatibility?: number;
  statusLabel: string;
}

export function AllocationNetworkViz({ compact = false, className }: AllocationNetworkVizProps) {
  const { organizations, donations, allocations } = usePlatformStore();
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [motionPaused, setMotionPaused] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => {
      if (e.matches) setMotionPaused(true);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const handleSvgKeyDown = (action: () => void) => (e: KeyboardEvent<SVGGElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      action();
    }
  };

  const donors = useMemo(() => {
    const donationMap = new Map(donations.map((d) => [d.id, d]));
    const activeDonorIds = new Set<string>();
    for (const alc of allocations) {
      if (alc.status === 'cancelled' || alc.status === 'pickup_unsuccessful') continue;
      const don = donationMap.get(alc.donationId);
      if (don) activeDonorIds.add(don.donorId);
    }
    const openDonorIds = new Set(
      donations.filter((d) => d.remainingServings > 0).map((d) => d.donorId),
    );
    return organizations
      .filter((o) => o.role === 'donor')
      .sort((a, b) => {
        const scoreA = (activeDonorIds.has(a.id) ? 2 : 0) + (openDonorIds.has(a.id) ? 1 : 0);
        const scoreB = (activeDonorIds.has(b.id) ? 2 : 0) + (openDonorIds.has(b.id) ? 1 : 0);
        return scoreB - scoreA;
      })
      .slice(0, 6);
  }, [allocations, donations, organizations]);

  const ngos = useMemo(() => {
    const activeNgoIds = new Set(
      allocations
        .filter((alc) => alc.status !== 'cancelled' && alc.status !== 'pickup_unsuccessful')
        .map((alc) => alc.ngoId),
    );
    return organizations
      .filter((o) => o.role === 'ngo')
      .sort((a, b) => {
        const activeDiff = (activeNgoIds.has(b.id) ? 1 : 0) - (activeNgoIds.has(a.id) ? 1 : 0);
        if (activeDiff !== 0) return activeDiff;
        const capA = (a.dailyCapacityServings ?? 0) - computeNgoUsedServings(a.id, allocations);
        const capB = (b.dailyCapacityServings ?? 0) - computeNgoUsedServings(b.id, allocations);
        return capB - capA;
      })
      .slice(0, 6);
  }, [allocations, organizations]);

  const donorPositions = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    donors.forEach((d, idx) => {
      const y = 70 + idx * 90;
      map.set(d.id, { x: 165, y });
    });
    return map;
  }, [donors]);

  const ngoPositions = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    ngos.forEach((n, idx) => {
      const y = 70 + idx * 90;
      map.set(n.id, { x: 635, y });
    });
    return map;
  }, [ngos]);

  const edges = useMemo<RouteEdge[]>(() => {
    const result: RouteEdge[] = [];
    const donationMap = new Map(donations.map((d) => [d.id, d]));
    const visibleDonorIds = new Set(donors.map((d) => d.id));
    const visibleNgoIds = new Set(ngos.map((n) => n.id));

    // Active allocation routes
    for (const alc of allocations) {
      if (alc.status === 'cancelled' || alc.status === 'pickup_unsuccessful') continue;
      const don = donationMap.get(alc.donationId);
      if (!don) continue;
      if (!visibleDonorIds.has(don.donorId) || !visibleNgoIds.has(alc.ngoId)) continue;
      result.push({
        id: `alc-${alc.id}`,
        kind: 'active',
        donorId: don.donorId,
        ngoId: alc.ngoId,
        servings: alc.allocatedServings,
        label: don.title,
        statusLabel: alc.status.replace('_', ' '),
      });
    }

    // Top candidate recommendation routes for open donations
    const openDonations = donations.filter(
      (d) =>
        d.remainingServings > 0 &&
        visibleDonorIds.has(d.donorId) &&
        d.screening.outcome === 'eligible_for_consideration' &&
        (d.status === 'available' || d.status === 'matched' || d.status === 'allocated' || d.status === 'pickup_scheduled'),
    );

    for (const don of openDonations) {
      const donor = donors.find((o) => o.id === don.donorId);
      const ranked = ngos
        .map((ngo) => evaluateRecommendation(ngo, don, donor, allocations))
        .filter((rec) => rec.compatibilityIndex >= 55 && rec.recommendedServings > 0)
        .sort((a, b) => b.compatibilityIndex - a.compatibilityIndex)
        .slice(0, 2);

      for (const rec of ranked) {
        const alreadyActive = result.some(
          (e) => e.kind === 'active' && e.donorId === don.donorId && e.ngoId === rec.ngoId,
        );
        if (alreadyActive) continue;
        result.push({
          id: `cand-${don.id}-${rec.ngoId}`,
          kind: 'candidate',
          donorId: don.donorId,
          ngoId: rec.ngoId,
          servings: rec.recommendedServings,
          label: don.title,
          compatibility: rec.compatibilityIndex,
          statusLabel: `Candidate (${rec.compatibilityIndex}% fit)`,
        });
      }
    }

    return result;
  }, [allocations, donations, donors, ngos]);

  const selectedOrg = organizations.find((o) => o.id === selectedNodeId);
  const selectedEdge = edges.find((e) => e.id === selectedEdgeId);

  const svgHeight = Math.max(donors.length, ngos.length) * 90 + 40;

  return (
    <div className={clsx('grid gap-4', compact ? 'grid-cols-1' : 'lg:grid-cols-[1.45fr_0.95fr]', className)}>
      <Panel surface="paper" padding="md" className="relative overflow-hidden">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--zw-border)] pb-3">
          <div className="flex flex-wrap items-center gap-3 text-[12px] text-[var(--zw-ink-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[var(--zw-oxblood)]" aria-hidden="true" />
              Donor node
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border-2 border-[var(--zw-oxblood)] bg-[var(--zw-surface)]" aria-hidden="true" />
              NGO node
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-[var(--zw-oxblood)]" aria-hidden="true" />
              Active allocation
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 border-t border-dashed border-[var(--zw-dusty-rose)]" aria-hidden="true" />
              Candidate route
            </span>
          </div>

          <button
            type="button"
            onClick={() => setMotionPaused((p) => !p)}
            aria-pressed={motionPaused}
            className="inline-flex items-center gap-1.5 rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-canvas)] px-2.5 py-1 text-[12px] font-medium text-[var(--zw-ink)] hover:bg-[var(--zw-surface-muted)]/60 cursor-pointer"
          >
            {motionPaused ? <Play className="h-3 w-3" aria-hidden="true" /> : <Pause className="h-3 w-3" aria-hidden="true" />}
            {motionPaused ? 'Resume flow' : 'Pause flow'}
          </button>
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 800 ${svgHeight}`}
            className="w-full min-w-[540px] h-auto select-none"
            role="img"
            aria-label="Schematic donor-to-NGO allocation network graph"
          >
            {/* Subtle column guides */}
            <text x="165" y="26" textAnchor="middle" fill="var(--zw-ink-muted)" fontSize="11" fontWeight="600">
              DONOR SURPLUS SOURCES
            </text>
            <text x="635" y="26" textAnchor="middle" fill="var(--zw-ink-muted)" fontSize="11" fontWeight="600">
              RECIPIENT NGO NODES
            </text>

            {/* Candidate & active allocation curves */}
            {edges.map((edge, idx) => {
              const p1 = donorPositions.get(edge.donorId);
              const p2 = ngoPositions.get(edge.ngoId);
              if (!p1 || !p2) return null;

              const offset = ((idx % 3) - 1) * 18;
              const d = `M ${p1.x + 14} ${p1.y} C ${p1.x + 190} ${p1.y + offset}, ${p2.x - 190} ${p2.y - offset}, ${p2.x - 14} ${p2.y}`;
              const isHighlighted =
                selectedEdgeId === edge.id ||
                selectedNodeId === edge.donorId ||
                selectedNodeId === edge.ngoId;

              const donorName = organizations.find((o) => o.id === edge.donorId)?.name ?? 'Donor';
              const ngoName = organizations.find((o) => o.id === edge.ngoId)?.name ?? 'NGO';
              const selectEdge = () => {
                playSoundCue('tap');
                setSelectedEdgeId(edge.id);
                setSelectedNodeId(null);
              };

              return (
                <g
                  key={edge.id}
                  role="button"
                  tabIndex={0}
                  aria-pressed={selectedEdgeId === edge.id}
                  aria-label={`${edge.kind === 'active' ? 'Active route' : 'Candidate route'}: ${donorName} to ${ngoName}, ${edge.servings} servings`}
                  onClick={selectEdge}
                  onKeyDown={handleSvgKeyDown(selectEdge)}
                  className="cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--zw-oxblood)]"
                >
                  <path d={d} fill="none" stroke="transparent" strokeWidth="14" />
                  <path
                    id={`route-path-${edge.id}`}
                    d={d}
                    fill="none"
                    stroke={edge.kind === 'active' ? 'var(--zw-oxblood)' : 'var(--zw-dusty-rose)'}
                    strokeWidth={isHighlighted ? 2.6 : edge.kind === 'active' ? 2 : 1.3}
                    strokeDasharray={edge.kind === 'candidate' ? '5 5' : undefined}
                    strokeOpacity={isHighlighted ? 1 : edge.kind === 'active' ? 0.85 : 0.72}
                  />
                  {edge.kind === 'active' && !motionPaused && (
                    <circle r="3.2" fill="var(--zw-oxblood)">
                      <animateMotion dur="3.6s" repeatCount="indefinite" path={d} />
                    </circle>
                  )}
                </g>
              );
            })}

            {/* Donor nodes */}
            {donors.map((donor) => {
              const pos = donorPositions.get(donor.id);
              if (!pos) return null;
              const openServings = donations
                .filter((d) => d.donorId === donor.id && ['available', 'matched', 'allocated', 'pickup_scheduled'].includes(d.status))
                .reduce((sum, d) => sum + d.remainingServings, 0);
              const selected = selectedNodeId === donor.id;

              const selectDonor = () => {
                playSoundCue('tap');
                setSelectedNodeId(donor.id);
                setSelectedEdgeId(null);
              };

              return (
                <g
                  key={donor.id}
                  role="button"
                  tabIndex={0}
                  aria-pressed={selected}
                  aria-label={`Donor node ${donor.name}, ${openServings} open servings`}
                  onClick={selectDonor}
                  onKeyDown={handleSvgKeyDown(selectDonor)}
                  className="cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--zw-oxblood)]"
                >
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r={selected ? 18 : 15}
                    fill="var(--zw-rose-wash)"
                    fillOpacity={selected ? 0.9 : 0.55}
                  />
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r="10"
                    fill="var(--zw-oxblood)"
                    stroke="var(--zw-surface)"
                    strokeWidth="2"
                  />
                  <text
                    x={pos.x - 20}
                    y={pos.y - 4}
                    textAnchor="end"
                    fill="var(--zw-ink)"
                    fontSize="12.5"
                    fontWeight="600"
                  >
                    {donor.name.length > 22 ? `${donor.name.slice(0, 21)}…` : donor.name}
                  </text>
                  <text
                    x={pos.x - 20}
                    y={pos.y + 12}
                    textAnchor="end"
                    fill="var(--zw-ink-muted)"
                    fontSize="11"
                  >
                    {openServings} open servings
                  </text>
                </g>
              );
            })}

            {/* NGO nodes */}
            {ngos.map((ngo) => {
              const pos = ngoPositions.get(ngo.id);
              if (!pos) return null;
              const used = computeNgoUsedServings(ngo.id, allocations);
              const cap = ngo.dailyCapacityServings ?? 100;
              const selected = selectedNodeId === ngo.id;

              const selectNgo = () => {
                playSoundCue('tap');
                setSelectedNodeId(ngo.id);
                setSelectedEdgeId(null);
              };

              return (
                <g
                  key={ngo.id}
                  role="button"
                  tabIndex={0}
                  aria-pressed={selected}
                  aria-label={`NGO node ${ngo.name}, ${Math.max(0, cap - used)} of ${cap} capacity open`}
                  onClick={selectNgo}
                  onKeyDown={handleSvgKeyDown(selectNgo)}
                  className="cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--zw-oxblood)]"
                >
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r={selected ? 18 : 15}
                    fill="var(--zw-surface-muted)"
                    fillOpacity={selected ? 0.85 : 0.5}
                  />
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r="10"
                    fill="var(--zw-surface)"
                    stroke="var(--zw-oxblood)"
                    strokeWidth="2.5"
                  />
                  <text
                    x={pos.x + 20}
                    y={pos.y - 4}
                    textAnchor="start"
                    fill="var(--zw-ink)"
                    fontSize="12.5"
                    fontWeight="600"
                  >
                    {ngo.name.length > 22 ? `${ngo.name.slice(0, 21)}…` : ngo.name}
                  </text>
                  <text
                    x={pos.x + 20}
                    y={pos.y + 12}
                    textAnchor="start"
                    fill="var(--zw-ink-muted)"
                    fontSize="11"
                  >
                    {Math.max(0, cap - used)}/{cap} cap open
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <p className="mt-2 text-[12px] text-[var(--zw-ink-muted)]">
          Schematic session topology (non-geographic positions). Click any node or route to inspect live session quantities.
        </p>
      </Panel>

      {!compact && (
        <Panel surface="parchment" padding="md" className="flex flex-col justify-between gap-4">
          {selectedEdge ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[16px] font-semibold text-[var(--zw-ink)]">
                  Route details
                </h3>
                <Badge tone={selectedEdge.kind === 'active' ? 'oxblood' : 'neutral'}>
                  {selectedEdge.statusLabel}
                </Badge>
              </div>
              <p className="text-[14px] font-medium text-[var(--zw-ink)]">{selectedEdge.label}</p>
              <dl className="grid grid-cols-2 gap-3 rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-surface)] p-3 text-[13px]">
                <div>
                  <dt className="text-[var(--zw-ink-muted)]">Origin</dt>
                  <dd className="font-medium text-[var(--zw-ink)]">
                    {organizations.find((o) => o.id === selectedEdge.donorId)?.name}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--zw-ink-muted)]">Destination</dt>
                  <dd className="font-medium text-[var(--zw-ink)]">
                    {organizations.find((o) => o.id === selectedEdge.ngoId)?.name}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--zw-ink-muted)]">
                    {selectedEdge.kind === 'active' ? 'Allocated volume' : 'Suggested share'}
                  </dt>
                  <dd className="font-semibold tabular-nums text-[var(--zw-oxblood)]">
                    {formatInteger(selectedEdge.servings)} servings
                  </dd>
                </div>
                {typeof selectedEdge.compatibility === 'number' && (
                  <div>
                    <dt className="text-[var(--zw-ink-muted)]">Compatibility index</dt>
                    <dd className="font-semibold tabular-nums text-[var(--zw-ink)]">
                      {selectedEdge.compatibility} / 100
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          ) : selectedOrg ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[16px] font-semibold text-[var(--zw-ink)]">{selectedOrg.name}</h3>
                <Badge tone={selectedOrg.role === 'donor' ? 'oxblood' : 'info'}>
                  {selectedOrg.role === 'donor' ? 'Donor' : 'NGO'}
                </Badge>
              </div>
              <p className="text-[13px] text-[var(--zw-ink-muted)]">
                {selectedOrg.institutionType} · {selectedOrg.neighborhood}
              </p>
              {selectedOrg.role === 'donor' ? (
                <div className="space-y-2">
                  <p className="text-[12px] font-semibold text-[var(--zw-ink-muted)]">
                    Active session donations
                  </p>
                  {donations
                    .filter((d) => d.donorId === selectedOrg.id)
                    .slice(0, 4)
                    .map((d) => (
                      <div
                        key={d.id}
                        className="rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-surface)] px-3 py-2 text-[13px]"
                      >
                        <div className="font-medium text-[var(--zw-ink)]">{d.title}</div>
                        <div className="mt-0.5 flex justify-between text-[12px] text-[var(--zw-ink-muted)] tabular-nums">
                          <span>{d.remainingServings}/{d.totalServings} open</span>
                          <span>{d.status.replace('_', ' ')}</span>
                        </div>
                      </div>
                    ))}
                </div>
              ) : (
                <div className="space-y-2 text-[13px]">
                  <div className="rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-surface)] p-3">
                    <div className="flex justify-between">
                      <span className="text-[var(--zw-ink-muted)]">Daily serving capacity</span>
                      <span className="font-semibold tabular-nums">
                        {computeNgoUsedServings(selectedOrg.id, allocations)} / {selectedOrg.dailyCapacityServings} used
                      </span>
                    </div>
                    <div className="mt-1 flex justify-between">
                      <span className="text-[var(--zw-ink-muted)]">Operating window</span>
                      <span>{selectedOrg.operatingWindowLabel}</span>
                    </div>
                    <div className="mt-1 flex justify-between">
                      <span className="text-[var(--zw-ink-muted)]">Cold-chain transport</span>
                      <span>{selectedOrg.hasColdChainTransport ? 'Equipped' : 'Ambient only'}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <h3 className="text-[16px] font-semibold text-[var(--zw-ink)]">
                Network route inspector
              </h3>
              <p className="text-[14px] text-[var(--zw-ink-muted)]">
                Select a donor source, recipient NGO, or connecting curve to inspect open capacity, allocated servings, and heuristic compatibility indices.
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2.5 pt-2 text-[13px]">
                <div className="rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-surface)] p-3">
                  <div className="text-[var(--zw-ink-muted)]">Active routes</div>
                  <div className="mt-0.5 text-[20px] font-semibold tabular-nums text-[var(--zw-oxblood)]">
                    {edges.filter((e) => e.kind === 'active').length}
                  </div>
                </div>
                <div className="rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-surface)] p-3">
                  <div className="text-[var(--zw-ink-muted)]">Candidate links</div>
                  <div className="mt-0.5 text-[20px] font-semibold tabular-nums text-[var(--zw-ink)]">
                    {edges.filter((e) => e.kind === 'candidate').length}
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="border-t border-[var(--zw-border)] pt-3 text-[12px] text-[var(--zw-ink-muted)]">
            When connected to FastAPI, candidate links reflect nearest-neighbor retrieval and constrained multi-recipient allocation optimization.
          </div>
        </Panel>
      )}
    </div>
  );
}
