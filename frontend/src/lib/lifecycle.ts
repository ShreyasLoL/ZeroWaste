import type {
  Allocation,
  AllocationStatus,
  Donation,
  DonationStatus,
  Organization,
} from '@/types/domain';

export const DONATION_TRANSITIONS: Record<DonationStatus, DonationStatus[]> = {
  created: ['screening'],
  screening: ['available', 'requires_review', 'ineligible'],
  requires_review: ['available', 'ineligible', 'cancelled'],
  available: ['matched', 'allocated', 'expired', 'cancelled'],
  matched: ['allocated', 'available', 'expired', 'cancelled'],
  allocated: ['pickup_scheduled', 'available', 'expired', 'cancelled'],
  pickup_scheduled: ['collected', 'pickup_unsuccessful', 'allocated', 'cancelled'],
  collected: ['distributed', 'completed'],
  distributed: ['completed'],
  completed: [],
  cancelled: [],
  expired: [],
  ineligible: [],
  pickup_unsuccessful: ['available', 'cancelled', 'expired'],
};

export const ALLOCATION_TRANSITIONS: Record<AllocationStatus, AllocationStatus[]> = {
  reserved: ['pickup_scheduled', 'cancelled'],
  pickup_scheduled: ['collected', 'pickup_unsuccessful', 'cancelled'],
  collected: ['distributed', 'completed'],
  distributed: ['completed'],
  completed: [],
  cancelled: [],
  pickup_unsuccessful: ['pickup_scheduled', 'cancelled'],
};

export const PRIMARY_LIFECYCLE_STAGES: Array<{
  status: DonationStatus;
  label: string;
  actor: string;
  summary: string;
  backendOwner: string;
}> = [
  {
    status: 'created',
    label: 'Donation created',
    actor: 'Donor institution',
    summary: 'Surplus quantity, prep timestamp, storage mode, allergens, and pickup window submitted.',
    backendOwner: 'Intake record',
  },
  {
    status: 'screening',
    label: 'Preliminary screening',
    actor: 'Configured rule engine',
    summary: 'Deterministic threshold check flags listing as eligible for consideration, requires review, or ineligible.',
    backendOwner: 'Safety rule engine',
  },
  {
    status: 'available',
    label: 'Available for redistribution',
    actor: 'Platform feed',
    summary: 'Eligible listings enter the real-time NGO discovery feed with remaining servings tracked.',
    backendOwner: 'Live NGO discovery feed',
  },
  {
    status: 'matched',
    label: 'Matching & recommendation',
    actor: 'Matching engine',
    summary: 'Nearby NGOs receive explainable compatibility rankings factoring distance, time, capacity, and diet.',
    backendOwner: 'Compatibility scoring',
  },
  {
    status: 'allocated',
    label: 'Allocation or reservation',
    actor: 'Recipient NGO',
    summary: 'One or more NGOs reserve bounded servings; donation remainingServings decrements atomically.',
    backendOwner: 'Atomic capacity reservation',
  },
  {
    status: 'pickup_scheduled',
    label: 'Pickup scheduled',
    actor: 'NGO logistics',
    summary: 'Courier, insulated transport mode, and pickup slot confirmed within the donor window.',
    backendOwner: 'Pickup dispatch schedule',
  },
  {
    status: 'collected',
    label: 'Food collected',
    actor: 'Courier & donor',
    summary: 'Physical handoff completed only after human thermal, packaging, and allergen label verification.',
    backendOwner: 'Handoff verification log',
  },
  {
    status: 'distributed',
    label: 'Food distributed',
    actor: 'Recipient NGO',
    summary: 'Collected servings reach community dining, pantry, or shelter service.',
    backendOwner: 'Distribution confirmation',
  },
  {
    status: 'completed',
    label: 'Completed',
    actor: 'System ledger',
    summary: 'All allocated servings accounted for and aggregated into verified session metrics.',
    backendOwner: 'Impact ledger summary',
  },
];

export const EXCEPTIONAL_LIFECYCLE_STATES: Array<{
  status: DonationStatus;
  label: string;
  summary: string;
}> = [
  {
    status: 'requires_review',
    label: 'Requires review',
    summary: 'Borderline holding duration, tight window, or incomplete disclosure paused for manual safety sign-off.',
  },
  {
    status: 'ineligible',
    label: 'Ineligible',
    summary: 'Failed baseline storage or holding-age rules; blocked from entering the NGO feed.',
  },
  {
    status: 'expired',
    label: 'Expired',
    summary: 'Collection deadline elapsed before pickup; listing automatically withdrawn from active allocation.',
  },
  {
    status: 'pickup_unsuccessful',
    label: 'Pickup unsuccessful',
    summary: 'Scheduled courier handoff could not be completed (no-show, temperature variance, or access issue).',
  },
  {
    status: 'cancelled',
    label: 'Cancelled',
    summary: 'Withdrawn by the donor or reviewer prior to collection.',
  },
];

export function canTransitionDonation(from: DonationStatus, to: DonationStatus): boolean {
  return DONATION_TRANSITIONS[from].includes(to);
}

export function canTransitionAllocation(from: AllocationStatus, to: AllocationStatus): boolean {
  return ALLOCATION_TRANSITIONS[from].includes(to);
}

export function computeNgoUsedServings(ngoId: string, allocations: Allocation[]): number {
  return allocations
    .filter(
      (a) =>
        a.ngoId === ngoId &&
        a.status !== 'cancelled' &&
        a.status !== 'pickup_unsuccessful',
    )
    .reduce((sum, a) => sum + a.allocatedServings, 0);
}

export function validateAllocationRequest(
  donation: Donation,
  ngo: Organization,
  requestedServings: number,
  allAllocations: Allocation[],
  nowMs: number = Date.now(),
): { valid: boolean; error?: string } {
  if (!Number.isInteger(requestedServings) || requestedServings <= 0) {
    return { valid: false, error: 'Enter a whole number of servings greater than zero.' };
  }

  if (donation.screening.outcome !== 'eligible_for_consideration') {
    return {
      valid: false,
      error: 'Only listings marked eligible for consideration can be allocated.',
    };
  }

  if (
    donation.status !== 'available' &&
    donation.status !== 'matched' &&
    donation.status !== 'allocated' &&
    donation.status !== 'pickup_scheduled'
  ) {
    return {
      valid: false,
      error: `Cannot reserve from a donation in "${donation.status}" state.`,
    };
  }

  if (new Date(donation.expiresAt).getTime() <= nowMs) {
    return { valid: false, error: 'This donation collection window has already elapsed.' };
  }

  if (requestedServings > donation.remainingServings) {
    return {
      valid: false,
      error: `Only ${donation.remainingServings} unallocated servings remain on this donation.`,
    };
  }

  const maxCap = ngo.dailyCapacityServings ?? 0;
  const used = computeNgoUsedServings(ngo.id, allAllocations);
  const remainingCap = Math.max(0, maxCap - used);
  if (requestedServings > remainingCap) {
    return {
      valid: false,
      error: `Exceeds ${ngo.name}'s remaining daily capacity (${remainingCap} servings available).`,
    };
  }

  return { valid: true };
}

/**
 * Derives aggregate donation status from its child allocations so that
 * a single NGO expressing interest or reserving a partial share never
 * falsely marks an entire multi-recipient donation as collected or completed.
 */
export function deriveDonationStatusFromAllocations(
  donation: Donation,
  donationAllocations: Allocation[],
): DonationStatus {
  if (
    donation.status === 'cancelled' ||
    donation.status === 'expired' ||
    donation.status === 'ineligible' ||
    donation.status === 'requires_review'
  ) {
    return donation.status;
  }

  const active = donationAllocations.filter((a) => a.status !== 'cancelled');
  if (active.length === 0) {
    return 'available';
  }

  const unsuccessfulOnly = active.every((a) => a.status === 'pickup_unsuccessful');
  if (unsuccessfulOnly && donation.remainingServings === 0) {
    return 'pickup_unsuccessful';
  }

  const live = active.filter((a) => a.status !== 'pickup_unsuccessful');
  if (live.length === 0) {
    return 'available';
  }

  if (donation.remainingServings === 0 && live.every((a) => a.status === 'completed')) {
    return 'completed';
  }
  if (donation.remainingServings === 0 && live.every((a) => a.status === 'distributed' || a.status === 'completed')) {
    return 'distributed';
  }
  if (donation.remainingServings === 0 && live.every((a) => a.status === 'collected' || a.status === 'distributed' || a.status === 'completed')) {
    return 'collected';
  }
  if (live.some((a) => a.status === 'pickup_scheduled')) {
    return 'pickup_scheduled';
  }
  return 'allocated';
}

export type DisplayStageKey =
  | 'posted'
  | 'claimed'
  | 'picked_up'
  | 'delivered'
  | 'cancelled'
  | 'expired';

export interface DisplayStageMeta {
  key: DisplayStageKey;
  label: string;
  needsReview?: boolean;
  stepIndex: number; // 0..3 for main track, -1 for terminal cancelled/expired
}

export const DISPLAY_STAGE_STEPS: Array<{ key: DisplayStageKey; label: string }> = [
  { key: 'posted', label: 'Posted' },
  { key: 'claimed', label: 'Claimed' },
  { key: 'picked_up', label: 'Picked up' },
  { key: 'delivered', label: 'Delivered' },
];

export function mapDonationStatusToDisplay(status: DonationStatus): DisplayStageMeta {
  switch (status) {
    case 'created':
    case 'screening':
    case 'available':
      return { key: 'posted', label: 'Posted', stepIndex: 0 };
    case 'requires_review':
      return { key: 'posted', label: 'Posted', needsReview: true, stepIndex: 0 };
    case 'matched':
    case 'allocated':
    case 'pickup_scheduled':
      return { key: 'claimed', label: 'Claimed', stepIndex: 1 };
    case 'collected':
      return { key: 'picked_up', label: 'Picked up', stepIndex: 2 };
    case 'distributed':
    case 'completed':
      return { key: 'delivered', label: 'Delivered', stepIndex: 3 };
    case 'expired':
      return { key: 'expired', label: 'Expired', stepIndex: -1 };
    case 'cancelled':
    case 'ineligible':
    case 'pickup_unsuccessful':
      return { key: 'cancelled', label: 'Cancelled', stepIndex: -1 };
  }
}

export function mapAllocationStatusToDisplay(status: AllocationStatus): DisplayStageMeta {
  switch (status) {
    case 'reserved':
    case 'pickup_scheduled':
      return { key: 'claimed', label: 'Claimed', stepIndex: 1 };
    case 'collected':
      return { key: 'picked_up', label: 'Picked up', stepIndex: 2 };
    case 'distributed':
    case 'completed':
      return { key: 'delivered', label: 'Delivered', stepIndex: 3 };
    case 'cancelled':
    case 'pickup_unsuccessful':
      return { key: 'cancelled', label: 'Cancelled', stepIndex: -1 };
  }
}
