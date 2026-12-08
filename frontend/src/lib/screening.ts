import type {
  CreateDonationInput,
  ScreeningAssessment,
  ScreeningOutcome,
  ScreeningRuleResult,
} from '@/types/domain';
import { STORAGE_LABELS } from './format';

export const SCREENING_SAFETY_DISCLAIMER =
  'Simulated preliminary screening under configured threshold rules only. Software screening does not guarantee food safety; qualified human inspection is required prior to collection and distribution.';

interface StorageWindowThreshold {
  eligibleMaxHours: number;
  reviewMaxHours: number;
}

export const STORAGE_AGE_THRESHOLDS: Record<CreateDonationInput['storageCondition'], StorageWindowThreshold> = {
  hot_held_above_60c: { eligibleMaxHours: 2.5, reviewMaxHours: 4.0 },
  refrigerated_below_5c: { eligibleMaxHours: 18, reviewMaxHours: 24 },
  ambient_dry: { eligibleMaxHours: 12, reviewMaxHours: 36 },
  frozen_below_minus18c: { eligibleMaxHours: 72, reviewMaxHours: 120 },
};

/**
 * Deterministic preliminary screening rule evaluator.
 * Kept distinct from ML recommendations and human safety sign-off.
 */
export function evaluatePreliminaryScreening(
  input: Pick<
    CreateDonationInput,
    | 'category'
    | 'storageCondition'
    | 'preparedAt'
    | 'pickupWindowStart'
    | 'pickupWindowEnd'
    | 'expiresAt'
    | 'totalServings'
    | 'handlingNotes'
    | 'allergens'
  >,
  nowMs: number = Date.now(),
  assessmentId: string = `scr-${nowMs}`,
): ScreeningAssessment {
  const rules: ScreeningRuleResult[] = [];
  const preparedMs = new Date(input.preparedAt).getTime();
  const expiresMs = new Date(input.expiresAt).getTime();
  const pickupStartMs = new Date(input.pickupWindowStart).getTime();
  const pickupEndMs = new Date(input.pickupWindowEnd).getTime();

  const ageHours = Math.max(0, (nowMs - preparedMs) / 3_600_000);
  const remainingMinutes = (expiresMs - nowMs) / 60_000;
  const pickupWindowMinutes = (pickupEndMs - pickupStartMs) / 60_000;

  // Rule 1: Storage & Category compatibility
  if (
    (input.category === 'cooked_meals' || input.category === 'dairy_chilled') &&
    input.storageCondition === 'ambient_dry'
  ) {
    rules.push({
      ruleId: 'storage_category_match',
      label: 'Storage & category alignment',
      status: 'fail',
      detail: `${input.category === 'cooked_meals' ? 'Cooked meals' : 'Chilled dairy'} cannot be held under ambient dry storage under configured baseline criteria.`,
    });
  } else {
    rules.push({
      ruleId: 'storage_category_match',
      label: 'Storage & category alignment',
      status: 'pass',
      detail: `${STORAGE_LABELS[input.storageCondition]} aligns with baseline category expectations.`,
    });
  }

  // Rule 2: Preparation age vs storage threshold
  const threshold = STORAGE_AGE_THRESHOLDS[input.storageCondition];
  if (Number.isNaN(preparedMs)) {
    rules.push({
      ruleId: 'preparation_age',
      label: 'Elapsed holding time',
      status: 'fail',
      detail: 'Preparation timestamp is invalid.',
    });
  } else if (ageHours > threshold.reviewMaxHours) {
    rules.push({
      ruleId: 'preparation_age',
      label: 'Elapsed holding time',
      status: 'fail',
      detail: `Prepared ${ageHours.toFixed(1)}h ago, exceeding the ${threshold.reviewMaxHours}h ceiling for ${STORAGE_LABELS[input.storageCondition]}.`,
    });
  } else if (ageHours > threshold.eligibleMaxHours) {
    rules.push({
      ruleId: 'preparation_age',
      label: 'Elapsed holding time',
      status: 'warn',
      detail: `Prepared ${ageHours.toFixed(1)}h ago (between ${threshold.eligibleMaxHours}h and ${threshold.reviewMaxHours}h). Requires coordinator review.`,
    });
  } else {
    rules.push({
      ruleId: 'preparation_age',
      label: 'Elapsed holding time',
      status: 'pass',
      detail: `Prepared ${ageHours.toFixed(1)}h ago, within the ${threshold.eligibleMaxHours}h baseline window.`,
    });
  }

  // Rule 3: Remaining collection & distribution window
  if (Number.isNaN(expiresMs) || remainingMinutes <= 20) {
    rules.push({
      ruleId: 'collection_lead_time',
      label: 'Remaining collection window',
      status: 'fail',
      detail:
        remainingMinutes <= 0
          ? 'Collection deadline has already passed.'
          : `Only ${Math.max(0, Math.round(remainingMinutes))} min remain before expiry; insufficient transit lead time.`,
    });
  } else if (remainingMinutes < 60 || pickupWindowMinutes < 30) {
    rules.push({
      ruleId: 'collection_lead_time',
      label: 'Remaining collection window',
      status: 'warn',
      detail: `${Math.round(remainingMinutes)} min remain before expiry. Tight window requires manual dispatch confirmation.`,
    });
  } else {
    rules.push({
      ruleId: 'collection_lead_time',
      label: 'Remaining collection window',
      status: 'pass',
      detail: `${Math.round(remainingMinutes)} min remaining before collection deadline.`,
    });
  }

  // Rule 4: Handling & allergen disclosure completeness
  const hasHandlingNotes = input.handlingNotes.trim().length >= 12;
  if (!hasHandlingNotes) {
    rules.push({
      ruleId: 'disclosure_completeness',
      label: 'Handling & packaging disclosure',
      status: 'warn',
      detail: 'Handling notes are brief; a coordinator should confirm container sealing and reheating instructions.',
    });
  } else {
    rules.push({
      ruleId: 'disclosure_completeness',
      label: 'Handling & packaging disclosure',
      status: 'pass',
      detail: `${input.allergens.length > 0 ? `${input.allergens.length} allergen group(s) declared` : 'No common allergens declared'}; handling instructions provided.`,
    });
  }

  const hasFail = rules.some((r) => r.status === 'fail');
  const hasWarn = rules.some((r) => r.status === 'warn');

  let outcome: ScreeningOutcome = 'eligible_for_consideration';
  let summary = 'Eligible for redistribution consideration under configured preliminary screening rules.';

  if (hasFail) {
    outcome = 'ineligible';
    summary = 'Marked ineligible under configured preliminary screening criteria.';
  } else if (hasWarn) {
    outcome = 'requires_review';
    summary = 'Flagged for coordinator review before release to NGO feed.';
  }

  return {
    id: assessmentId,
    evaluatedAt: new Date(nowMs).toISOString(),
    outcome,
    summary,
    rules,
    disclaimer: SCREENING_SAFETY_DISCLAIMER,
  };
}
