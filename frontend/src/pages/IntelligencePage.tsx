import { AppShell } from '@/components/layout/AppShell';
import { AllocationNetworkViz } from '@/components/visualization/AllocationNetworkViz';
import { Badge } from '@/components/ui/Badge';
import { DemoBanner } from '@/components/ui/EmptyState';
import { Panel } from '@/components/ui/Panel';
import { usePlatformStore } from '@/hooks/usePlatformStore';
import { getFoodVisionMetadata } from '@/lib/foodVisionModel';
import { computeRecommendationsForNgo } from '@/lib/matching';
import {
  getSpoilageModelMetadata,
  predictDonationExpiryRisk,
} from '@/lib/spoilageRiskModel';

export function IntelligencePage() {
  const { organizations, donations, allocations, activeNgoId } = usePlatformStore();
  const activeNgo =
    organizations.find((o) => o.id === activeNgoId && o.role === 'ngo') ??
    organizations.find((o) => o.role === 'ngo')!;
  const ngoOrgs = organizations.filter((o) => o.role === 'ngo');
  const modelMeta = getSpoilageModelMetadata();
  const visionMeta = getFoodVisionMetadata();

  const openDonations = donations.filter((d) =>
    ['available', 'matched', 'allocated'].includes(d.status),
  );
  const riskCounts = openDonations.reduce(
    (acc, don) => {
      const donor = organizations.find((o) => o.id === don.donorId);
      const pred = predictDonationExpiryRisk(don, donor, ngoOrgs);
      acc[pred.tier] += 1;
      return acc;
    },
    { low: 0, elevated: 0, critical: 0 },
  );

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
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Panel surface="paper" padding="md" className="space-y-2">
            <Badge tone="oxblood">1. Multimodal AI Intake</Badge>
            <h2 className="text-[17px] font-semibold text-[var(--zw-ink)]">
              Vision &amp; NLP extraction
            </h2>
            <p className="text-[13.5px] leading-[1.6] text-[var(--zw-ink-muted)]">
              Gemini 2.5 Flash (+ offline kitchen NLP fallback) pre-fills dish weights, storage mode, and Indian-cuisine allergens from notes or tray photos for donor confirmation.
            </p>
          </Panel>

          <Panel surface="paper" padding="md" className="space-y-2">
            <Badge tone="review">2. Deterministic rules</Badge>
            <h2 className="text-[17px] font-semibold text-[var(--zw-ink)]">
              Preliminary screening
            </h2>
            <p className="text-[13.5px] leading-[1.6] text-[var(--zw-ink-muted)]">
              Auditable threshold checks over storage mode, preparation age, and collection lead time. Never probabilistic and never claims to guarantee physical food safety.
            </p>
          </Panel>

          <Panel surface="paper" padding="md" className="space-y-2">
            <Badge tone="info">3. Trained Neural Net</Badge>
            <h2 className="text-[17px] font-semibold text-[var(--zw-ink)]">
              Spoilage-risk forecasting
            </h2>
            <p className="text-[13.5px] leading-[1.6] text-[var(--zw-ink-muted)]">
              In-browser MLP ({modelMeta.architecture.join('→')}) predicts uncollected-expiry probability across {modelMeta.dataset.totalSamples.toLocaleString()} simulated Bengaluru dispatches with feature attributions.
            </p>
          </Panel>

          <Panel surface="paper" padding="md" className="space-y-2">
            <Badge tone="success">4. Constrained solver</Badge>
            <h2 className="text-[17px] font-semibold text-[var(--zw-ink)]">
              Matching &amp; allocation
            </h2>
            <p className="text-[13.5px] leading-[1.6] text-[var(--zw-ink-muted)]">
              7-factor explainable compatibility scoring plus k-NN, Gale-Shapley, and Min-Cost Max-Flow splitting across NGOs subject to capacity and cold-chain constraints.
            </p>
          </Panel>
        </div>

        {/* Trained Expiry-Risk Model Metrics */}
        <Panel surface="paper" padding="lg" className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--zw-border)] pb-3">
            <div>
              <h2 className="font-serif text-[22px] font-semibold text-[var(--zw-ink)]">
                Trained Expiry-Risk MLP ({modelMeta.version})
              </h2>
              <p className="text-[13px] text-[var(--zw-ink-muted)]">
                {modelMeta.dataset.region} · {modelMeta.dataset.testSamples.toLocaleString()} held-out test dispatches · GPU reproduction via{' '}
                <code className="font-mono text-[12px]">ml/train_spoilage_risk_colab.ipynb</code>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[12px]">
              <Badge tone="error">Critical: {riskCounts.critical}</Badge>
              <Badge tone="review">Elevated: {riskCounts.elevated}</Badge>
              <Badge tone="success">Low: {riskCounts.low}</Badge>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'ROC-AUC', value: modelMeta.metrics.rocAuc.toFixed(4) },
              { label: 'PR-AUC', value: modelMeta.metrics.prAuc.toFixed(4) },
              { label: 'Accuracy', value: `${(modelMeta.metrics.accuracy * 100).toFixed(1)}%` },
              { label: 'Precision / Recall', value: `${(modelMeta.metrics.precision * 100).toFixed(0)}% / ${(modelMeta.metrics.recall * 100).toFixed(0)}%` },
              { label: 'F1 Score', value: modelMeta.metrics.f1.toFixed(4) },
              { label: 'Brier Calibration', value: modelMeta.metrics.brierScore.toFixed(4) },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-canvas)]/70 p-3"
              >
                <div className="text-[11.5px] text-[var(--zw-ink-muted)]">{stat.label}</div>
                <div className="mt-1 font-serif text-[20px] font-semibold tabular-nums text-[var(--zw-ink)]">
                  {stat.value}
                </div>
              </div>
            ))}
          </div>
        </Panel>

        {/* Trained Food Vision CNN (MobileNetV3-Large Triple-Head, ONNX) */}
        <Panel surface="paper" padding="lg" className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--zw-border)] pb-3">
            <div>
              <h2 className="font-serif text-[22px] font-semibold text-[var(--zw-ink)]">
                On-Device 20-Dish Food Vision CNN ({visionMeta.backbone})
              </h2>
              <p className="text-[13px] text-[var(--zw-ink-muted)]">
                Trained on {visionMeta.gpuName} across {visionMeta.datasets.totalTrainSamples.toLocaleString()} real photos ({visionMeta.datasets.indianFoodDataset}, {visionMeta.datasets.categoryDataset}, {visionMeta.datasets.freshnessDataset}) · Exported {visionMeta.modelSizeMb} MB self-contained ONNX via{' '}
                <code className="font-mono text-[12px]">ml/train_food_vision_a100.py</code>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[12px]">
              <Badge tone="oxblood">20 Dishes + Freshness</Badge>
              <Badge tone="success">Zero API Key Required</Badge>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: '20-Dish Top-1 Acc', value: `${(visionMeta.metrics.dishTop1Accuracy * 100).toFixed(1)}%` },
              { label: '20-Dish Top-3 Acc', value: `${(visionMeta.metrics.dishTop3Accuracy * 100).toFixed(1)}%` },
              { label: '4-Category Acc', value: `${(visionMeta.metrics.categoryAccuracy * 100).toFixed(1)}%` },
              { label: 'Freshness ROC-AUC', value: visionMeta.metrics.freshnessRocAuc.toFixed(4) },
              { label: 'Freshness P / R', value: `${(visionMeta.metrics.freshnessPrecision * 100).toFixed(0)}% / ${(visionMeta.metrics.freshnessRecall * 100).toFixed(0)}%` },
              { label: 'ONNX Size', value: `${visionMeta.modelSizeMb} MB` },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-canvas)]/70 p-3"
              >
                <div className="text-[11.5px] text-[var(--zw-ink-muted)]">{stat.label}</div>
                <div className="mt-1 font-serif text-[20px] font-semibold tabular-nums text-[var(--zw-ink)]">
                  {stat.value}
                </div>
              </div>
            ))}
          </div>
        </Panel>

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
