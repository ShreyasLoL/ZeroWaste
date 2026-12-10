import visionMeta from '@/lib/models/foodVisionMeta.json';
import { CATEGORY_LABELS } from '@/lib/format';
import type { Allergen, DietaryTag, DonationCategory, StorageCondition } from '@/types/domain';

export type VisionFreshnessStatus = 'visually_fresh' | 'inspect_closely' | 'spoilage_concern';

export interface VisionCategoryScore {
  category: DonationCategory;
  label: string;
  confidencePct: number;
}

export interface VisionDishScore {
  key: string;
  label: string;
  category: DonationCategory;
  confidencePct: number;
}

export interface InterpretedVisionResult {
  predictedDishKey: string;
  dishLabel: string;
  dishConfidencePct: number;
  topDishes: VisionDishScore[];
  predictedCategory: DonationCategory;
  categoryLabel: string;
  confidencePct: number;
  topCategories: VisionCategoryScore[];
  freshnessProbability: number;
  freshnessScorePct: number;
  freshnessStatus: VisionFreshnessStatus;
  suggestedStorage: StorageCondition;
  suggestedAllergens: Allergen[];
  suggestedDietaryTags: DietaryTag[];
  visualFreshnessNote: string;
  isLowConfidence: boolean;
}

export interface FoodVisionPrediction extends InterpretedVisionResult {
  inferenceMs: number;
  modelVersion: string;
  gpuTrainedOn: string;
  ttaViews?: number;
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
  dishes: Array<{
    id: number;
    key: string;
    label: string;
    category: string;
  }>;
  datasets: {
    indianFoodDataset: string;
    indianFoodTrainSamples: number;
    indianFoodTestSamples: number;
    categoryDataset: string;
    categoryTrainSamples: number;
    categoryTestSamples: number;
    freshnessDataset: string;
    freshnessTrainSamples: number;
    freshnessTestSamples: number;
    totalTrainSamples: number;
    totalDishTestSamples: number;
  };
  metrics: {
    dishTop1Accuracy: number;
    dishTop3Accuracy: number;
    dishMacroF1: number;
    perDishAccuracy: number[];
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

interface DishCatalogEntry {
  key: string;
  label: string;
  category: DonationCategory;
  storage: StorageCondition;
  allergens: Allergen[];
  dietaryTags: DietaryTag[];
}

export const DISH_CATALOG: DishCatalogEntry[] = [
  { key: 'biryani', label: 'Biryani & spiced rice', category: 'cooked_meals', storage: 'hot_held_above_60c', allergens: ['dairy', 'nuts'], dietaryTags: ['gluten_free'] },
  { key: 'dal_curry', label: 'Dal / Curry tray', category: 'cooked_meals', storage: 'hot_held_above_60c', allergens: ['dairy'], dietaryTags: ['vegetarian'] },
  { key: 'paneer_gravy', label: 'Paneer curry / Sabzi', category: 'cooked_meals', storage: 'hot_held_above_60c', allergens: ['dairy', 'nuts'], dietaryTags: ['vegetarian'] },
  { key: 'chole_bhature', label: 'Chole Bhature', category: 'cooked_meals', storage: 'hot_held_above_60c', allergens: ['gluten'], dietaryTags: ['vegetarian'] },
  { key: 'dosa', label: 'Masala Dosa', category: 'cooked_meals', storage: 'hot_held_above_60c', allergens: [], dietaryTags: ['vegetarian', 'gluten_free'] },
  { key: 'idli', label: 'Idli & Sambar', category: 'cooked_meals', storage: 'hot_held_above_60c', allergens: [], dietaryTags: ['vegetarian', 'gluten_free'] },
  { key: 'roti_naan', label: 'Roti / Butter Naan', category: 'cooked_meals', storage: 'hot_held_above_60c', allergens: ['gluten', 'dairy'], dietaryTags: ['vegetarian'] },
  { key: 'fried_rice', label: 'Veg / Fried Rice', category: 'cooked_meals', storage: 'hot_held_above_60c', allergens: ['soy'], dietaryTags: ['vegetarian'] },
  { key: 'samosa_pakora', label: 'Samosa & Pakora', category: 'cooked_meals', storage: 'hot_held_above_60c', allergens: ['gluten'], dietaryTags: ['vegetarian'] },
  { key: 'pav_bhaji', label: 'Pav Bhaji & Chaat', category: 'cooked_meals', storage: 'hot_held_above_60c', allergens: ['gluten', 'dairy'], dietaryTags: ['vegetarian'] },
  { key: 'dhokla', label: 'Khaman Dhokla', category: 'cooked_meals', storage: 'ambient_dry', allergens: ['sesame'], dietaryTags: ['vegetarian'] },
  { key: 'rolls_momos', label: 'Kathi Rolls & Momos', category: 'cooked_meals', storage: 'hot_held_above_60c', allergens: ['gluten', 'soy'], dietaryTags: ['vegetarian'] },
  { key: 'pizza_sandwich', label: 'Pizza, Burger & Sandwiches', category: 'cooked_meals', storage: 'hot_held_above_60c', allergens: ['gluten', 'dairy'], dietaryTags: [] },
  { key: 'jalebi_sweets', label: 'Indian Sweets / Jalebi', category: 'bakery_pastry', storage: 'ambient_dry', allergens: ['gluten', 'dairy', 'nuts'], dietaryTags: ['vegetarian'] },
  { key: 'cakes_pastries', label: 'Cakes & Cupcakes', category: 'bakery_pastry', storage: 'refrigerated_below_5c', allergens: ['gluten', 'dairy', 'eggs'], dietaryTags: [] },
  { key: 'donuts_buns', label: 'Donuts, Buns & Pastries', category: 'bakery_pastry', storage: 'ambient_dry', allergens: ['gluten', 'dairy', 'eggs'], dietaryTags: ['vegetarian'] },
  { key: 'fresh_salad', label: 'Fresh Salad & Cut Veggies', category: 'fresh_produce', storage: 'refrigerated_below_5c', allergens: [], dietaryTags: ['vegetarian', 'vegan', 'gluten_free'] },
  { key: 'fresh_fruits', label: 'Fresh Fruits & Produce', category: 'fresh_produce', storage: 'refrigerated_below_5c', allergens: [], dietaryTags: ['vegetarian', 'vegan', 'gluten_free'] },
  { key: 'kulfi_icecream', label: 'Kulfi & Ice Cream', category: 'dairy_chilled', storage: 'frozen_below_minus18c', allergens: ['dairy', 'nuts'], dietaryTags: ['vegetarian', 'gluten_free'] },
  { key: 'chilled_dairy_dessert', label: 'Chilled Dairy, Cheesecake & Curd', category: 'dairy_chilled', storage: 'refrigerated_below_5c', allergens: ['dairy', 'gluten'], dietaryTags: ['vegetarian'] },
];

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
 * Fuses 20-dish logits with log-probabilities from the 96.3%-accurate 4-category head
 * so visually ambiguous dishes are steered toward the higher-accuracy food category.
 */
export function fuseDishAndCategoryLogits(
  dishLogits: number[],
  catProbs: number[],
  priorWeight = 0.35,
): number[] {
  return DISH_CATALOG.map((entry, idx) => {
    const baseLogit = dishLogits[idx] ?? -10;
    const catIdx = VISION_CATEGORIES.indexOf(entry.category);
    if (catIdx < 0) return baseLogit;
    const catProb = Math.max(catProbs[catIdx] ?? 1e-4, 1e-4);
    return baseLogit + priorWeight * Math.log(catProb);
  });
}

export interface VisionLogitPass {
  dishLogits: number[];
  catLogits: number[];
  freshnessLogit: number;
  weight: number;
}

/**
 * Computes weighted average logits across multiple Test-Time Augmentation (TTA) image views.
 */
export function blendVisionPasses(passes: VisionLogitPass[]): {
  dishLogits: number[];
  catLogits: number[];
  freshnessLogit: number;
} {
  if (passes.length === 0) {
    return { dishLogits: [], catLogits: [], freshnessLogit: 0 };
  }
  const totalWeight = passes.reduce((sum, p) => sum + p.weight, 0) || 1;
  const dishLen = passes[0]!.dishLogits.length;
  const catLen = passes[0]!.catLogits.length;

  const dishLogits = new Array<number>(dishLen).fill(0);
  const catLogits = new Array<number>(catLen).fill(0);
  let freshnessLogit = 0;

  for (const pass of passes) {
    const w = pass.weight / totalWeight;
    for (let i = 0; i < dishLen; i++) {
      dishLogits[i] = (dishLogits[i] ?? 0) + (pass.dishLogits[i] ?? 0) * w;
    }
    for (let i = 0; i < catLen; i++) {
      catLogits[i] = (catLogits[i] ?? 0) + (pass.catLogits[i] ?? 0) * w;
    }
    freshnessLogit += pass.freshnessLogit * w;
  }

  return { dishLogits, catLogits, freshnessLogit };
}

/**
 * Pure post-processing over raw MobileNetV3-Large ONNX logits (20 dishes, 4 categories,
 * and visual freshness) so calibration and dietary hints can be unit-tested cleanly without WASM.
 */
export function interpretVisionLogits(
  categoryLogits: number[],
  freshnessLogit: number,
  dishLogits?: number[],
): InterpretedVisionResult {
  const safeCatLogits = VISION_CATEGORIES.map((_, idx) => categoryLogits[idx] ?? 0);
  const catProbs = softmax(safeCatLogits);

  const rankedCats: VisionCategoryScore[] = VISION_CATEGORIES.map((category, idx) => ({
    category,
    label: CATEGORY_LABELS[category],
    confidencePct: Math.round((catProbs[idx] ?? 0) * 100),
  })).sort((a, b) => b.confidencePct - a.confidencePct);

  const bestCat = rankedCats[0] ?? {
    category: 'cooked_meals' as DonationCategory,
    label: CATEGORY_LABELS.cooked_meals,
    confidencePct: 0,
  };

  let topDishes: VisionDishScore[] = [];
  let matchedDishEntry: DishCatalogEntry | undefined;
  let dishConfidencePct = bestCat.confidencePct;

  if (dishLogits && dishLogits.length > 0) {
    const safeDishLogits = DISH_CATALOG.map((_, idx) => dishLogits[idx] ?? -10);
    const fusedDishLogits = fuseDishAndCategoryLogits(safeDishLogits, catProbs);
    const dishProbs = softmax(fusedDishLogits);
    const rankedDishes = DISH_CATALOG.map((entry, idx) => ({
      entry,
      confidencePct: Math.round((dishProbs[idx] ?? 0) * 100),
    })).sort((a, b) => b.confidencePct - a.confidencePct);

    matchedDishEntry = rankedDishes[0]?.entry;
    dishConfidencePct = rankedDishes[0]?.confidencePct ?? bestCat.confidencePct;
    topDishes = rankedDishes.slice(0, 3).map(({ entry, confidencePct }) => ({
      key: entry.key,
      label: entry.label,
      category: entry.category,
      confidencePct,
    }));
  }

  const isLowConfidence =
    dishConfidencePct < 55 ||
    (topDishes.length >= 2 && dishConfidencePct - topDishes[1]!.confidencePct < 12);

  const predictedCategory = matchedDishEntry?.category ?? bestCat.category;
  const categoryLabel = CATEGORY_LABELS[predictedCategory];
  const dishLabel = matchedDishEntry?.label ?? categoryLabel;
  const predictedDishKey = matchedDishEntry?.key ?? predictedCategory;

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
      ? `Visual spoilage warning on ${dishLabel} (${freshnessScorePct}% freshness score): inspect carefully for bruising, discoloration, or mold and discard compromised trays before posting.`
      : freshnessStatus === 'inspect_closely'
        ? `Borderline visual cues on ${dishLabel} (${freshnessScorePct}% freshness score): physically verify surface moisture, aroma, and seal integrity before publishing.`
        : `Visually clean appearance (${freshnessScorePct}% freshness score, identified as ${dishLabel}). Physical aroma and holding-temperature verification still required.`;

  return {
    predictedDishKey,
    dishLabel,
    dishConfidencePct,
    topDishes,
    predictedCategory,
    categoryLabel,
    confidencePct: bestCat.confidencePct,
    topCategories: rankedCats.slice(0, 3),
    freshnessProbability,
    freshnessScorePct,
    freshnessStatus,
    suggestedStorage: matchedDishEntry?.storage ?? DEFAULT_STORAGE_BY_CAT[predictedCategory],
    suggestedAllergens: (
      matchedDishEntry?.allergens ?? DEFAULT_ALLERGENS_BY_CAT[predictedCategory]
    ).slice(),
    suggestedDietaryTags: (matchedDishEntry?.dietaryTags ?? []).slice(),
    visualFreshnessNote,
    isLowConfidence,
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

function extractNormalizedCrop(
  img: HTMLImageElement,
  ctx: CanvasRenderingContext2D,
  cropRatio: number,
  flipHorizontal: boolean,
): Float32Array {
  const width = img.naturalWidth || img.width;
  const height = img.naturalHeight || img.height;
  const minSide = Math.min(width, height);
  const side = minSide * cropRatio;
  const sx = Math.max(0, (width - side) / 2);
  const sy = Math.max(0, (height - side) / 2);

  ctx.save();
  ctx.clearRect(0, 0, 224, 224);
  if (flipHorizontal) {
    ctx.translate(224, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(img, sx, sy, side, side, 0, 0, 224, 224);
  ctx.restore();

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

async function preprocessImageToTtaViews(
  dataUrlOrBase64: string,
  mimeType: string,
): Promise<Array<{ tensor: Float32Array; weight: number }>> {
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

  return [
    { tensor: extractNormalizedCrop(img, ctx, 0.875, false), weight: 0.45 },
    { tensor: extractNormalizedCrop(img, ctx, 0.875, true), weight: 0.35 },
    { tensor: extractNormalizedCrop(img, ctx, 1.0, false), weight: 0.2 },
  ];
}

/**
 * Runs ZeroWaste's Colab-trained MobileNetV3-Large triple-head ONNX model directly in the browser
 * via `onnxruntime-web/wasm` (`12.29 MB`, 20 dishes + 4 categories + freshness, 3-view TTA).
 */
export async function classifyFoodImageFile(
  dataUrlOrBase64: string,
  mimeType = 'image/jpeg',
): Promise<FoodVisionPrediction> {
  const runInference = async (): Promise<FoodVisionPrediction> => {
    const start = performance.now();
    const [ort, session, views] = await Promise.all([
      import('onnxruntime-web/wasm'),
      getVisionSession(),
      preprocessImageToTtaViews(dataUrlOrBase64, mimeType),
    ]);

    const passes: VisionLogitPass[] = [];
    for (const view of views) {
      const inputTensor = new ort.Tensor('float32', view.tensor, [1, 3, 224, 224]);
      const outputs = await session.run({ image: inputTensor });
      passes.push({
        dishLogits: Array.from((outputs.dish_logits?.data as Float32Array) ?? []),
        catLogits: Array.from((outputs.category_logits?.data as Float32Array) ?? []),
        freshnessLogit: (outputs.freshness_logit?.data as Float32Array | undefined)?.[0] ?? 0,
        weight: view.weight,
      });
    }

    const blended = blendVisionPasses(passes);
    const interpreted = interpretVisionLogits(
      blended.catLogits,
      blended.freshnessLogit,
      blended.dishLogits,
    );
    return {
      ...interpreted,
      inferenceMs: Math.max(1, Math.round(performance.now() - start)),
      modelVersion: visionMeta.version,
      gpuTrainedOn: visionMeta.gpuName,
      ttaViews: views.length,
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
