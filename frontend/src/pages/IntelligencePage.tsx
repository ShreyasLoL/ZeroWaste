import { AppShell } from '@/components/layout/AppShell';
import { AllocationNetworkViz } from '@/components/visualization/AllocationNetworkViz';
import { Badge } from '@/components/ui/Badge';
import { DemoBanner } from '@/components/ui/EmptyState';
import { Panel } from '@/components/ui/Panel';
import { usePlatformStore } from '@/hooks/usePlatformStore';
import { computeRecommendationsForNgo } from '@/lib/matching';

export function IntelligencePage() {
  const { organizations, donations, allocations, activeNgoId } = usePlatformStore();
  const activeNgo =
    organizations.find((o) => o.id === activeNgoId && o.role === 'ngo') ??
    organizations.find((o) => o.role === 'ngo')!;

  const sampleRecommendations = computeRecommendationsForNgo(
    activeNgo,
    donations,
    organizations,
    allocations,
  ).slice(0, 2);

  const contractPreview = {
    endpoint: 'POST /v1/matching/recommend',
    mode: 'simulated_deterministic_heuristic (FastAPI contract ready)',
    ngo_id: activeNgo.id,
    recommendations: sampleRecommendations.map((r) => ({
      donation_id: r.donationId,
      compatibility_index: r.compatibilityIndex,
      schematic_distance_km: r.schematicDistanceKm,
      recommended_servings: r.recommendedServings,
      factors: r.factors.map((f) => ({
        key: f.key,
        score: f.score,
        weight: f.weight,
      })),
    })),
  };

  return (
    <AppShell workspaceRole="network">
      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 space-y-6">
        <DemoBanner contextLabel="Topology positions are schematic (non-geographic). Recommendations currently use deterministic client heuristics matching the planned FastAPI intelligence contract." />

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-serif text-[32px] font-semibold leading-tight text-[var(--zw-ink)]">
              Intelligence &amp; Allocation Network
            </h1>
            <p className="mt-1 max-w-2xl text-[15px] text-[var(--zw-ink-muted)]">
              Decision-support architecture keeping deterministic screening rules, explainable compatibility ranking, and constrained multi-recipient optimization strictly separated.
            </p>
          </div>
          <Badge tone="info">FastAPI Integration Ready</Badge>
        </div>

        <AllocationNetworkViz />

        {/* Architectural Separation of Concerns */}
        <div className="grid gap-4 md:grid-cols-3">
          <Panel surface="paper" padding="md" className="space-y-2">
            <Badge tone="review">1. Deterministic rules</Badge>
            <h2 className="text-[17px] font-semibold text-[var(--zw-ink)]">
              Preliminary screening
            </h2>
            <p className="text-[13.5px] leading-[1.6] text-[var(--zw-ink-muted)]">
              Auditable threshold checks over storage mode, preparation age, and collection lead time. Never probabilistic and never claims to guarantee physical food safety.
            </p>
          </Panel>

          <Panel surface="paper" padding="md" className="space-y-2">
            <Badge tone="oxblood">2. Explainable ranking</Badge>
            <h2 className="text-[17px] font-semibold text-[var(--zw-ink)]">
              Compatibility evaluation
            </h2>
            <p className="text-[13.5px] leading-[1.6] text-[var(--zw-ink-muted)]">
              Ranks candidate donor-to-NGO pairs across 7 inspectable factors (distance, urgency, capacity, servings fit, cold-chain, diet, operating window).
            </p>
          </Panel>

          <Panel surface="paper" padding="md" className="space-y-2">
            <Badge tone="info">3. Constrained solver</Badge>
            <h2 className="text-[17px] font-semibold text-[var(--zw-ink)]">
              Multi-recipient optimization
            </h2>
            <p className="text-[13.5px] leading-[1.6] text-[var(--zw-ink-muted)]">
              Splits large surplus batches across multiple NGOs subject to remaining daily kitchen capacity, transport equipment, and hard expiry constraints.
            </p>
          </Panel>
        </div>

        {/* FastAPI Contract Preview */}
        <Panel surface="parchment" padding="md" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-[var(--zw-ink)]">
              Live intelligence payload contract preview ({activeNgo.name})
            </h2>
            <span className="font-mono text-[12px] text-[var(--zw-ink-muted)]">
              /v1/matching/recommend
            </span>
          </div>
          <pre className="overflow-x-auto rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-surface)] p-4 font-mono text-[12px] leading-[1.55] text-[var(--zw-ink)]">
            {JSON.stringify(contractPreview, null, 2)}
          </pre>
        </Panel>
      </div>
    </AppShell>
  );
}
