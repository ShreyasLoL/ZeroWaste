import weightsArtifact from '@/lib/models/spoilageRiskWeights.json';
import { haversineDistanceKm } from '@/lib/matching';
import type {
  Donation,
  DonationCategory,
  Organization,
  StorageCondition,
} from '@/types/domain';

export type ExpiryRiskTier = 'low' | 'elevated' | 'critical';

export interface ExpiryRiskDriver {
  key: string;
  label: string;
  impactPct: number;
  direction: 'increases_risk' | 'reduces_risk';
}

export interface ExpiryRiskPrediction {
  probability: number;
  riskPct: number;
  tier: ExpiryRiskTier;
  headline: string;
  topDrivers: ExpiryRiskDriver[];
  modelVersion: string;
}

export interface SpoilageModelMetadata {
  version: string;
  modelType: string;
  trainedWith: string;
  trainedAt: string;
  architecture: number[];
  dataset: {
    totalSamples: number;
    trainSamples: number;
    valSamples: number;
    testSamples: number;
    positiveRate: number;
    region: string;
  };
  metrics: {
    rocAuc: number;
    prAuc: number;
    accuracy: number;
    precision: number;
    recall: number;
    f1: number;
    brierScore: number;
    confusionMatrix: {
      tp: number;
      fp: number;
      tn: number;
      fn: number;
    };
  };
}

const CATEGORIES: DonationCategory[] = [
  'cooked_meals',
  'bakery_pastry',
  'fresh_produce',
  'packaged_dry',
  'dairy_chilled',
];

const STORAGES: StorageCondition[] = [
  'hot_held_above_60c',
  'refrigerated_below_5c',
  'ambient_dry',
  'frozen_below_minus18c',
];

const FEATURE_LENGTH = 17;

function sigmoid(z: number): number {
  if (z >= 0) {
    const ez = Math.exp(-z);
    return 1 / (1 + ez);
  }
  const ez = Math.exp(z);
  return ez / (1 + ez);
}

function resolvePairDistanceKm(a: Organization | undefined, b: Organization): number {
  if (!a) return 3.2;
  if (
    typeof a.lat === 'number' &&
    typeof a.lng === 'number' &&
    typeof b.lat === 'number' &&
    typeof b.lng === 'number'
  ) {
    return haversineDistanceKm(a.lat, a.lng, b.lat, b.lng);
  }
  const dx = a.schematicPoint.x - b.schematicPoint.x;
  const dy = a.schematicPoint.y - b.schematicPoint.y;
  return Math.max(0.6, Math.round(Math.hypot(dx, dy) * 0.11 * 10) / 10);
}

function forwardScaledFeatures(scaledX: number[]): number {
  const { w1, b1, w2, b2, w3, b3 } = weightsArtifact.weights;
  const h1 = new Array<number>(32).fill(0);

  for (let i = 0; i < 32; i++) {
    let sum = b1[i] ?? 0;
    const row = w1[i];
    if (row) {
      for (let j = 0; j < FEATURE_LENGTH; j++) {
        sum += (row[j] ?? 0) * (scaledX[j] ?? 0);
      }
    }
    h1[i] = sum > 0 ? sum : 0;
  }

  const h2 = new Array<number>(16).fill(0);
  for (let i = 0; i < 16; i++) {
    let sum = b2[i] ?? 0;
    const row = w2[i];
    if (row) {
      for (let j = 0; j < 32; j++) {
        sum += (row[j] ?? 0) * (h1[j] ?? 0);
      }
    }
    h2[i] = sum > 0 ? sum : 0;
  }

  let z3 = b3[0] ?? 0;
  const row3 = w3[0];
  if (row3) {
    for (let j = 0; j < 16; j++) {
      z3 += (row3[j] ?? 0) * (h2[j] ?? 0);
    }
  }
  return sigmoid(z3);
}

function buildScaledVector(
  donation: Donation,
  donor: Organization | undefined,
  ngos: Organization[],
  nowMs: number,
): { raw: number[]; scaled: number[]; nearestDist: number; compatibleCount: number; coldMatch: number } {
  const expiresMs = new Date(donation.expiresAt).getTime();
  const preparedMs = new Date(donation.preparedAt).getTime();

  const remainingWindowHours = Number.isFinite(expiresMs)
    ? Math.max(0.1, Math.min(24, (expiresMs - nowMs) / 3_600_000))
    : 2.0;
  const prepAgeHours = Number.isFinite(preparedMs)
    ? Math.max(0.1, Math.min(24, (nowMs - preparedMs) / 3_600_000))
    : 1.0;

  const servings = Math.max(1, donation.remainingServings || donation.totalServings);
  const logServings = Math.log1p(servings);

  const needsColdChain =
    donation.storageCondition === 'refrigerated_below_5c' ||
    donation.storageCondition === 'frozen_below_minus18c';

  let nearestDist = 20;
  let compatibleCount = 0;
  let coldMatch = needsColdChain ? 0 : 1;

  for (const ngo of ngos) {
    if (ngo.role !== 'ngo') continue;
    const acceptsCat =
      !ngo.acceptedCategories || ngo.acceptedCategories.includes(donation.category);
    if (!acceptsCat) continue;

    const distKm = resolvePairDistanceKm(donor, ngo);
    if (distKm < nearestDist) nearestDist = distKm;

    if (distKm <= 8.0) {
      if (!needsColdChain || ngo.hasColdChainTransport) {
        compatibleCount++;
      }
      if (needsColdChain && ngo.hasColdChainTransport) {
        coldMatch = 1;
      }
    }
  }

  const hour = new Date(nowMs).getHours();
  const angle = (2 * Math.PI * hour) / 24;
  const hourSin = Math.sin(angle);
  const hourCos = Math.cos(angle);

  const raw = new Array<number>(FEATURE_LENGTH).fill(0);
  raw[0] = remainingWindowHours;
  raw[1] = prepAgeHours;
  raw[2] = logServings;
  raw[3] = nearestDist;
  raw[4] = compatibleCount;
  raw[5] = coldMatch;
  raw[6] = hourSin;
  raw[7] = hourCos;

  const catIdx = CATEGORIES.indexOf(donation.category);
  if (catIdx >= 0) raw[8 + catIdx] = 1;

  const stoIdx = STORAGES.indexOf(donation.storageCondition);
  if (stoIdx >= 0) raw[13 + stoIdx] = 1;

  const scaled = raw.slice();
  const { continuousIndices, mean, std } = weightsArtifact.scaler;
  for (let k = 0; k < continuousIndices.length; k++) {
    const idx = continuousIndices[k];
    if (idx === undefined) continue;
    const m = mean[k] ?? 0;
    const sd = std[k] ?? 1;
    scaled[idx] = ((scaled[idx] ?? 0) - m) / Math.max(1e-6, sd);
  }

  return { raw, scaled, nearestDist, compatibleCount, coldMatch };
}

/**
 * Predicts calibrated expiry / uncollected-spoilage risk for an active surplus batch
 * using the trained 2-hidden-layer MLP weights (`spoilageRiskWeights.json`).
 */
export function predictDonationExpiryRisk(
  donation: Donation,
  donor: Organization | undefined,
  ngos: Organization[],
  nowMs: number = Date.now(),
): ExpiryRiskPrediction {
  const { raw, scaled, nearestDist, compatibleCount, coldMatch } = buildScaledVector(
    donation,
    donor,
    ngos,
    nowMs,
  );
  const probability = forwardScaledFeatures(scaled);
  const riskPct = Math.round(probability * 100);
  const tier: ExpiryRiskTier =
    probability >= 0.65 ? 'critical' : probability >= 0.35 ? 'elevated' : 'low';

  // Ablate each semantic feature group back to its neutral training baseline
  const candidateAblations: Array<{ label: string; resetIndices: number[]; neutralValues?: number[] }> = [
    {
      label: `${(raw[0] ?? 0).toFixed(1)}h remaining window`,
      resetIndices: [0],
      neutralValues: [0],
    },
    {
      label: `${(raw[1] ?? 0).toFixed(1)}h elapsed since prep`,
      resetIndices: [1],
      neutralValues: [0],
    },
    {
      label: `${donation.remainingServings} open servings`,
      resetIndices: [2],
      neutralValues: [0],
    },
    {
      label: `Nearest compatible NGO ${nearestDist.toFixed(1)} km away`,
      resetIndices: [3],
      neutralValues: [0],
    },
    {
      label: `${compatibleCount} compatible NGOs within 8 km`,
      resetIndices: [4],
      neutralValues: [0],
    },
    {
      label: coldMatch === 1 ? 'Cold-chain requirement met' : 'No nearby cold-chain NGO',
      resetIndices: [5],
      neutralValues: [0],
    },
    {
      label: 'Storage thermal regime',
      resetIndices: [13, 14, 15, 16],
      neutralValues: [0.25, 0.25, 0.25, 0.25],
    },
  ];

  const drivers: ExpiryRiskDriver[] = candidateAblations
    .map((group) => {
      const ablated = scaled.slice();
      group.resetIndices.forEach((featIdx, pos) => {
        ablated[featIdx] = group.neutralValues?.[pos] ?? 0;
      });
      const ablatedProb = forwardScaledFeatures(ablated);
      const deltaPct = Math.round((probability - ablatedProb) * 100);
      return {
        key: group.label,
        label: group.label,
        impactPct: Math.abs(deltaPct),
        direction: (deltaPct >= 0 ? 'increases_risk' : 'reduces_risk') as ExpiryRiskDriver['direction'],
      };
    })
    .filter((d) => d.impactPct >= 1)
    .sort((a, b) => b.impactPct - a.impactPct)
    .slice(0, 3);

  const headline =
    tier === 'critical'
      ? 'High chance of expiring uncollected without rapid dispatch'
      : tier === 'elevated'
        ? 'Moderate pickup urgency — assign courier window soon'
        : 'Strong likelihood of timely collection within window';

  return {
    probability,
    riskPct,
    tier,
    headline,
    topDrivers: drivers,
    modelVersion: weightsArtifact.version,
  };
}

export function getSpoilageModelMetadata(): SpoilageModelMetadata {
  return {
    version: weightsArtifact.version,
    modelType: weightsArtifact.modelType,
    trainedWith: weightsArtifact.trainedWith,
    trainedAt: weightsArtifact.trainedAt,
    architecture: weightsArtifact.architecture,
    dataset: weightsArtifact.dataset,
    metrics: weightsArtifact.metrics,
  };
}
