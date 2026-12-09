import { useState } from 'react';
import { MapPin, Pause, Play, RefreshCw, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { LivingRedistributionNetwork } from '@/components/graphics/LivingRedistributionNetwork';
import type { NetworkLayoutVariant, NetworkTelemetry } from '@/components/graphics/networkEngine';
import { BangaloreHeroMap } from '@/components/map/BangaloreHeroMap';
import { OptimizerBenchmarkPanel } from '@/features/benchmark/OptimizerBenchmarkPanel';
import { playSoundCue } from '@/lib/soundEngine';
import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Panel';
import { Badge } from '@/components/ui/Badge';

const PRESET_SEEDS = [4209, 1847, 7312, 9051];

export function NetworkLabPage() {
  const [seed, setSeed] = useState(4209);
  const [density, setDensity] = useState(1.0);
  const [paused, setPaused] = useState(false);
  const [forceStatic, setForceStatic] = useState(false);
  const [interactive, setInteractive] = useState(true);
  const [layoutVariant, setLayoutVariant] = useState<NetworkLayoutVariant>('sandbox');
  const [mapReplayNonce, setMapReplayNonce] = useState(0);
  const [telemetry, setTelemetry] = useState<NetworkTelemetry>({
    fps: 60,
    frameTimeMs: 16.6,
    activeParticles: 74,
    dpr: 1,
    qualityTier: 'high',
  });

  return (
    <AppShell workspaceRole="network">
      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-serif text-[32px] font-semibold leading-tight text-[var(--zw-ink)]">
              Living Redistribution Network Lab
            </h1>
            <p className="mt-1 max-w-2xl text-[15px] text-[var(--zw-ink-muted)]">
              Isolated procedural Canvas 2D exploration surface with seeded topology, adaptive quality scaling, tab/offscreen suspension, and static reduced-motion fallback.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge tone="oxblood">Canvas 2D + SVG Fallback</Badge>
            <Badge tone={telemetry.qualityTier === 'high' ? 'success' : 'review'}>
              Quality: {telemetry.qualityTier}
            </Badge>
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
          <Panel padding="none" className="relative h-[460px] sm:h-[560px] overflow-hidden bg-[var(--zw-canvas)]">
            <LivingRedistributionNetwork
              seed={seed}
              density={density}
              paused={paused}
              forceStatic={forceStatic}
              interactive={interactive}
              layoutVariant={layoutVariant}
              onTelemetry={setTelemetry}
              className="h-full w-full"
            />

            {/* Measured telemetry strip */}
            <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
              <div className="rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-surface)]/92 px-3 py-1.5 font-mono text-[12px] tabular-nums text-[var(--zw-ink)]">
                {forceStatic
                  ? 'Static SVG fallback active'
                  : paused
                    ? 'Paused'
                    : `${telemetry.fps} FPS · ${telemetry.frameTimeMs} ms/frame · ${telemetry.activeParticles} particles · DPR ${telemetry.dpr}`}
              </div>
              <div className="rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-surface)]/92 px-2.5 py-1 text-[11px] text-[var(--zw-ink-muted)]">
                Seed #{seed}
              </div>
            </div>
          </Panel>

          <Panel surface="paper" padding="md" className="space-y-5">
            <div className="flex items-center gap-2 border-b border-[var(--zw-border)] pb-3">
              <SlidersHorizontal className="h-4 w-4 text-[var(--zw-oxblood)]" aria-hidden="true" />
              <h2 className="text-[16px] font-semibold text-[var(--zw-ink)]">Renderer controls</h2>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="primary"
                size="sm"
                onClick={() => setPaused((p) => !p)}
                disabled={forceStatic}
              >
                {paused ? <Play className="h-3.5 w-3.5" aria-hidden="true" /> : <Pause className="h-3.5 w-3.5" aria-hidden="true" />}
                {paused ? 'Resume' : 'Pause'}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setSeed((s) => PRESET_SEEDS[(PRESET_SEEDS.indexOf(s) + 1) % PRESET_SEEDS.length] ?? 4209)}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Cycle seed
              </Button>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-[13px]">
                <label htmlFor="density-range" className="font-medium text-[var(--zw-ink)]">
                  Particle density
                </label>
                <span className="font-mono tabular-nums text-[var(--zw-ink-muted)]">
                  {Math.round(density * 100)}%
                </span>
              </div>
              <input
                id="density-range"
                type="range"
                min={0.4}
                max={1.4}
                step={0.1}
                value={density}
                onChange={(e) => setDensity(Number(e.target.value))}
                className="w-full accent-[var(--zw-oxblood)]"
              />
            </div>

            <div className="space-y-2">
              <span className="block text-[13px] font-medium text-[var(--zw-ink)]">Composition layout</span>
              <div className="grid grid-cols-2 gap-2">
                {(['sandbox', 'hero'] as const).map((variant) => (
                  <button
                    key={variant}
                    type="button"
                    onClick={() => setLayoutVariant(variant)}
                    className={`rounded-[var(--zw-radius-control)] border px-3 py-2 text-[13px] font-medium cursor-pointer ${
                      layoutVariant === variant
                        ? 'border-[var(--zw-oxblood)] bg-[var(--zw-rose-wash)]/70 text-[var(--zw-oxblood)]'
                        : 'border-[var(--zw-border)] bg-[var(--zw-canvas)] text-[var(--zw-ink)]'
                    }`}
                  >
                    {variant === 'sandbox' ? 'Balanced' : 'Hero asymmetric'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 border-t border-[var(--zw-border)] pt-3 text-[13px]">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span>Cursor field deflection</span>
                <input
                  type="checkbox"
                  checked={interactive}
                  onChange={(e) => setInteractive(e.target.checked)}
                  className="h-4 w-4 accent-[var(--zw-oxblood)]"
                />
              </label>
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span>Preview reduced-motion SVG</span>
                <input
                  type="checkbox"
                  checked={forceStatic}
                  onChange={(e) => setForceStatic(e.target.checked)}
                  className="h-4 w-4 accent-[var(--zw-oxblood)]"
                />
              </label>
            </div>

            <div className="rounded-[var(--zw-radius-control)] bg-[var(--zw-canvas)] p-3 text-[12px] text-[var(--zw-ink-muted)] space-y-1">
              <div className="font-semibold text-[var(--zw-ink)]">Engineering guarantees</div>
              <p>Frame-rate independent dt, bounded particle pool (max 110), DPR capped at 2.0, off-screen IntersectionObserver &amp; visibilitychange suspension.</p>
            </div>
          </Panel>
        </div>

        <section id="bangalore-map" className="space-y-4 pt-4 border-t border-[var(--zw-border)]" aria-labelledby="bangalore-map-heading">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[var(--zw-oxblood)]" aria-hidden="true" />
                <span className="font-mono text-[12px] uppercase tracking-[0.04em] text-[var(--zw-oxblood)] font-semibold">
                  Bengaluru Spatial Dispatch
                </span>
              </div>
              <h2
                id="bangalore-map-heading"
                className="font-serif text-[26px] font-semibold leading-tight text-[var(--zw-ink)]"
              >
                Bengaluru Geospatial Network Map
              </h2>
              <p className="max-w-2xl text-[14.5px] text-[var(--zw-ink-muted)]">
                Interactive MapLibre GL + OpenStreetMap simulation across 60 Bengaluru donors and 40 partner NGOs showing spatial k-NN pruning (k = 6) and live Greedy, Gale-Shapley, and Min-Cost Max-Flow route dispatch.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge tone="oxblood">60 Donors · 40 NGOs · OSM</Badge>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  playSoundCue('step');
                  setMapReplayNonce((n) => n + 1);
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Replay animation
              </Button>
            </div>
          </div>

          <Panel padding="none" className="relative h-[440px] sm:h-[540px] overflow-hidden bg-[var(--zw-canvas)]">
            <BangaloreHeroMap
              anchorMode="center"
              replayNonce={mapReplayNonce}
              className="h-full w-full"
            />
          </Panel>
        </section>

        <OptimizerBenchmarkPanel seed={seed} />
      </div>
    </AppShell>
  );
}
