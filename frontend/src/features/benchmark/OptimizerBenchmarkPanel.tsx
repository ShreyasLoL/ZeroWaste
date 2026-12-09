import { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Square, Cpu } from 'lucide-react';
import { generateSyntheticBangaloreScenario } from '@/data/bangaloreNetwork';
import { runAllStrategies, type OptimizerStrategy } from '@/lib/optimizer';
import { playSoundCue } from '@/lib/soundEngine';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Panel';
import type {
  BenchmarkPoint,
  BenchmarkRequest,
  BenchmarkWorkerResponse,
} from '@/workers/optimizerBenchmark.worker';

const DEFAULT_SCALES = [100, 1000, 5000, 25000, 100000];
const QUICK_SCALES = [100, 1000];

const STRATEGIES: Array<{
  key: OptimizerStrategy;
  shortLabel: string;
  label: string;
  color: string;
}> = [
  {
    key: 'greedy',
    shortLabel: 'Greedy',
    label: 'Greedy (First-Come)',
    color: 'var(--zw-review-fg)',
  },
  {
    key: 'gale_shapley',
    shortLabel: 'Gale-Shapley',
    label: 'Gale-Shapley Stable',
    color: 'var(--zw-info-fg)',
  },
  {
    key: 'min_cost_max_flow',
    shortLabel: 'MCMF',
    label: 'Min-Cost Max-Flow',
    color: 'var(--zw-oxblood)',
  },
];

function formatScaleLabel(n: number): string {
  return n >= 1000 ? `${n / 1000}k` : String(n);
}

interface LineSeriesChartProps {
  title: string;
  subtitle: string;
  points: BenchmarkPoint[];
  getValue: (pt: BenchmarkPoint, strategy: OptimizerStrategy) => number;
  formatTick: (val: number) => string;
  yDomain?: [number, number];
  logY?: boolean;
}

function LineSeriesChart({
  title,
  subtitle,
  points,
  getValue,
  formatTick,
  yDomain,
  logY = false,
}: LineSeriesChartProps) {
  const W = 420;
  const H = 190;
  const padL = 48;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  let minV = yDomain ? yDomain[0] : Infinity;
  let maxV = yDomain ? yDomain[1] : -Infinity;

  if (!yDomain) {
    for (const pt of points) {
      for (const st of STRATEGIES) {
        const val = getValue(pt, st.key);
        const mapped = logY ? Math.log10(Math.max(0.1, val)) : val;
        if (mapped < minV) minV = mapped;
        if (mapped > maxV) maxV = mapped;
      }
    }
    if (!Number.isFinite(minV)) {
      minV = 0;
      maxV = 1;
    }
    const pad = Math.max(0.15, (maxV - minV) * 0.14);
    minV = logY ? Math.floor((minV - pad * 0.5) * 2) / 2 : Math.max(0, minV - pad * 0.3);
    maxV = logY ? Math.ceil((maxV + pad * 0.5) * 2) / 2 : maxV + pad;
  } else if (logY) {
    minV = Math.log10(Math.max(0.1, yDomain[0]));
    maxV = Math.log10(Math.max(1, yDomain[1]));
  }

  const spanY = Math.max(0.001, maxV - minV);
  const projectX = (idx: number) =>
    points.length <= 1 ? padL + innerW / 2 : padL + (idx / (points.length - 1)) * innerW;
  const projectY = (rawVal: number) => {
    const val = logY ? Math.log10(Math.max(0.1, rawVal)) : rawVal;
    const norm = Math.max(0, Math.min(1, (val - minV) / spanY));
    return padT + (1 - norm) * innerH;
  };

  const yTicks = [0, 0.5, 1].map((frac) => {
    const valInSpace = minV + frac * spanY;
    const raw = logY ? Math.pow(10, valInSpace) : valInSpace;
    return { y: padT + (1 - frac) * innerH, label: formatTick(raw) };
  });

  return (
    <div className="rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-canvas)]/55 p-3.5 space-y-2">
      <div>
        <div className="text-[13.5px] font-semibold text-[var(--zw-ink)]">{title}</div>
        <div className="text-[11.5px] text-[var(--zw-ink-muted)]">{subtitle}</div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-[180px]"
        role="img"
        aria-label={title}
      >
        {yTicks.map((tick, idx) => (
          <g key={idx}>
            <line
              x1={padL}
              y1={tick.y}
              x2={W - padR}
              y2={tick.y}
              stroke="var(--zw-border)"
              strokeDasharray="3 3"
              strokeWidth={1}
            />
            <text
              x={padL - 6}
              y={tick.y + 3.5}
              textAnchor="end"
              fill="var(--zw-ink-muted)"
              fontSize="10"
              fontFamily="var(--zw-font-mono)"
            >
              {tick.label}
            </text>
          </g>
        ))}

        {points.map((pt, idx) => (
          <text
            key={pt.scale}
            x={projectX(idx)}
            y={H - 8}
            textAnchor="middle"
            fill="var(--zw-ink-muted)"
            fontSize="10.5"
            fontFamily="var(--zw-font-mono)"
          >
            {formatScaleLabel(pt.scale)}
          </text>
        ))}

        {STRATEGIES.map((st) => {
          const coords = points.map((pt, idx) => ({
            x: projectX(idx),
            y: projectY(getValue(pt, st.key)),
          }));
          const pathD = coords
            .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
            .join(' ');

          return (
            <g key={st.key}>
              {coords.length > 1 && (
                <path
                  d={pathD}
                  fill="none"
                  stroke={st.color}
                  strokeWidth={2.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {coords.map((c, idx) => (
                <circle
                  key={idx}
                  cx={c.x}
                  cy={c.y}
                  r={3.5}
                  fill="var(--zw-surface)"
                  stroke={st.color}
                  strokeWidth={2}
                />
              ))}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function RescuedVsExpiredChart({ point }: { point: BenchmarkPoint }) {
  const maxServings = Math.max(
    1,
    ...STRATEGIES.map((s) => point.metrics[s.key].servingsOffered),
  );

  return (
    <div className="rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-canvas)]/55 p-3.5 space-y-3">
      <div>
        <div className="text-[13.5px] font-semibold text-[var(--zw-ink)]">
          Servings Rescued vs Expired ({point.scale.toLocaleString()} donations)
        </div>
        <div className="text-[11.5px] text-[var(--zw-ink-muted)]">
          Comparing allocation yield across all 3 solvers on identical inputs
        </div>
      </div>

      <div className="space-y-3 pt-1">
        {STRATEGIES.map((st) => {
          const m = point.metrics[st.key];
          const rescuedPct = (m.servingsRescued / maxServings) * 100;
          const expiredPct = (m.servingsExpired / maxServings) * 100;
          return (
            <div key={st.key} className="space-y-1">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-medium text-[var(--zw-ink)]">{st.label}</span>
                <span className="font-mono tabular-nums text-[var(--zw-ink-muted)]">
                  {m.servingsRescued.toLocaleString()} rescued ({m.rescueRatePct}%) ·{' '}
                  {m.servingsExpired.toLocaleString()} expired
                </span>
              </div>
              <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-[var(--zw-surface-muted)]">
                <div
                  className="h-full transition-[width] duration-300"
                  style={{ width: `${rescuedPct}%`, backgroundColor: 'var(--zw-success-fg)' }}
                />
                <div
                  className="h-full transition-[width] duration-300 opacity-70"
                  style={{ width: `${expiredPct}%`, backgroundColor: 'var(--zw-error-fg)' }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-center gap-4 pt-1 text-[11px] text-[var(--zw-ink-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[var(--zw-success-fg)]" aria-hidden="true" />
          Rescued
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[var(--zw-error-fg)] opacity-75" aria-hidden="true" />
          Expired / Unmatched
        </span>
      </div>
    </div>
  );
}

export function OptimizerBenchmarkPanel({ seed = 4209 }: { seed?: number }) {
  const [kNearest, setKNearest] = useState(6);
  const [running, setRunning] = useState(false);
  const [progressText, setProgressText] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const workerRef = useRef<Worker | null>(null);

  // Instant baseline points (100 donations) computed synchronously in ~2ms so UI is populated immediately
  const initialPoint = useMemo<BenchmarkPoint>(() => {
    const { ngos, donations } = generateSyntheticBangaloreScenario(100, seed);
    const solved = runAllStrategies(donations, ngos, {
      kNearest,
      includeAllocations: false,
      includePrunedPreview: false,
    });
    return {
      scale: 100,
      ngosCount: ngos.length,
      metrics: {
        greedy: solved.greedy.metrics,
        gale_shapley: solved.gale_shapley.metrics,
        min_cost_max_flow: solved.min_cost_max_flow.metrics,
      },
    };
  }, [kNearest, seed]);

  const [points, setPoints] = useState<BenchmarkPoint[]>([initialPoint]);

  useEffect(() => {
    if (!running) {
      setPoints([initialPoint]);
    }
  }, [initialPoint, running]);

  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  const stopSweep = () => {
    workerRef.current?.terminate();
    workerRef.current = null;
    setRunning(false);
    setProgressText('');
  };

  const runSweep = (scales: number[]) => {
    stopSweep();
    setErrorMsg(null);
    setPoints([]);
    setRunning(true);
    playSoundCue('step');

    if (typeof Worker === 'undefined') {
      // Fallback for test environments without Web Workers
      const collected: BenchmarkPoint[] = [];
      for (const scale of scales) {
        const { ngos, donations } = generateSyntheticBangaloreScenario(scale, seed);
        const solved = runAllStrategies(donations, ngos, {
          kNearest,
          includeAllocations: false,
        });
        collected.push({
          scale,
          ngosCount: ngos.length,
          metrics: {
            greedy: solved.greedy.metrics,
            gale_shapley: solved.gale_shapley.metrics,
            min_cost_max_flow: solved.min_cost_max_flow.metrics,
          },
        });
      }
      setPoints(collected);
      setRunning(false);
      return;
    }

    try {
      const worker = new Worker(
        new URL('../../workers/optimizerBenchmark.worker.ts', import.meta.url),
        { type: 'module' },
      );
      workerRef.current = worker;

      worker.onmessage = (e: MessageEvent<BenchmarkWorkerResponse>) => {
        const msg = e.data;
        if (msg.type === 'progress') {
          setPoints((prev) => [...prev, msg.point]);
          setProgressText(
            `Solved ${msg.point.scale.toLocaleString()} donations (${msg.index + 1}/${msg.total})`,
          );
        } else if (msg.type === 'done') {
          setRunning(false);
          setProgressText('Sweep complete across Bengaluru clusters.');
          playSoundCue('success');
          worker.terminate();
          workerRef.current = null;
        } else if (msg.type === 'error') {
          setErrorMsg(msg.message);
          setRunning(false);
          playSoundCue('alert');
          worker.terminate();
          workerRef.current = null;
        }
      };

      worker.onerror = (err) => {
        setErrorMsg(err.message || 'Benchmark Web Worker encountered an error.');
        setRunning(false);
        playSoundCue('alert');
        worker.terminate();
        workerRef.current = null;
      };

      const req: BenchmarkRequest = { scales, kNearest, seed };
      worker.postMessage(req);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start Web Worker.');
      setRunning(false);
    }
  };

  const activePoints = points.length > 0 ? points : [initialPoint];
  const latestPoint = activePoints[activePoints.length - 1]!;

  return (
    <section className="space-y-5 pt-4 border-t border-[var(--zw-border)]" aria-labelledby="benchmark-heading">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-[var(--zw-oxblood)]" aria-hidden="true" />
            <span className="font-mono text-[12px] uppercase tracking-[0.04em] text-[var(--zw-oxblood)] font-semibold">
              Web Worker Scale Lab
            </span>
          </div>
          <h2
            id="benchmark-heading"
            className="font-serif text-[26px] font-semibold leading-tight text-[var(--zw-ink)]"
          >
            Scale Benchmark: 100 to 100k Donations
          </h2>
          <p className="max-w-2xl text-[14.5px] text-[var(--zw-ink-muted)]">
            Sweeps synthetic Bengaluru supply clusters in a background Web Worker, comparing k-NN pruned Greedy, capacity-aware Gale-Shapley stable matching, and piecewise Min-Cost Max-Flow.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex items-center gap-2 rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-surface)] px-3 py-1.5 text-[12.5px]">
            <span className="font-medium text-[var(--zw-ink)]">k-NN fanout</span>
            <select
              aria-label="k-NN candidate fanout per donation"
              value={kNearest}
              disabled={running}
              onChange={(e) => setKNearest(Number(e.target.value))}
              className="bg-transparent font-mono font-semibold text-[var(--zw-oxblood)] focus-visible:outline-none cursor-pointer"
            >
              {[3, 4, 6, 8, 10].map((k) => (
                <option key={k} value={k}>
                  k = {k}
                </option>
              ))}
            </select>
          </label>

          {running ? (
            <Button variant="danger" size="sm" onClick={stopSweep}>
              <Square className="h-3.5 w-3.5" aria-hidden="true" />
              Stop sweep
            </Button>
          ) : (
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => runSweep(QUICK_SCALES)}
              >
                Quick check (100 → 1k)
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => runSweep(DEFAULT_SCALES)}
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Run 100 → 100k sweep
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Legend & live worker status */}
      <Panel surface="paper" padding="sm" className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-[12.5px]">
          {STRATEGIES.map((st) => (
            <span key={st.key} className="inline-flex items-center gap-1.5 font-medium text-[var(--zw-ink)]">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: st.color }}
                aria-hidden="true"
              />
              {st.label}
            </span>
          ))}
        </div>

        <div className="flex items-center gap-2 text-[12px]">
          {running ? (
            <Badge tone="info">{progressText || 'Running Web Worker…'}</Badge>
          ) : progressText ? (
            <Badge tone="success">{progressText}</Badge>
          ) : (
            <Badge tone="neutral">
              Showing {latestPoint.scale.toLocaleString()} donations · {latestPoint.metrics.greedy.pruningRatioPct}% edges pruned
            </Badge>
          )}
        </div>
      </Panel>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-[var(--zw-radius-control)] border border-[var(--zw-error-border)] bg-[var(--zw-error-bg)] px-4 py-2.5 text-[13px] text-[var(--zw-error-fg)]"
        >
          {errorMsg}
        </div>
      )}

      {/* 4 Benchmark Charts */}
      <div className="grid gap-4 md:grid-cols-2">
        <LineSeriesChart
          title="Solve Runtime (ms, log scale)"
          subtitle="Spatial hash k-NN keeps graph construction O(D · k) even at 100k"
          points={activePoints}
          getValue={(pt, s) => pt.metrics[s].runtimeMs}
          formatTick={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}s` : `${Math.round(v)}ms`)}
          logY
        />

        <RescuedVsExpiredChart point={latestPoint} />

        <LineSeriesChart
          title="Average Transit Distance (km)"
          subtitle="Serving-weighted distance across matched Bangalore routes"
          points={activePoints}
          getValue={(pt, s) => pt.metrics[s].avgDistanceKm}
          formatTick={(v) => `${v.toFixed(1)}km`}
        />

        <LineSeriesChart
          title="Gini Fairness Coefficient"
          subtitle="0.00 = equal utilization across NGOs · lower is fairer"
          points={activePoints}
          getValue={(pt, s) => pt.metrics[s].giniFairness}
          formatTick={(v) => v.toFixed(2)}
          yDomain={[0, 1]}
        />
      </div>

      {/* Latest Scale Comparison Table */}
      <Panel surface="paper" padding="md" className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-[13px]">
          <thead>
            <tr className="border-b border-[var(--zw-border)] text-[12px] text-[var(--zw-ink-muted)]">
              <th className="py-2 pr-3 font-medium">Strategy</th>
              <th className="py-2 px-3 font-medium">Donations / NGOs</th>
              <th className="py-2 px-3 font-medium">Rescued (%)</th>
              <th className="py-2 px-3 font-medium">Avg distance</th>
              <th className="py-2 px-3 font-medium">Gini fairness</th>
              <th className="py-2 px-3 font-medium">Edges evaluated</th>
              <th className="py-2 pl-3 text-right font-medium">Runtime</th>
            </tr>
          </thead>
          <tbody>
            {STRATEGIES.map((st) => {
              const m = latestPoint.metrics[st.key];
              return (
                <tr key={st.key} className="border-b border-[var(--zw-border)]/60 last:border-b-0">
                  <td className="py-2.5 pr-3 font-semibold text-[var(--zw-ink)]">{m.strategyLabel}</td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-[var(--zw-ink-muted)]">
                    {latestPoint.scale.toLocaleString()} / {latestPoint.ngosCount}
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-[var(--zw-success-fg)] font-medium">
                    {m.servingsRescued.toLocaleString()} ({m.rescueRatePct}%)
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-[var(--zw-ink)]">
                    {m.avgDistanceKm.toFixed(2)} km
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-[var(--zw-ink)]">
                    {m.giniFairness.toFixed(3)}
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-[var(--zw-ink-muted)]">
                    {m.candidateEdgesEvaluated.toLocaleString()} ({m.pruningRatioPct}% pruned)
                  </td>
                  <td className="py-2.5 pl-3 text-right font-mono tabular-nums font-semibold text-[var(--zw-oxblood)]">
                    {m.runtimeMs.toFixed(2)} ms
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Panel>
    </section>
  );
}
