import type {
  Allocation,
  Donation,
  DonationRecommendation,
  Organization,
  RecommendationFactor,
} from '@/types/domain';
import { computeNgoUsedServings } from './lifecycle';

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const a =
    sinLat * sinLat +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * sinLng * sinLng;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.max(0.1, Math.round(earthRadiusKm * c * 10) / 10);
}

function schematicDistanceKm(a: Organization, b: Organization): number {
  const dx = a.schematicPoint.x - b.schematicPoint.x;
  const dy = a.schematicPoint.y - b.schematicPoint.y;
  // Schematic corridor scale: ~0.11 km per normalized unit
  const dist = Math.hypot(dx, dy) * 0.11;
  return Math.max(0.6, Math.round(dist * 10) / 10);
}

function strengthFromScore(score: number): RecommendationFactor['strength'] {
  if (score >= 75) return 'strong';
  if (score >= 45) return 'moderate';
  return 'constraint';
}

/**
 * Deterministic, explainable compatibility evaluation.
 * Computes 7 concrete operational factors from actual donation & NGO attributes.
 * Designed to be replaced by FastAPI `/v1/matching/recommend` outputs.
 */
export function evaluateRecommendation(
  ngo: Organization,
  donation: Donation,
  donor: Organization | undefined,
  allAllocations: Allocation[],
  nowMs: number = Date.now(),
): DonationRecommendation {
  const hasRealCoords =
    typeof donor?.lat === 'number' &&
    typeof donor?.lng === 'number' &&
    typeof ngo.lat === 'number' &&
    typeof ngo.lng === 'number';
  const distanceKm = hasRealCoords
    ? haversineDistanceKm(donor!.lat!, donor!.lng!, ngo.lat!, ngo.lng!)
    : donor
      ? schematicDistanceKm(donor, ngo)
      : 3.2;
  const transitMins = Math.max(8, Math.round(distanceKm * 4.5 + 5));

  // 1. Distance
  const distanceScore = Math.max(15, Math.min(100, Math.round(100 - distanceKm * 9.5)));

  // 2. NGO Remaining Capacity
  const maxCap = ngo.dailyCapacityServings ?? 100;
  const usedCap = computeNgoUsedServings(ngo.id, allAllocations);
  const remainingCap = Math.max(0, maxCap - usedCap);
  const capacityRatio = remainingCap === 0 ? 0 : Math.min(1, remainingCap / Math.max(1, donation.remainingServings));
  const capacityScore = Math.round(capacityRatio * 100);

  // 3. Servings Fit
  const idealShare = Math.min(donation.remainingServings, remainingCap);
  const servingsFitScore =
    remainingCap === 0
      ? 10
      : idealShare >= donation.remainingServings
        ? 95
        : idealShare >= 25
          ? 78
          : 55;

  // 4. Time Urgency (shorter viable window gets priority if pickup is feasible)
  const minsRemaining = Math.max(0, (new Date(donation.expiresAt).getTime() - nowMs) / 60_000);
  let urgencyScore = 60;
  let urgencyExplanation = `${Math.round(minsRemaining)} min remain before collection deadline.`;
  if (minsRemaining <= transitMins + 25) {
    urgencyScore = 30;
    urgencyExplanation = `Tight lead time (${Math.round(minsRemaining)} min left vs ~${transitMins} min transit).`;
  } else if (minsRemaining <= 150) {
    urgencyScore = 96;
    urgencyExplanation = `High priority: ${Math.round(minsRemaining)} min remaining with feasible ${transitMins} min transit.`;
  } else if (minsRemaining <= 300) {
    urgencyScore = 82;
    urgencyExplanation = `Active window (${Math.round(minsRemaining / 60 * 10) / 10}h remaining) fits scheduled dispatch.`;
  }

  // 5. Demand & Category Alignment
  const acceptsCategory = ngo.acceptedCategories?.includes(donation.category) ?? true;
  const needsColdChain =
    donation.storageCondition === 'refrigerated_below_5c' ||
    donation.storageCondition === 'frozen_below_minus18c';
  const coldChainOk = !needsColdChain || Boolean(ngo.hasColdChainTransport);
  const demandScore = acceptsCategory && coldChainOk ? 92 : acceptsCategory ? 62 : 25;

  // 6. Dietary & Allergen Compatibility
  const avoidedOverlap = (ngo.avoidedAllergens ?? []).filter((a) => donation.allergens.includes(a));
  const dietaryMatches = (ngo.dietaryCapabilities ?? []).filter((t) => donation.dietaryTags.includes(t));
  let dietaryScore = 78;
  if (avoidedOverlap.length > 0) {
    dietaryScore = 25;
  } else if (dietaryMatches.length > 0) {
    dietaryScore = 96;
  }

  // 7. Pickup Availability Overlap (minute-accurate across same-day and multi-day spans)
  const pStartDate = new Date(donation.pickupWindowStart);
  const pEndDate = new Date(donation.pickupWindowEnd);
  const ngoStartMins = (ngo.operatingStartHour ?? 7) * 60;
  const ngoEndMins = (ngo.operatingEndHour ?? 22) * 60;
  const spanHours = (pEndDate.getTime() - pStartDate.getTime()) / 3_600_000;
  let overlapsWindow = false;
  if (!Number.isNaN(pStartDate.getTime()) && !Number.isNaN(pEndDate.getTime())) {
    if (spanHours >= 24) {
      overlapsWindow = true;
    } else {
      const pStartMins = pStartDate.getHours() * 60 + pStartDate.getMinutes();
      const pEndMins = pEndDate.getHours() * 60 + pEndDate.getMinutes();
      if (pEndMins >= pStartMins) {
        overlapsWindow = pEndMins >= ngoStartMins && pStartMins <= ngoEndMins;
      } else {
        // Window wraps past midnight
        overlapsWindow = pStartMins <= ngoEndMins || pEndMins >= ngoStartMins;
      }
    }
  }
  const availabilityScore = overlapsWindow ? 90 : 35;

  const factors: RecommendationFactor[] = [
    {
      key: 'distance',
      label: 'Distance & transit',
      score: distanceScore,
      weight: 0.22,
      strength: strengthFromScore(distanceScore),
      explanation: hasRealCoords
        ? `~${distanceKm.toFixed(1)} km away (~${transitMins} min courier transit).`
        : `~${distanceKm.toFixed(1)} km estimated distance (~${transitMins} min courier transit).`,
    },
    {
      key: 'time_urgency',
      label: 'Remaining collection window',
      score: urgencyScore,
      weight: 0.18,
      strength: strengthFromScore(urgencyScore),
      explanation: urgencyExplanation,
    },
    {
      key: 'collection_capacity',
      label: 'NGO collection capacity',
      score: capacityScore,
      weight: 0.16,
      strength: strengthFromScore(capacityScore),
      explanation: `${remainingCap} of ${maxCap} daily servings capacity still open.`,
    },
    {
      key: 'servings_fit',
      label: 'Available servings fit',
      score: servingsFitScore,
      weight: 0.14,
      strength: strengthFromScore(servingsFitScore),
      explanation: `${donation.remainingServings} unallocated servings available (suggested allocation: ${idealShare}).`,
    },
    {
      key: 'demand_alignment',
      label: 'Category & cold-chain demand',
      score: demandScore,
      weight: 0.12,
      strength: strengthFromScore(demandScore),
      explanation:
        acceptsCategory && coldChainOk
          ? 'Matches NGO category intake and transport thermal capability.'
          : !coldChainOk
            ? 'Requires thermal/cold-chain containers during transport.'
            : 'Category outside primary NGO intake list.',
    },
    {
      key: 'dietary_compatibility',
      label: 'Dietary & allergen fit',
      score: dietaryScore,
      weight: 0.10,
      strength: strengthFromScore(dietaryScore),
      explanation:
        avoidedOverlap.length > 0
          ? `Contains flagged allergen(s): ${avoidedOverlap.join(', ')}.`
          : dietaryMatches.length > 0
            ? `Matches ${dietaryMatches.join(', ')} kitchen profile.`
            : 'Compatible with general distribution requirements.',
    },
    {
      key: 'pickup_availability',
      label: 'Pickup window overlap',
      score: availabilityScore,
      weight: 0.08,
      strength: strengthFromScore(availabilityScore),
      explanation: overlapsWindow
        ? `Overlaps ${ngo.operatingWindowLabel ?? 'operating hours'}.`
        : `Pickup window falls near boundary of ${ngo.operatingWindowLabel ?? 'operating hours'}.`,
    },
  ];

  const compatibilityIndex = Math.round(
    factors.reduce((sum, f) => sum + f.score * f.weight, 0),
  );

  const topTwo = [...factors].sort((a, b) => b.score - a.score).slice(0, 2);
  const summaryReason = `${topTwo[0]?.label ?? 'Proximity'} & ${topTwo[1]?.label.toLowerCase() ?? 'capacity'} align well (${distanceKm.toFixed(1)} km, ${Math.round(minsRemaining)}m left).`;

  return {
    donationId: donation.id,
    ngoId: ngo.id,
    compatibilityIndex,
    schematicDistanceKm: distanceKm,
    estimatedTransitMinutes: transitMins,
    recommendedServings: Math.max(0, idealShare),
    methodology: 'deterministic_weighted_heuristic_demo',
    factors,
    summaryReason,
    avoidedAllergenMatches: avoidedOverlap,
  };
}

export function computeRecommendationsForNgo(
  ngo: Organization,
  donations: Donation[],
  organizations: Organization[],
  allocations: Allocation[],
  nowMs: number = Date.now(),
): DonationRecommendation[] {
  const orgMap = new Map(organizations.map((o) => [o.id, o]));
  return donations
    .filter(
      (d) =>
        d.remainingServings > 0 &&
        d.screening.outcome === 'eligible_for_consideration' &&
        (d.status === 'available' ||
          d.status === 'matched' ||
          d.status === 'allocated' ||
          d.status === 'pickup_scheduled') &&
        new Date(d.expiresAt).getTime() > nowMs,
    )
    .map((d) => evaluateRecommendation(ngo, d, orgMap.get(d.donorId), allocations, nowMs))
    .sort((a, b) => b.compatibilityIndex - a.compatibilityIndex);
}
