import visionMeta from '@/lib/models/foodVisionMeta.json';
import { CATEGORY_LABELS } from '@/lib/format';
import type { Allergen, DonationCategory, StorageCondition } from '@/types/domain';

export type VisionFreshnessStatus = 'visually_fresh' | 'inspect_closely' | 'spoilage_concern';

export interface VisionCategoryScore {
  category: DonationCategory;
  label: string;
  confidencePct: number;
}

export interface InterpretedVisionResult {
  predictedCategory: DonationCategory;
  categoryLabel: string;
  confidencePct: number;
  topCategories: VisionCategoryScore[];
  freshnessProbability: number;
  freshnessScorePct: number;
  freshnessStatus: VisionFreshnessStatus;
  suggestedStorage: StorageCondition;
  suggestedAllergens: Allergen[];
  visualFreshnessNote: string;
}

export interface FoodVisionPrediction extends InterpretedVisionResult {
  inferenceMs: number;
  modelVersion: string;
  gpuTrainedOn: string;
}

export interface FoodVisionMetadata {
  version: string;
  modelType: string;
  backbone: string;
  trainedWith: string;
  gpuName: string;
  trainedAt: string;
  trainingDurationSec: number;
  inputSize: number[];
  onnxPath: string;
  modelSizeMb: number;
  categories: string[];
  datasets: {
    categoryDataset: string;
    categoryTrainSamples: number;
    categoryTestSamples: number;
    freshnessDataset: string;
    freshnessTrainSamples: number;
    freshnessTestSamples: number;
  };
  metrics: {
    categoryAccuracy: number;
    categoryMacroF1: number;
    categoryConfusionMatrix: number[][];
    freshnessAccuracy: number;
    freshnessRocAuc: number;
    freshnessPrecision: number;
    freshnessRecall: number;
    freshnessF1: number;
    freshnessConfusionMatrix: number[][];
    onnxParityMaxDiff: number;
  };
}

const VISION_CATEGORIES: DonationCategory[] = [
  'cooked_meals',
  'bakery_pastry',
  'fresh_produce',
  'dairy_chilled',
];

const DEFAULT_STORAGE_BY_CAT: Record<DonationCategory, StorageCondition> = {
  cooked_meals: 'hot_held_above_60c',
  bakery_pastry: 'ambient_dry',
  fresh_produce: 'refrigerated_below_5c',
  dairy_chilled: 'refrigerated_below_5c',
  packaged_dry: 'ambient_dry',
};

const DEFAULT_ALLERGENS_BY_CAT: Record<DonationCategory, Allergen[]> = {
  cooked_meals: [],
  bakery_pastry: ['gluten'],
  fresh_produce: [],
  dairy_chilled: ['dairy'],
  packaged_dry: [],
};

const IMAGENET_MEAN = [0.485, 0.456, 0.406] as const;
const IMAGENET_STD = [0.229, 0.224, 0.225] as const;

let cachedSessionPromise: Promise<import('onnxruntime-web').InferenceSession> | null = null;

function sigmoid(z: number): number {
  if (z >= 0) {
    const ez = Math.exp(-z);
    return 1 / (1 + ez);
  }
  const ez = Math.exp(z);
  return ez / (1 + ez);
}

function softmax(logits: number[]): number[] {
  const maxLogit = Math.max(...logits);
  const exps = logits.map((v) => Math.exp(v - maxLogit));
  const sum = exps.reduce((a, b) => a + b, 0) || 1;
  return exps.map((e) => e / sum);
}

/**
 * Pure post-processing over raw MobileNetV3 ONNX logits so probability calibration,
 * category ranking, and freshness triage thresholds can be unit-tested cleanly without WASM.
 */
export function interpretVisionLogits(
  categoryLogits: number[],
  freshnessLogit: number,
): InterpretedVisionResult {
  const safeLogits = VISION_CATEGORIES.map((_, idx) => categoryLogits[idx] ?? 0);
  const probs = softmax(safeLogits);

  const ranked: VisionCategoryScore[] = VISION_CATEGORIES.map((category, idx) => ({
    category,
    label: CATEGORY_LABELS[category],
    confidencePct: Math.round((probs[idx] ?? 0) * 100),
  })).sort((a, b) => b.confidencePct - a.confidencePct);

  const best = ranked[0] ?? {
    category: 'cooked_meals' as DonationCategory,
    label: CATEGORY_LABELS.cooked_meals,
    confidencePct: 0,
  };

  const freshnessProbability = sigmoid(freshnessLogit);
  const freshnessScorePct = Math.round(freshnessProbability * 100);
  const freshnessStatus: VisionFreshnessStatus =
    freshnessScorePct >= 75
      ? 'visually_fresh'
      : freshnessScorePct >= 45
        ? 'inspect_closely'
        : 'spoilage_concern';

  const visualFreshnessNote =
    freshnessStatus === 'spoilage_concern'
      ? `Visual spoilage warning (${freshnessScorePct}% freshness score): inspect carefully for bruising, discoloration, or mold and discard compromised trays before posting.`
      : freshnessStatus === 'inspect_closely'
        ? `Borderline visual cues (${freshnessScorePct}% freshness score): physically verify surface moisture, aroma, and seal integrity before publishing.`
        : `Visually clean appearance (${freshnessScorePct}% freshness score, detected as ${best.label}). Physical aroma and holding-temperature verification still required.`;

  return {
    predictedCategory: best.category,
    categoryLabel: best.label,
    confidencePct: best.confidencePct,
    topCategories: ranked.slice(0, 3),
    freshnessProbability,
    freshnessScorePct,
    freshnessStatus,
    suggestedStorage: DEFAULT_STORAGE_BY_CAT[best.category],
    suggestedAllergens: DEFAULT_ALLERGENS_BY_CAT[best.category].slice(),
    visualFreshnessNote,
  };
}

async function getVisionSession(): Promise<import('onnxruntime-web').InferenceSession> {
  if (!cachedSessionPromise) {
    cachedSessionPromise = (async () => {
      const [ort, wasmRes, modelRes] = await Promise.all([
        import('onnxruntime-web/wasm'),
        fetch('/ort/ort-wasm-simd-threaded.wasm'),
        fetch(visionMeta.onnxPath || '/models/food_vision_v1.onnx'),
      ]);
      if (!wasmRes.ok) {
        throw new Error(`Failed to fetch ONNX WASM runtime (${wasmRes.status}).`);
      }
      if (!modelRes.ok) {
        throw new Error(`Failed to fetch Food Vision ONNX model (${modelRes.status}).`);
      }
      const [wasmBuf, modelBuf] = await Promise.all([
        wasmRes.arrayBuffer(),
        modelRes.arrayBuffer(),
      ]);

      ort.env.wasm.wasmPaths = undefined;
      ort.env.wasm.wasmBinary = new Uint8Array(wasmBuf);
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.proxy = false;
      ort.env.wasm.initTimeout = 10_000;

      return ort.InferenceSession.create(new Uint8Array(modelBuf), {
        executionProviders: ['wasm'],
      });
    })().catch((err) => {
      cachedSessionPromise = null;
      throw err;
    });
  }
  return cachedSessionPromise;
}

/**
 * Starts warming up the WASM runtime and ONNX model in the background so clicks stay snappy.
 */
export function preloadFoodVisionModel(): void {
  if (typeof window === 'undefined') return;
  void getVisionSession().catch(() => undefined);
}

async function preprocessImageToTensorData(
  dataUrlOrBase64: string,
  mimeType: string,
): Promise<Float32Array> {
  const src = dataUrlOrBase64.startsWith('data:')
    ? dataUrlOrBase64
    : `data:${mimeType};base64,${dataUrlOrBase64}`;

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Unable to decode uploaded image for Vision CNN.'));
    el.src = src;
  });

  const canvas = document.createElement('canvas');
  canvas.width = 224;
  canvas.height = 224;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas unavailable for image preprocessing.');
  }

  // Center-crop to square cleanly matching eval transforms (`Resize(256) -> CenterCrop(224)`)
  const minSide = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
  const sx = Math.max(0, ((img.naturalWidth || img.width) - minSide) / 2);
  const sy = Math.max(0, ((img.naturalHeight || img.height) - minSide) / 2);
  ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, 224, 224);

  const rgba = ctx.getImageData(0, 0, 224, 224).data;
  const pixelCount = 224 * 224;
  const chw = new Float32Array(3 * pixelCount);

  for (let i = 0; i < pixelCount; i++) {
    const base = i * 4;
    const r = (rgba[base] ?? 0) / 255;
    const g = (rgba[base + 1] ?? 0) / 255;
    const b = (rgba[base + 2] ?? 0) / 255;
    chw[i] = (r - IMAGENET_MEAN[0]) / IMAGENET_STD[0];
    chw[pixelCount + i] = (g - IMAGENET_MEAN[1]) / IMAGENET_STD[1];
    chw[pixelCount * 2 + i] = (b - IMAGENET_MEAN[2]) / IMAGENET_STD[2];
  }

  return chw;
}

/**
 * Runs ZeroWaste's Colab-trained MobileNetV3-Small dual-head ONNX model directly in the browser
 * via `onnxruntime-web/wasm` (`3.83 MB`, zero API keys required).
 */
export async function classifyFoodImageFile(
  dataUrlOrBase64: string,
  mimeType = 'image/jpeg',
): Promise<FoodVisionPrediction> {
  const runInference = async (): Promise<FoodVisionPrediction> => {
    const start = performance.now();
    const [ort, session, tensorData] = await Promise.all([
      import('onnxruntime-web/wasm'),
      getVisionSession(),
      preprocessImageToTensorData(dataUrlOrBase64, mimeType),
    ]);

    const inputTensor = new ort.Tensor('float32', tensorData, [1, 3, 224, 224]);
    const outputs = await session.run({ image: inputTensor });
    const catData = Array.from((outputs.category_logits?.data as Float32Array) ?? []);
    const freshData = (outputs.freshness_logit?.data as Float32Array | undefined)?.[0] ?? 0;

    const interpreted = interpretVisionLogits(catData, freshData);
    return {
      ...interpreted,
      inferenceMs: Math.max(1, Math.round(performance.now() - start)),
      modelVersion: visionMeta.version,
      gpuTrainedOn: visionMeta.gpuName,
    };
  };

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      runInference(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error('On-device Vision CNN timed out after 15 seconds.'));
        }, 15_000);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

export function getFoodVisionMetadata(): FoodVisionMetadata {
  return visionMeta as FoodVisionMetadata;
}
