import { generateSyntheticBangaloreScenario } from '@/data/bangaloreNetwork';
import {
  runAllStrategies,
  type OptimizerMetrics,
  type OptimizerStrategy,
} from '@/lib/optimizer';

export interface BenchmarkRequest {
  scales: number[];
  kNearest: number;
  seed: number;
}

export interface BenchmarkPoint {
  scale: number;
  ngosCount: number;
  metrics: Record<OptimizerStrategy, OptimizerMetrics>;
}

export type BenchmarkWorkerResponse =
  | {
      type: 'progress';
      index: number;
      total: number;
      point: BenchmarkPoint;
    }
  | { type: 'done' }
  | { type: 'error'; message: string };

self.addEventListener('message', (event: MessageEvent<BenchmarkRequest>) => {
  const { scales, kNearest, seed } = event.data;

  try {
    for (let i = 0; i < scales.length; i++) {
      const scale = scales[i]!;
      const { ngos, donations } = generateSyntheticBangaloreScenario(scale, seed);
      const solved = runAllStrategies(donations, ngos, {
        kNearest,
        includeAllocations: false,
        includePrunedPreview: false,
      });

      const msg: BenchmarkWorkerResponse = {
        type: 'progress',
        index: i,
        total: scales.length,
        point: {
          scale,
          ngosCount: ngos.length,
          metrics: {
            greedy: solved.greedy.metrics,
            gale_shapley: solved.gale_shapley.metrics,
            min_cost_max_flow: solved.min_cost_max_flow.metrics,
          },
        },
      };
      self.postMessage(msg);
    }

    const doneMsg: BenchmarkWorkerResponse = { type: 'done' };
    self.postMessage(doneMsg);
  } catch (err) {
    const errMsg: BenchmarkWorkerResponse = {
      type: 'error',
      message: err instanceof Error ? err.message : 'Worker benchmark failed.',
    };
    self.postMessage(errMsg);
  }
});
