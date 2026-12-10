import {
  classifyFoodImageFile,
  type FoodVisionPrediction,
} from '@/lib/foodVisionModel';
import { isSupabaseConfigured, supabase } from '@/lib/supabaseClient';
import type {
  Allergen,
  DietaryTag,
  DonationCategory,
  QuantityUnit,
  StorageCondition,
} from '@/types/domain';

export interface AiIntakeRequest {
  note?: string;
  imageBase64?: string;
  imageMimeType?: string;
}

export interface AiIntakeResult {
  title: string;
  category: DonationCategory;
  quantityValue: number;
  quantityUnit: QuantityUnit;
  totalServings: number;
  storageCondition: StorageCondition;
  preparedHoursAgo: number;
  allergens: Allergen[];
  dietaryTags: DietaryTag[];
  handlingNotes: string;
  visualFreshnessNote: string | null;
  visionPrediction?: FoodVisionPrediction;
  confidence: number;
  engine: 'gemini-2.5-flash' | 'on-device-vision-cnn' | 'local-nlp-fallback';
  warnings: string[];
  disclaimer: string;
}

const DEFAULT_DISCLAIMER =
  'AI suggestions pre-fill intake fields for faster logging. The donor must verify all weights, holding temperatures, and allergens before deterministic safety screening runs.';

const VALID_CATEGORIES = new Set<DonationCategory>([
  'cooked_meals',
  'bakery_pastry',
  'fresh_produce',
  'packaged_dry',
  'dairy_chilled',
]);

const VALID_UNITS = new Set<QuantityUnit>(['kg', 'trays', 'portions', 'boxes']);

const VALID_STORAGES = new Set<StorageCondition>([
  'hot_held_above_60c',
  'refrigerated_below_5c',
  'ambient_dry',
  'frozen_below_minus18c',
]);

const VALID_ALLERGENS = new Set<Allergen>([
  'gluten',
  'dairy',
  'nuts',
  'soy',
  'eggs',
  'sesame',
  'shellfish',
]);

const VALID_DIETARY = new Set<DietaryTag>([
  'vegetarian',
  'vegan',
  'halal_friendly',
  'jain_friendly',
  'gluten_free',
]);

const ALLERGEN_KEYWORDS: Array<{ allergen: Allergen; pattern: RegExp }> = [
  {
    allergen: 'dairy',
    pattern: /\b(paneer|curd|yogurt|raita|milk|butter|ghee|cream|cheese|khoya|lassi|kheer|payasam|makhani|malai|rabri|rasmalai|gulab jamun|kulfi|shrikhand|buttermilk|chaas)\b/i,
  },
  {
    allergen: 'gluten',
    pattern: /\b(roti|rotis|naan|chapati|chappati|paratha|parathas|bread|bun|buns|roll|rolls|wheat|atta|maida|pasta|noodles|samosa|pastry|cake|biscuit|puri|poori|bhature|kulcha|pav|kachori|momos|momo|croissant|muffin|pizza|burger|sandwich)\b/i,
  },
  {
    allergen: 'nuts',
    pattern: /\b(cashew|kaju|almond|badam|peanut|groundnut|walnut|pistachio|pista|hazelnut|korma|halwa|barfi|chikki|shahi|navratan|malai kofta)\b/i,
  },
  {
    allergen: 'soy',
    pattern: /\b(soy|soya|tofu|soybean|teriyaki|edamame|manchurian|chilli paneer|hakka)\b/i,
  },
  {
    allergen: 'eggs',
    pattern: /\b(egg|eggs|omelette|mayonnaise|custard|brioche|cake)\b/i,
  },
  {
    allergen: 'sesame',
    pattern: /\b(sesame|til|tahini)\b/i,
  },
  {
    allergen: 'shellfish',
    pattern: /\b(prawn|prawns|shrimp|crab|lobster|shellfish)\b/i,
  },
];

function inferCategoryFromText(text: string): DonationCategory {
  if (/\b(kulfi|ice cream|shrikhand|rasmalai|milk|curd|yogurt|paneer|buttermilk|lassi|dairy|raita|cheesecake)\b/i.test(text) && !/\b(biryani|rice|roti|curry|meals?|makhani)\b/i.test(text)) {
    return 'dairy_chilled';
  }
  if (/\b(jalebi|gulab jamun|barfi|halwa|ladoo|laddoo|donuts?|cupcakes?|bread|buns?|rolls?|pastry|pastries|croissant|muffin|bakery|loaf|loaves|cake)\b/i.test(text) && !/\b(biryani|curry|roti|sambar|dal)\b/i.test(text)) {
    return 'bakery_pastry';
  }
  if (/\b(fruit|vegetable|veggies|produce|greens|banana|apple|tomato|salad|spinach)\b/i.test(text) && !/\b(cooked|rice|curry|sambar|dal|biryani)\b/i.test(text)) {
    return 'fresh_produce';
  }
  if (/\b(dry|sealed|biscuits?|cereal|granola|grain|atta|lentils?|packet|packets|ration)\b/i.test(text) && !/\b(cooked|hot|warm|biryani|curry)\b/i.test(text)) {
    return 'packaged_dry';
  }
  return 'cooked_meals';
}

function inferStorageFromText(text: string, category: DonationCategory): StorageCondition {
  if (/\b(frozen|freezer|-18|deep freeze)\b/i.test(text)) return 'frozen_below_minus18c';
  if (/\b(chilled|fridge|refrigerated|cold|blast-chilled|below 5|curd|milk|dairy)\b/i.test(text)) {
    return 'refrigerated_below_5c';
  }
  if (/\b(hot|warm|warmer|cambro|bain-marie|above 60|freshly cooked|steaming)\b/i.test(text)) {
    return 'hot_held_above_60c';
  }
  if (category === 'bakery_pastry' || category === 'packaged_dry') return 'ambient_dry';
  if (category === 'dairy_chilled' || category === 'fresh_produce') return 'refrigerated_below_5c';
  return 'hot_held_above_60c';
}

function buildCleanTitle(note: string, category: DonationCategory): string {
  const cleaned = note
    .replace(/\b(we have|there are|leftover|surplus|approx\.?|about|around|since|kept warm|in fridge|frozen)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[,.\-:\s]+|[,.\-:\s]+$/g, '');

  if (cleaned.length >= 6) {
    const capped = cleaned.slice(0, 80);
    return capped.charAt(0).toUpperCase() + capped.slice(1);
  }
  switch (category) {
    case 'bakery_pastry':
      return 'Assorted bakery rolls & bread batch';
    case 'fresh_produce':
      return 'Fresh unsorted produce crates';
    case 'packaged_dry':
      return 'Sealed dry pantry ration packs';
    case 'dairy_chilled':
      return 'Refrigerated dairy & curd trays';
    default:
      return 'Institutional cooked meal trays';
  }
}

/**
 * Deterministic kitchen-note NLP extractor providing instant offline extraction
 * when Supabase/Gemini is unconfigured or in zero-env demo mode.
 */
export function extractSurplusFromTextLocal(
  note: string,
  hasImageAttached = false,
): AiIntakeResult {
  const normalized = note.trim();
  const warnings: string[] = [];

  if (hasImageAttached) {
    warnings.push(
      'Image preview attached, but Gemini Vision API key is not configured — extracted fields from your kitchen note.',
    );
  }

  const category = inferCategoryFromText(normalized);
  const storageCondition = inferStorageFromText(normalized, category);

  // Parse explicit quantity + unit (e.g., "15 kg", "4 trays", "12 boxes", "60 portions")
  let quantityValue = 12;
  let quantityUnit: QuantityUnit = category === 'bakery_pastry' || category === 'packaged_dry' ? 'boxes' : 'kg';

  const qtyMatch = normalized.match(/(\d+(?:\.\d+)?)\s*(kg|kilograms?|trays?|boxes?|box|portions?|servings?|plates?|packs?)\b/i);
  if (qtyMatch) {
    quantityValue = Math.max(0.5, Number(qtyMatch[1]) || 10);
    const rawUnit = (qtyMatch[2] ?? '').toLowerCase();
    if (rawUnit.startsWith('kg') || rawUnit.startsWith('kilo')) quantityUnit = 'kg';
    else if (rawUnit.startsWith('tray')) quantityUnit = 'trays';
    else if (rawUnit.startsWith('box') || rawUnit.startsWith('pack')) quantityUnit = 'boxes';
    else quantityUnit = 'portions';
  }

  // Estimate servings explicitly or convert from kg/trays/boxes
  let totalServings = 45;
  const servingsMatch = normalized.match(/(\d+)\s*(servings?|portions?|plates?|meals?|rotis?|chapatis?|buns?|packs?)\b/i);
  if (servingsMatch) {
    const parsedServings = Number(servingsMatch[1]) || 40;
    const isBreadCount = /rotis?|chapatis?|buns?/i.test(servingsMatch[2] ?? '');
    const inferredFromPieces = isBreadCount ? Math.max(10, Math.round(parsedServings / 2)) : parsedServings;
    if (qtyMatch && quantityUnit === 'kg') {
      totalServings = Math.max(inferredFromPieces, Math.round(quantityValue * 3.2));
    } else {
      totalServings = inferredFromPieces;
    }
  } else if (quantityUnit === 'kg') {
    totalServings = Math.max(5, Math.round(quantityValue * 3.2));
  } else if (quantityUnit === 'trays') {
    totalServings = Math.max(10, Math.round(quantityValue * 18));
  } else if (quantityUnit === 'boxes') {
    totalServings = Math.max(8, Math.round(quantityValue * 12));
  } else {
    totalServings = Math.max(5, Math.round(quantityValue));
  }
  totalServings = Math.min(5000, totalServings);

  // Extract preparation age in hours ("2 hrs ago", "45 mins ago", "since 1:30 pm")
  let preparedHoursAgo = 0.75;
  const minsAgoMatch = normalized.match(/(\d+)\s*(mins?|minutes?)\s*(ago|back)?/i);
  const hrsAgoMatch = normalized.match(/(\d+(?:\.\d+)?)\s*(hrs?|hours?)\s*(ago|back)?/i);
  if (hrsAgoMatch) {
    preparedHoursAgo = Math.min(24, Math.max(0.2, Number(hrsAgoMatch[1]) || 1));
  } else if (minsAgoMatch) {
    preparedHoursAgo = Math.min(24, Math.max(0.15, (Number(minsAgoMatch[1]) || 45) / 60));
  } else if (/\b(morning|breakfast)\b/i.test(normalized)) {
    preparedHoursAgo = 3.0;
  }

  // Infer allergens
  const allergens: Allergen[] = [];
  for (const rule of ALLERGEN_KEYWORDS) {
    if (rule.pattern.test(normalized)) {
      allergens.push(rule.allergen);
    }
  }

  // Infer dietary tags safely
  const dietaryTags: DietaryTag[] = [];
  const hasMeat = /\b(chicken|mutton|lamb|fish|meat|prawn|shrimp|beef|pork|egg|eggs)\b/i.test(normalized);
  if (!hasMeat) {
    dietaryTags.push('vegetarian');
  }
  if (!hasMeat && !allergens.includes('dairy') && /\b(vegan|plant-based|no dairy)\b/i.test(normalized)) {
    dietaryTags.push('vegan');
  }
  if (/\bjain\b/i.test(normalized)) dietaryTags.push('jain_friendly');
  if (/\bhalal\b/i.test(normalized)) dietaryTags.push('halal_friendly');
  if (!allergens.includes('gluten') && /\b(gluten[- ]?free|millet|ragi|idli|rice)\b/i.test(normalized)) {
    dietaryTags.push('gluten_free');
  }

  const handlingNotes =
    storageCondition === 'hot_held_above_60c'
      ? 'Keep hot-held containers sealed above 60 °C or chill rapidly on arrival.'
      : storageCondition === 'refrigerated_below_5c'
        ? 'Transport inside insulated coolers maintained at or below 5 °C.'
        : storageCondition === 'frozen_below_minus18c'
          ? 'Keep frozen solid during transit; verify freezer space at NGO kitchen.'
          : 'Keep dry items sealed in food-grade crates away from moisture.';

  return {
    title: buildCleanTitle(normalized, category),
    category,
    quantityValue,
    quantityUnit,
    totalServings,
    storageCondition,
    preparedHoursAgo,
    allergens: Array.from(new Set(allergens)),
    dietaryTags: Array.from(new Set(dietaryTags)),
    handlingNotes,
    visualFreshnessNote: hasImageAttached
      ? 'Photo attached; physical packaging & aroma check required before release.'
      : null,
    confidence: normalized.length >= 16 ? 0.84 : 0.68,
    engine: 'local-nlp-fallback',
    warnings,
    disclaimer: DEFAULT_DISCLAIMER,
  };
}

function normalizeRemotePayload(raw: Record<string, unknown>): AiIntakeResult {
  const category = VALID_CATEGORIES.has(raw.category as DonationCategory)
    ? (raw.category as DonationCategory)
    : 'cooked_meals';
  const quantityUnit = VALID_UNITS.has(raw.quantityUnit as QuantityUnit)
    ? (raw.quantityUnit as QuantityUnit)
    : 'kg';
  const storageCondition = VALID_STORAGES.has(raw.storageCondition as StorageCondition)
    ? (raw.storageCondition as StorageCondition)
    : 'hot_held_above_60c';

  const allergens = Array.isArray(raw.allergens)
    ? raw.allergens.filter((a): a is Allergen => VALID_ALLERGENS.has(a as Allergen))
    : [];
  const dietaryTags = Array.isArray(raw.dietaryTags)
    ? raw.dietaryTags.filter((d): d is DietaryTag => VALID_DIETARY.has(d as DietaryTag))
    : [];

  return {
    title: typeof raw.title === 'string' && raw.title.trim().length >= 4
      ? raw.title.trim()
      : 'Surplus institutional food batch',
    category,
    quantityValue: Math.max(0.5, Number(raw.quantityValue) || 10),
    quantityUnit,
    totalServings: Math.min(5000, Math.max(1, Math.round(Number(raw.totalServings) || 35))),
    storageCondition,
    preparedHoursAgo: Math.min(24, Math.max(0.2, Number(raw.preparedHoursAgo) || 0.75)),
    allergens: Array.from(new Set(allergens)),
    dietaryTags: Array.from(new Set(dietaryTags)),
    handlingNotes:
      typeof raw.handlingNotes === 'string' && raw.handlingNotes.trim()
        ? raw.handlingNotes.trim()
        : 'Verify container seal and holding temperature before dispatch.',
    visualFreshnessNote:
      typeof raw.visualFreshnessNote === 'string' && raw.visualFreshnessNote.trim()
        ? raw.visualFreshnessNote.trim()
        : null,
    confidence: Math.min(1, Math.max(0.2, Number(raw.confidence) || 0.88)),
    engine: 'gemini-2.5-flash',
    warnings: [],
    disclaimer: DEFAULT_DISCLAIMER,
  };
}

let remoteEdgeUnavailable = false;

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms} ms.`)), ms);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/**
 * Runs the Colab-trained on-device ONNX Vision CNN first whenever a tray photo is attached
 * (zero network upload), and uses Gemini / local kitchen NLP for text-only notes.
 */
export async function analyzeSurplusIntake(input: AiIntakeRequest): Promise<AiIntakeResult> {
  const note = input.note?.trim() ?? '';
  const hasImage = Boolean(input.imageBase64);

  if (!note && !hasImage) {
    throw new Error('Enter a kitchen description or upload a food tray photo first.');
  }

  if (hasImage && input.imageBase64) {
    try {
      const visionPrediction = await classifyFoodImageFile(
        input.imageBase64,
        input.imageMimeType ?? 'image/jpeg',
      );
      const textParsed = extractSurplusFromTextLocal(note, false);
      const hasStrongText = note.length >= 6;

      return {
        title: hasStrongText
          ? textParsed.title
          : `${visionPrediction.dishLabel} batch`,
        category: visionPrediction.predictedCategory,
        quantityValue: hasStrongText ? textParsed.quantityValue : 10,
        quantityUnit: hasStrongText
          ? textParsed.quantityUnit
          : visionPrediction.predictedCategory === 'bakery_pastry'
            ? 'boxes'
            : 'trays',
        totalServings: hasStrongText ? textParsed.totalServings : 40,
        storageCondition: hasStrongText
          ? textParsed.storageCondition
          : visionPrediction.suggestedStorage,
        preparedHoursAgo: hasStrongText ? textParsed.preparedHoursAgo : 0.75,
        allergens: Array.from(
          new Set([...textParsed.allergens, ...visionPrediction.suggestedAllergens]),
        ),
        dietaryTags: Array.from(
          new Set([...textParsed.dietaryTags, ...visionPrediction.suggestedDietaryTags]),
        ),
        handlingNotes: hasStrongText
          ? textParsed.handlingNotes
          : 'Confirm visual condition, temperature, and container seal before pickup release.',
        visualFreshnessNote: visionPrediction.visualFreshnessNote,
        visionPrediction,
        confidence: visionPrediction.dishConfidencePct / 100,
        engine: 'on-device-vision-cnn',
        warnings:
          visionPrediction.freshnessStatus === 'spoilage_concern'
            ? ['Visual spoilage warning flagged by Vision CNN — inspect trays physically before posting.']
            : [],
        disclaimer: DEFAULT_DISCLAIMER,
      };
    } catch (err) {
      console.warn('[ZeroWaste Vision CNN]', err);
      const reason = err instanceof Error ? err.message : 'WASM runtime error';
      const fallback = extractSurplusFromTextLocal(note, true);
      return {
        ...fallback,
        warnings: [
          `On-device Vision CNN unavailable (${reason}) — extracted fields from your kitchen note.`,
        ],
      };
    }
  }

  if (isSupabaseConfigured && supabase && !remoteEdgeUnavailable) {
    try {
      const { data, error } = await withTimeout(
        supabase.functions.invoke('ai-intake', {
          body: { note },
        }),
        3_500,
        'Supabase ai-intake',
      );
      if (!error && data && typeof data === 'object' && !('error' in data)) {
        return normalizeRemotePayload(data as Record<string, unknown>);
      }
      remoteEdgeUnavailable = true;
    } catch {
      remoteEdgeUnavailable = true;
    }
  }

  const directKey = import.meta.env.VITE_GEMINI_API_KEY as string | undefined;
  if (directKey && directKey.trim()) {
    try {
      const res = await withTimeout(
        fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(directKey.trim())}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    {
                      text: `Extract structured ZeroWaste donation JSON (keys: title, category [cooked_meals|bakery_pastry|fresh_produce|packaged_dry|dairy_chilled], quantityValue, quantityUnit [kg|trays|portions|boxes], totalServings, storageCondition [hot_held_above_60c|refrigerated_below_5c|ambient_dry|frozen_below_minus18c], preparedHoursAgo, allergens [gluten|dairy|nuts|soy|eggs|sesame|shellfish], dietaryTags [vegetarian|vegan|halal_friendly|jain_friendly|gluten_free], handlingNotes, visualFreshnessNote, confidence) from: ${note}`,
                    },
                  ],
                },
              ],
              generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
            }),
          },
        ),
        5_000,
        'Gemini API',
      );
      if (res.ok) {
        const body = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const rawText = body.candidates?.[0]?.content?.parts?.[0]?.text ?? '{}';
        const parsed = JSON.parse(rawText) as Record<string, unknown>;
        return normalizeRemotePayload(parsed);
      }
    } catch {
      // Fall through cleanly to local NLP fallback
    }
  }

  return extractSurplusFromTextLocal(note, false);
}
