import type {
  Allocation,
  CollectionVerificationChecklist,
  CreateAllocationInput,
  CreateDonationInput,
  Donation,
  DonationRecommendation,
  ImpactSnapshot,
  NotificationItem,
  Organization,
  Pickup,
  RegisterOrganizationInput,
  SchedulePickupInput,
  StatusEvent,
  UserProfile,
} from '@/types/domain';

export interface PlatformSnapshot {
  organizations: Organization[];
  donations: Donation[];
  allocations: Allocation[];
  pickups: Pickup[];
  statusEvents: StatusEvent[];
  notifications: NotificationItem[];
}

/**
 * Service boundary designed for clean replacement by Supabase (Postgres/Auth/Realtime)
 * and FastAPI Intelligence adapters without rewriting presentation components.
 */
export interface PlatformServiceContract {
  loadSnapshot(): Promise<PlatformSnapshot>;
  registerOrganization(input: RegisterOrganizationInput): Promise<{
    organization: Organization;
    profile: UserProfile;
  }>;
  createDonation(input: CreateDonationInput): Promise<{
    donation: Donation;
    events: StatusEvent[];
    notification?: NotificationItem;
  }>;
  reviewFlaggedDonation(params: {
    donationId: string;
    decision: 'approve_to_available' | 'mark_ineligible';
    reviewerName: string;
    notes: string;
  }): Promise<{ donation: Donation; event: StatusEvent }>;
  cancelDonation(donationId: string, reason: string): Promise<{ donation: Donation; event: StatusEvent }>;
  getRecommendationsForNgo(ngoId: string): Promise<DonationRecommendation[]>;
  reserveAllocation(input: CreateAllocationInput): Promise<{
    allocation: Allocation;
    donation: Donation;
    event: StatusEvent;
    notification: NotificationItem;
  }>;
  schedulePickup(input: SchedulePickupInput): Promise<{
    pickup: Pickup;
    allocation: Allocation;
    donation: Donation;
    event: StatusEvent;
  }>;
  completeCollection(
    pickupId: string,
    checklist: CollectionVerificationChecklist,
  ): Promise<{
    pickup: Pickup;
    allocation: Allocation;
    donation: Donation;
    event: StatusEvent;
  }>;
  markPickupUnsuccessful(
    pickupId: string,
    reason: string,
  ): Promise<{
    pickup: Pickup;
    allocation: Allocation;
    donation: Donation;
    event: StatusEvent;
  }>;
  recordDistribution(
    allocationId: string,
    distributedServings: number,
    notes: string,
  ): Promise<{
    pickup?: Pickup;
    allocation: Allocation;
    donation: Donation;
    event: StatusEvent;
  }>;
  completeAllocation(allocationId: string): Promise<{
    pickup?: Pickup;
    allocation: Allocation;
    donation: Donation;
    event: StatusEvent;
  }>;
  sweepExpiredDonations(nowMs?: number): Promise<{ expiredIds: string[] }>;
  computeImpactSnapshot(snapshot: PlatformSnapshot): ImpactSnapshot;
}
