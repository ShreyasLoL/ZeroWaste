import { haversineDistanceKm } from './matching';
import type { Allergen, DietaryTag, DonationCategory } from '@/types/domain';

export type OptimizerStrategy = 'greedy' | 'gale_shapley' | 'min_cost_max_flow';

export interface OptimizerDonation {
  id: string;
  donorId: string;
  lat: number;
  lng: number;
  category: DonationCategory;
  remainingServings: number;
  expiresInMinutes: number;
  requiresColdChain: boolean;
  allergens: Allergen[];
  dietaryTags: DietaryTag[];
}

export interface OptimizerNgo {
  id: string;
  name?: string;
  lat: number;
  lng: number;
  remainingCapacity: number;
  hasColdChain: boolean;
  acceptedCategories: DonationCategory[];
  dietaryCapabilities: DietaryTag[];
  avoidedAllergens: Allergen[];
}

export interface CostWeights {
  distance: number;
  urgency: number;
  diet: number;
}

export const DEFAULT_COST_WEIGHTS: CostWeights = {
  distance: 0.45,
  urgency: 0.35,
  diet: 0.20,
};

export interface CandidateEdge {
  donationIndex: number;
  ngoIndex: number;
  distanceKm: number;
  cost: number;
  ngoPreferenceScore: number;
}

export interface AllocationEdge {
  donationId: string;
  donorId: string;
  ngoId: string;
  servings: number;
  distanceKm: number;
  cost: number;
}

export interface OptimizerMetrics {
  strategy: OptimizerStrategy;
  strategyLabel: string;
  runtimeMs: number;
  servingsOffered: number;
  servingsRescued: number;
  servingsExpired: number;
  rescueRatePct: number;
  avgDistanceKm: number;
  weightedAvgCost: number;
  giniFairness: number;
  fairnessScorePct: number;
  allocationsCount: number;
  candidateEdgesEvaluated: number;
  pruningRatioPct: number;
}

export interface OptimizerResult {
  metrics: OptimizerMetrics;
  allocations: AllocationEdge[];
  prunedCandidates: Array<{
    donationId: string;
    ngoId: string;
    distanceKm: number;
    cost: number;
  }>;
}

export interface OptimizerOptions {
  kNearest?: number;
  weights?: CostWeights;
  includeAllocations?: boolean;
  includePrunedPreview?: boolean;
}

const STRATEGY_LABELS: Record<OptimizerStrategy, string> = {
  greedy: 'Greedy (First-Come)',
  gale_shapley: 'Gale-Shapley Stable',
  min_cost_max_flow: 'Min-Cost Max-Flow',
};

function hasAllergenConflict(
  donationAllergens: Allergen[],
  ngoAvoided: Allergen[],
): boolean {
  if (donationAllergens.length === 0 || ngoAvoided.length === 0) return false;
  for (let i = 0; i < donationAllergens.length; i++) {
    const a = donationAllergens[i]!;
    for (let j = 0; j < ngoAvoided.length; j++) {
      if (ngoAvoided[j] === a) return true;
    }
  }
  return false;
}

/**
 * Evaluates hard feasibility constraints and composite normalized cost in [0, 1] (lower = better).
 * Returns null if any hard constraint is violated.
 */
export function computeEdgeCost(
  donation: OptimizerDonation,
  ngo: OptimizerNgo,
  distanceKm: number,
  weights: CostWeights = DEFAULT_COST_WEIGHTS,
): number | null {
  if (donation.remainingServings <= 0 || ngo.remainingCapacity <= 0) return null;
  if (donation.requiresColdChain && !ngo.hasColdChain) return null;
  if (
    ngo.acceptedCategories.length > 0 &&
    !ngo.acceptedCategories.includes(donation.category)
  ) {
    return null;
  }
  if (hasAllergenConflict(donation.allergens, ngo.avoidedAllergens)) return null;

  // Hard transit lead-time guard (~3.5 min/km in Bangalore traffic + 8 min dock load)
  const estimatedTransitMins = distanceKm * 3.5 + 8;
  if (donation.expiresInMinutes <= estimatedTransitMins) return null;

  const distanceCost = Math.min(1, distanceKm / 18);
  const urgencyCost = Math.min(1, Math.max(0, donation.expiresInMinutes) / 360);

  let dietCost = 0;
  if (donation.dietaryTags.length > 0) {
    let matched = 0;
    for (let i = 0; i < donation.dietaryTags.length; i++) {
      if (ngo.dietaryCapabilities.includes(donation.dietaryTags[i]!)) {
        matched += 1;
      }
    }
    const fitRatio = matched / donation.dietaryTags.length;
    dietCost = fitRatio >= 1 ? 0 : fitRatio > 0 ? 0.35 : 0.75;
  }

  return (
    weights.distance * distanceCost +
    weights.urgency * urgencyCost +
    weights.diet * dietCost
  );
}

/**
 * Spatial hash grid pruning matching Postgres PostGIS GiST k-NN semantics:
 * for each donation, inspects expanding grid neighborhoods to retain only the top-k
 * feasible nearby NGOs sorted by composite cost.
 */
export function pruneCandidatesKnn(
  donations: OptimizerDonation[],
  ngos: OptimizerNgo[],
  kNearest: number = 6,
  weights: CostWeights = DEFAULT_COST_WEIGHTS,
): {
  candidatesByDonation: CandidateEdge[][];
  totalCandidateEdges: number;
  fullCartesianEdges: number;
} {
  const k = Math.max(1, Math.floor(kNearest));
  const cellSizeDeg = 0.025; // ~2.7 km grid cells over Bengaluru
  const packKey = (latCell: number, lngCell: number): number =>
    (latCell + 4096) * 8192 + (lngCell + 4096);

  const grid = new Map<number, number[]>();
  let minLatCell = Infinity;
  let maxLatCell = -Infinity;
  let minLngCell = Infinity;
  let maxLngCell = -Infinity;

  for (let j = 0; j < ngos.length; j++) {
    const ngo = ngos[j]!;
    if (ngo.remainingCapacity <= 0) continue;
    const lc = Math.floor(ngo.lat / cellSizeDeg);
    const gc = Math.floor(ngo.lng / cellSizeDeg);
    if (lc < minLatCell) minLatCell = lc;
    if (lc > maxLatCell) maxLatCell = lc;
    if (gc < minLngCell) minLngCell = gc;
    if (gc > maxLngCell) maxLngCell = gc;

    const key = packKey(lc, gc);
    const bucket = grid.get(key);
    if (bucket) bucket.push(j);
    else grid.set(key, [j]);
  }

  const maxSpan =
    Number.isFinite(minLatCell)
      ? Math.max(maxLatCell - minLatCell, maxLngCell - minLngCell)
      : 0;
  const maxRing = Math.min(18, Math.max(4, maxSpan));

  const candidatesByDonation: CandidateEdge[][] = new Array(donations.length);
  let totalCandidateEdges = 0;

  for (let i = 0; i < donations.length; i++) {
    const don = donations[i]!;
    if (don.remainingServings <= 0 || grid.size === 0) {
      candidatesByDonation[i] = [];
      continue;
    }

    const dlc = Math.floor(don.lat / cellSizeDeg);
    const dgc = Math.floor(don.lng / cellSizeDeg);
    const collected: CandidateEdge[] = [];
    const targetPool = Math.max(k * 3, 12);

    for (let ring = 0; ring <= maxRing; ring++) {
      for (let dLat = -ring; dLat <= ring; dLat++) {
        for (let dLng = -ring; dLng <= ring; dLng++) {
          if (ring > 0 && Math.abs(dLat) !== ring && Math.abs(dLng) !== ring) {
            continue;
          }
          const cellNgos = grid.get(packKey(dlc + dLat, dgc + dLng));
          if (!cellNgos) continue;

          for (let m = 0; m < cellNgos.length; m++) {
            const ngoIdx = cellNgos[m]!;
            const ngo = ngos[ngoIdx]!;
            const distKm = haversineDistanceKm(don.lat, don.lng, ngo.lat, ngo.lng);
            const cost = computeEdgeCost(don, ngo, distKm, weights);
            if (cost === null) continue;

            const urgencyPriority = 1 - Math.min(1, Math.max(0, don.expiresInMinutes) / 360);
            const ngoPreferenceScore = 0.55 * urgencyPriority + 0.45 * (1 - cost);

            collected.push({
              donationIndex: i,
              ngoIndex: ngoIdx,
              distanceKm: distKm,
              cost,
              ngoPreferenceScore,
            });
          }
        }
      }
      if (collected.length >= targetPool && ring >= 1) break;
    }

    // Fallback linear scan only if spatial rings yielded fewer than k candidates
    if (collected.length < k && maxRing < maxSpan) {
      collected.length = 0;
      for (let j = 0; j < ngos.length; j++) {
        const ngo = ngos[j]!;
        const distKm = haversineDistanceKm(don.lat, don.lng, ngo.lat, ngo.lng);
        const cost = computeEdgeCost(don, ngo, distKm, weights);
        if (cost === null) continue;
        const urgencyPriority = 1 - Math.min(1, Math.max(0, don.expiresInMinutes) / 360);
        collected.push({
          donationIndex: i,
          ngoIndex: j,
          distanceKm: distKm,
          cost,
          ngoPreferenceScore: 0.55 * urgencyPriority + 0.45 * (1 - cost),
        });
      }
    }

    if (collected.length > 1) {
      collected.sort((a, b) => a.cost - b.cost || a.distanceKm - b.distanceKm);
    }
    const topK = collected.length > k ? collected.slice(0, k) : collected;
    candidatesByDonation[i] = topK;
    totalCandidateEdges += topK.length;
  }

  return {
    candidatesByDonation,
    totalCandidateEdges,
    fullCartesianEdges: donations.length * ngos.length,
  };
}

/**
 * Standard Gini coefficient in [0, 1] over NGO utilization ratios.
 * 0 = every NGO receives equal normalized fill ratio; closer to 1 = concentrated allocation.
 */
export function computeGiniCoefficient(values: number[]): number {
  const n = values.length;
  if (n <= 1) return 0;

  let sum = 0;
  for (let i = 0; i < n; i++) {
    sum += Math.max(0, values[i]!);
  }
  if (sum <= 0) return 0;

  const sorted = Float64Array.from(values, (v) => Math.max(0, v)).sort();
  let weightedSum = 0;
  for (let i = 0; i < n; i++) {
    weightedSum += (2 * (i + 1) - n - 1) * sorted[i]!;
  }
  const gini = weightedSum / (n * sum);
  return Math.max(0, Math.min(1, Math.round(gini * 1000) / 1000));
}

interface InternalAssignment {
  donationIndex: number;
  ngoIndex: number;
  servings: number;
  distanceKm: number;
  cost: number;
}

function finalizeResult(
  strategy: OptimizerStrategy,
  donations: OptimizerDonation[],
  ngos: OptimizerNgo[],
  assignments: InternalAssignment[],
  totalCandidateEdges: number,
  fullCartesianEdges: number,
  runtimeMs: number,
  candidatesByDonation: CandidateEdge[][],
  includeAllocations: boolean,
  includePrunedPreview: boolean,
): OptimizerResult {
  let servingsOffered = 0;
  for (let i = 0; i < donations.length; i++) {
    servingsOffered += donations[i]!.remainingServings;
  }

  const ngoUsed = new Float64Array(ngos.length);
  let servingsRescued = 0;
  let weightedDistanceSum = 0;
  let weightedCostSum = 0;

  for (let i = 0; i < assignments.length; i++) {
    const a = assignments[i]!;
    servingsRescued += a.servings;
    weightedDistanceSum += a.distanceKm * a.servings;
    weightedCostSum += a.cost * a.servings;
    ngoUsed[a.ngoIndex]! += a.servings;
  }

  const utilizations = new Array<number>(ngos.length);
  for (let j = 0; j < ngos.length; j++) {
    const cap = ngos[j]!.remainingCapacity;
    utilizations[j] = cap > 0 ? Math.min(1, ngoUsed[j]! / cap) : 0;
  }

  const servingsExpired = Math.max(0, servingsOffered - servingsRescued);
  const rescueRatePct =
    servingsOffered > 0
      ? Math.round((servingsRescued / servingsOffered) * 1000) / 10
      : 0;
  const avgDistanceKm =
    servingsRescued > 0
      ? Math.round((weightedDistanceSum / servingsRescued) * 100) / 100
      : 0;
  const weightedAvgCost =
    servingsRescued > 0
      ? Math.round((weightedCostSum / servingsRescued) * 1000) / 1000
      : 0;
  const giniFairness = computeGiniCoefficient(utilizations);
  const pruningRatioPct =
    fullCartesianEdges > 0
      ? Math.round((1 - totalCandidateEdges / fullCartesianEdges) * 1000) / 10
      : 0;

  const allocations: AllocationEdge[] = includeAllocations
    ? assignments.map((a) => ({
        donationId: donations[a.donationIndex]!.id,
        donorId: donations[a.donationIndex]!.donorId,
        ngoId: ngos[a.ngoIndex]!.id,
        servings: a.servings,
        distanceKm: a.distanceKm,
        cost: a.cost,
      }))
    : [];

  const prunedCandidates: OptimizerResult['prunedCandidates'] = [];
  if (includePrunedPreview) {
    for (let i = 0; i < candidatesByDonation.length; i++) {
      const list = candidatesByDonation[i]!;
      for (let m = 0; m < list.length; m++) {
        const edge = list[m]!;
        prunedCandidates.push({
          donationId: donations[edge.donationIndex]!.id,
          ngoId: ngos[edge.ngoIndex]!.id,
          distanceKm: edge.distanceKm,
          cost: edge.cost,
        });
      }
    }
  }

  return {
    metrics: {
      strategy,
      strategyLabel: STRATEGY_LABELS[strategy],
      runtimeMs: Math.round(runtimeMs * 100) / 100,
      servingsOffered,
      servingsRescued,
      servingsExpired,
      rescueRatePct,
      avgDistanceKm,
      weightedAvgCost,
      giniFairness,
      fairnessScorePct: Math.round((1 - giniFairness) * 1000) / 10,
      allocationsCount: assignments.length,
      candidateEdgesEvaluated: totalCandidateEdges,
      pruningRatioPct,
    },
    allocations,
    prunedCandidates,
  };
}

function solveGreedyInternal(
  donations: OptimizerDonation[],
  ngos: OptimizerNgo[],
  candidatesByDonation: CandidateEdge[][],
): InternalAssignment[] {
  const ngoRem = new Int32Array(ngos.length);
  for (let j = 0; j < ngos.length; j++) {
    ngoRem[j] = ngos[j]!.remainingCapacity;
  }

  const out: InternalAssignment[] = [];
  for (let i = 0; i < donations.length; i++) {
    let rem = donations[i]!.remainingServings;
    if (rem <= 0) continue;

    const cands = candidatesByDonation[i]!;
    for (let m = 0; m < cands.length && rem > 0; m++) {
      const edge = cands[m]!;
      const avail = ngoRem[edge.ngoIndex]!;
      if (avail <= 0) continue;

      const take = rem < avail ? rem : avail;
      ngoRem[edge.ngoIndex] = avail - take;
      rem -= take;
      out.push({
        donationIndex: i,
        ngoIndex: edge.ngoIndex,
        servings: take,
        distanceKm: edge.distanceKm,
        cost: edge.cost,
      });
    }
  }
  return out;
}

interface HeldProposal {
  donationIndex: number;
  servings: number;
  distanceKm: number;
  cost: number;
  ngoScore: number;
}

function solveGaleShapleyInternal(
  donations: OptimizerDonation[],
  ngos: OptimizerNgo[],
  candidatesByDonation: CandidateEdge[][],
): InternalAssignment[] {
  const donRem = new Int32Array(donations.length);
  const nextProposalIdx = new Int32Array(donations.length);
  const stack: number[] = [];

  for (let i = 0; i < donations.length; i++) {
    donRem[i] = donations[i]!.remainingServings;
    if (donRem[i]! > 0 && candidatesByDonation[i]!.length > 0) {
      stack.push(i);
    }
  }

  const ngoHeld: HeldProposal[][] = Array.from({ length: ngos.length }, () => []);
  const ngoHeldTotal = new Int32Array(ngos.length);

  // Bounded deferred-acceptance passes
  while (stack.length > 0) {
    const donIdx = stack.pop()!;
    let rem = donRem[donIdx]!;
    if (rem <= 0) continue;

    const cands = candidatesByDonation[donIdx]!;
    while (rem > 0 && nextProposalIdx[donIdx]! < cands.length) {
      const edge = cands[nextProposalIdx[donIdx]!]!;
      nextProposalIdx[donIdx]! += 1;

      const ngoIdx = edge.ngoIndex;
      const cap = ngos[ngoIdx]!.remainingCapacity;
      if (cap <= 0) continue;

      const proposeQty = Math.min(rem, cap);
      const held = ngoHeld[ngoIdx]!;
      held.push({
        donationIndex: donIdx,
        servings: proposeQty,
        distanceKm: edge.distanceKm,
        cost: edge.cost,
        ngoScore: edge.ngoPreferenceScore,
      });
      ngoHeldTotal[ngoIdx]! += proposeQty;
      rem -= proposeQty;
      donRem[donIdx] = rem;

      if (ngoHeldTotal[ngoIdx]! > cap) {
        // Keep highest-scored proposals first
        held.sort((a, b) => b.ngoScore - a.ngoScore || a.cost - b.cost);

        let kept = 0;
        let cutIdx = held.length;
        for (let k = 0; k < held.length; k++) {
          const item = held[k]!;
          if (kept >= cap) {
            cutIdx = k;
            break;
          }
          if (kept + item.servings <= cap) {
            kept += item.servings;
          } else {
            const allow = cap - kept;
            const rejectedExcess = item.servings - allow;
            item.servings = allow;
            kept = cap;
            donRem[item.donationIndex]! += rejectedExcess;
            if (
              nextProposalIdx[item.donationIndex]! <
              candidatesByDonation[item.donationIndex]!.length
            ) {
              stack.push(item.donationIndex);
            }
            cutIdx = k + 1;
            break;
          }
        }

        for (let k = cutIdx; k < held.length; k++) {
          const evicted = held[k]!;
          donRem[evicted.donationIndex]! += evicted.servings;
          if (
            nextProposalIdx[evicted.donationIndex]! <
            candidatesByDonation[evicted.donationIndex]!.length
          ) {
            stack.push(evicted.donationIndex);
          }
        }
        held.length = cutIdx;
        ngoHeldTotal[ngoIdx] = kept;
      }
    }
  }

  // Merge any repeat assignments between same donation & NGO and return clean list
  const out: InternalAssignment[] = [];
  for (let j = 0; j < ngoHeld.length; j++) {
    const held = ngoHeld[j]!;
    for (let k = 0; k < held.length; k++) {
      const h = held[k]!;
      if (h.servings > 0) {
        out.push({
          donationIndex: h.donationIndex,
          ngoIndex: j,
          servings: h.servings,
          distanceKm: h.distanceKm,
          cost: h.cost,
        });
      }
    }
  }
  return out;
}

/**
 * Compact forward-star Successive Shortest Augmenting Path Min-Cost Max-Flow solver
 * with piecewise-convex NGO capacity fairness penalty.
 */
function runSingleMcmfGraph(
  batchDonationIndices: number[],
  donations: OptimizerDonation[],
  ngos: OptimizerNgo[],
  ngoRem: Int32Array,
  candidatesByDonation: CandidateEdge[][],
): InternalAssignment[] {
  const D = batchDonationIndices.length;
  const N = ngos.length;
  if (D === 0 || N === 0) return [];

  const V = D + N + 2;
  const S = 0;
  const T = D + N + 1;

  // Count upper bound of directed half-edges:
  // D (S->don) + sum(cands) + 2*N (tier1 + tier2 ngo->T), each adds 2 half-edges
  let candEdgeCount = 0;
  for (let bi = 0; bi < D; bi++) {
    candEdgeCount += candidatesByDonation[batchDonationIndices[bi]!]!.length;
  }
  const maxHalfEdges = (D + candEdgeCount + 2 * N) * 2 + 8;

  const head = new Int32Array(V).fill(-1);
  const to = new Int32Array(maxHalfEdges);
  const cap = new Int32Array(maxHalfEdges);
  const cost = new Int32Array(maxHalfEdges);
  const next = new Int32Array(maxHalfEdges);
  let edgePtr = 0;

  const addEdge = (u: number, v: number, c: number, w: number): number => {
    const fwd = edgePtr++;
    to[fwd] = v;
    cap[fwd] = c;
    cost[fwd] = w;
    next[fwd] = head[u]!;
    head[u] = fwd;

    const rev = edgePtr++;
    to[rev] = u;
    cap[rev] = 0;
    cost[rev] = -w;
    next[rev] = head[v]!;
    head[v] = rev;
    return fwd;
  };

  interface GraphEdgeMeta {
    edgeIdx: number;
    donationIndex: number;
    ngoIndex: number;
    distanceKm: number;
    rawCost: number;
  }
  const candidateMeta: GraphEdgeMeta[] = [];

  for (let bi = 0; bi < D; bi++) {
    const donIdx = batchDonationIndices[bi]!;
    const don = donations[donIdx]!;
    const u = 1 + bi;
    if (don.remainingServings <= 0) continue;

    addEdge(S, u, don.remainingServings, 0);
    const cands = candidatesByDonation[donIdx]!;
    for (let m = 0; m < cands.length; m++) {
      const edge = cands[m]!;
      const remNgo = ngoRem[edge.ngoIndex]!;
      if (remNgo <= 0) continue;
      const v = 1 + D + edge.ngoIndex;
      const edgeCap = Math.min(don.remainingServings, remNgo);
      const edgeCost = Math.round(edge.cost * 1000);
      const fwdIdx = addEdge(u, v, edgeCap, edgeCost);
      candidateMeta.push({
        edgeIdx: fwdIdx,
        donationIndex: donIdx,
        ngoIndex: edge.ngoIndex,
        distanceKm: edge.distanceKm,
        rawCost: edge.cost,
      });
    }
  }

  // Two-tier piecewise capacity edges on NGO -> Sink (low cost up to 65% target fill, +55 above 65%)
  for (let j = 0; j < N; j++) {
    const rem = ngoRem[j]!;
    if (rem <= 0) continue;
    const origCap = ngos[j]!.remainingCapacity;
    const softTarget = Math.max(0, Math.round(origCap * 0.65) - (origCap - rem));
    const tier1 = Math.min(rem, softTarget);
    const tier2 = rem - tier1;
    const v = 1 + D + j;
    if (tier1 > 0) addEdge(v, T, tier1, 0);
    if (tier2 > 0) addEdge(v, T, tier2, 55);
  }

  // Johnson potentials initialized to 0 because all initial forward weights >= 0
  const pot = new Int32Array(V);
  const dist = new Int32Array(V);
  const parentEdge = new Int32Array(V);
  const parentNode = new Int32Array(V);

  // Compact binary min-heap
  const heapNode = new Int32Array(maxHalfEdges + V + 4);
  const heapDist = new Int32Array(maxHalfEdges + V + 4);

  while (true) {
    dist.fill(0x3f3f3f3f);
    dist[S] = 0;
    let heapSize = 0;

    const pushHeap = (node: number, d: number) => {
      let idx = heapSize++;
      while (idx > 0) {
        const p = (idx - 1) >> 1;
        if (heapDist[p]! <= d) break;
        heapDist[idx] = heapDist[p]!;
        heapNode[idx] = heapNode[p]!;
        idx = p;
      }
      heapNode[idx] = node;
      heapDist[idx] = d;
    };

    pushHeap(S, 0);

    while (heapSize > 0) {
      const u = heapNode[0]!;
      const d = heapDist[0]!;
      heapSize--;
      if (heapSize > 0) {
        const lastN = heapNode[heapSize]!;
        const lastD = heapDist[heapSize]!;
        let idx = 0;
        while (true) {
          let left = (idx << 1) + 1;
          if (left >= heapSize) break;
          const right = left + 1;
          if (right < heapSize && heapDist[right]! < heapDist[left]!) {
            left = right;
          }
          if (lastD <= heapDist[left]!) break;
          heapNode[idx] = heapNode[left]!;
          heapDist[idx] = heapDist[left]!;
          idx = left;
        }
        heapNode[idx] = lastN;
        heapDist[idx] = lastD;
      }

      if (d > dist[u]!) continue;

      for (let e = head[u]!; e !== -1; e = next[e]!) {
        if (cap[e]! <= 0) continue;
        const v = to[e]!;
        const rc = cost[e]! + pot[u]! - pot[v]!;
        const nd = d + rc;
        if (nd < dist[v]!) {
          dist[v] = nd;
          parentNode[v] = u;
          parentEdge[v] = e;
          pushHeap(v, nd);
        }
      }
    }

    if (dist[T]! >= 0x3f3f3f3f) break;

    for (let v = 0; v < V; v++) {
      if (dist[v]! < 0x3f3f3f3f) {
        pot[v]! += dist[v]!;
      }
    }

    let push = 0x3f3f3f3f;
    for (let v = T; v !== S; v = parentNode[v]!) {
      const c = cap[parentEdge[v]!]!;
      if (c < push) push = c;
    }
    for (let v = T; v !== S; v = parentNode[v]!) {
      const e = parentEdge[v]!;
      cap[e]! -= push;
      cap[e ^ 1]! += push;
    }
  }

  const out: InternalAssignment[] = [];
  for (let i = 0; i < candidateMeta.length; i++) {
    const meta = candidateMeta[i]!;
    const flowed = cap[meta.edgeIdx ^ 1]!;
    if (flowed > 0) {
      ngoRem[meta.ngoIndex]! -= flowed;
      out.push({
        donationIndex: meta.donationIndex,
        ngoIndex: meta.ngoIndex,
        servings: flowed,
        distanceKm: meta.distanceKm,
        cost: meta.rawCost,
      });
    }
  }
  return out;
}

function solveMinCostMaxFlowInternal(
  donations: OptimizerDonation[],
  ngos: OptimizerNgo[],
  candidatesByDonation: CandidateEdge[][],
): InternalAssignment[] {
  const ngoRem = new Int32Array(ngos.length);
  for (let j = 0; j < ngos.length; j++) {
    ngoRem[j] = ngos[j]!.remainingCapacity;
  }

  // Exact single-graph solve up to 2,500 donations; rolling urgency-sorted 1,000-donation batches at 10k-100k scale
  if (donations.length <= 2500) {
    const allIndices = Array.from({ length: donations.length }, (_, i) => i);
    return runSingleMcmfGraph(allIndices, donations, ngos, ngoRem, candidatesByDonation);
  }

  const orderedIndices = Array.from({ length: donations.length }, (_, i) => i).sort(
    (a, b) =>
      donations[a]!.expiresInMinutes - donations[b]!.expiresInMinutes || a - b,
  );
  const batchSize = 1000;
  const out: InternalAssignment[] = [];

  for (let start = 0; start < orderedIndices.length; start += batchSize) {
    const batch = orderedIndices.slice(start, start + batchSize);
    const batchAssignments = runSingleMcmfGraph(
      batch,
      donations,
      ngos,
      ngoRem,
      candidatesByDonation,
    );
    for (let k = 0; k < batchAssignments.length; k++) {
      out.push(batchAssignments[k]!);
    }
  }
  return out;
}

function nowMsHighRes(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

export function solveAllocationStrategy(
  strategy: OptimizerStrategy,
  donations: OptimizerDonation[],
  ngos: OptimizerNgo[],
  options: OptimizerOptions = {},
): OptimizerResult {
  const kNearest = options.kNearest ?? 6;
  const weights = options.weights ?? DEFAULT_COST_WEIGHTS;
  const includeAllocations = options.includeAllocations ?? donations.length <= 5000;
  const includePrunedPreview = options.includePrunedPreview ?? false;

  const t0 = nowMsHighRes();
  const { candidatesByDonation, totalCandidateEdges, fullCartesianEdges } =
    pruneCandidatesKnn(donations, ngos, kNearest, weights);

  const assignments =
    strategy === 'greedy'
      ? solveGreedyInternal(donations, ngos, candidatesByDonation)
      : strategy === 'gale_shapley'
        ? solveGaleShapleyInternal(donations, ngos, candidatesByDonation)
        : solveMinCostMaxFlowInternal(donations, ngos, candidatesByDonation);

  const elapsed = Math.max(0.01, nowMsHighRes() - t0);

  return finalizeResult(
    strategy,
    donations,
    ngos,
    assignments,
    totalCandidateEdges,
    fullCartesianEdges,
    elapsed,
    candidatesByDonation,
    includeAllocations,
    includePrunedPreview,
  );
}

/**
 * Evaluates all three allocation strategies on the exact same spatial k-NN pruned graph.
 */
export function runAllStrategies(
  donations: OptimizerDonation[],
  ngos: OptimizerNgo[],
  options: OptimizerOptions = {},
): Record<OptimizerStrategy, OptimizerResult> {
  const kNearest = options.kNearest ?? 6;
  const weights = options.weights ?? DEFAULT_COST_WEIGHTS;
  const includeAllocations = options.includeAllocations ?? donations.length <= 5000;
  const includePrunedPreview = options.includePrunedPreview ?? false;

  const tPrune0 = nowMsHighRes();
  const { candidatesByDonation, totalCandidateEdges, fullCartesianEdges } =
    pruneCandidatesKnn(donations, ngos, kNearest, weights);
  const pruneMs = nowMsHighRes() - tPrune0;

  const runOne = (strategy: OptimizerStrategy, withPreview: boolean): OptimizerResult => {
    const t0 = nowMsHighRes();
    const assignments =
      strategy === 'greedy'
        ? solveGreedyInternal(donations, ngos, candidatesByDonation)
        : strategy === 'gale_shapley'
          ? solveGaleShapleyInternal(donations, ngos, candidatesByDonation)
          : solveMinCostMaxFlowInternal(donations, ngos, candidatesByDonation);
    const solveMs = nowMsHighRes() - t0;

    return finalizeResult(
      strategy,
      donations,
      ngos,
      assignments,
      totalCandidateEdges,
      fullCartesianEdges,
      Math.max(0.01, pruneMs + solveMs),
      candidatesByDonation,
      includeAllocations,
      withPreview,
    );
  };

  return {
    greedy: runOne('greedy', includePrunedPreview),
    gale_shapley: runOne('gale_shapley', false),
    min_cost_max_flow: runOne('min_cost_max_flow', false),
  };
}
