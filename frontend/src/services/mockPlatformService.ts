import {
  canTransitionAllocation,
  deriveDonationStatusFromAllocations,
  validateAllocationRequest,
} from '@/lib/lifecycle';
import { computeRecommendationsForNgo } from '@/lib/matching';
import { evaluatePreliminaryScreening } from '@/lib/screening';
import { createSeedSnapshot } from '@/mocks/seedData';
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
import type { PlatformServiceContract, PlatformSnapshot } from './contracts';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

/**
 * In-memory / localStorage-backed mock service executing real deterministic
 * screening, allocation guardrails, and lifecycle transitions.
 */
export class MockPlatformService implements PlatformServiceContract {
  private state: PlatformSnapshot;

  constructor(initialState?: PlatformSnapshot) {
    this.state = initialState ?? createSeedSnapshot();
  }

  public getState(): PlatformSnapshot {
    return this.state;
  }

  public setState(next: PlatformSnapshot): void {
    this.state = next;
  }

  async loadSnapshot(): Promise<PlatformSnapshot> {
    return this.state;
  }

  async registerOrganization(input: RegisterOrganizationInput): Promise<{
    organization: Organization;
    profile: UserProfile;
  }> {
    if (!input.name.trim() || !input.addressLabel.trim() || !input.contactName.trim() || !input.contactPhone.trim()) {
      throw new Error('Organization name, address, contact name, and phone number are required.');
    }
    if (!Number.isFinite(input.lat) || !Number.isFinite(input.lng) || input.lat < -90 || input.lat > 90 || input.lng < -180 || input.lng > 180) {
      throw new Error('Valid map coordinates are required.');
    }
    if (input.role === 'ngo') {
      if (!Number.isInteger(input.dailyCapacityServings) || (input.dailyCapacityServings ?? 0) <= 0) {
        throw new Error('Daily serving capacity must be a positive whole number for NGOs.');
      }
      const start = input.operatingStartHour;
      const end = input.operatingEndHour;
      if (start === undefined || end === undefined || start < 0 || start > 23 || end < 0 || end > 23 || end <= start) {
        throw new Error('NGO operating hours must have a valid start and later closing hour.');
      }
    }

    const orgId = makeId(input.role);
    const baseSchematicX =
      input.role === 'donor'
        ? Math.max(12, Math.min(30, 18 + (input.lng - 77.5946) * 85))
        : Math.max(70, Math.min(88, 78 + (input.lng - 77.5946) * 85));
    const baseSchematicY = Math.max(14, Math.min(86, 50 - (input.lat - 12.9716) * 420));

    const startH = input.operatingStartHour ?? 8;
    const endH = input.operatingEndHour ?? 20;
    const pad2 = (n: number) => String(n).padStart(2, '0');

    const organization: Organization = {
      id: orgId,
      name: input.name.trim(),
      role: input.role,
      institutionType: input.institutionType.trim() || (input.role === 'donor' ? 'Restaurant' : 'NGO / Shelter'),
      neighborhood: input.neighborhood.trim() || 'Bengaluru',
      addressLabel: input.addressLabel.trim(),
      contactName: input.contactName.trim(),
      contactPhone: input.contactPhone.trim(),
      lat: input.lat,
      lng: input.lng,
      schematicPoint: { x: baseSchematicX, y: baseSchematicY },
      ...(input.role === 'ngo'
        ? {
            dailyCapacityServings: input.dailyCapacityServings,
            acceptedCategories: input.acceptedCategories ?? [],
            dietaryCapabilities: input.dietaryCapabilities ?? [],
            avoidedAllergens: [],
            operatingStartHour: startH,
            operatingEndHour: endH,
            operatingWindowLabel: `${pad2(startH)}:00 – ${pad2(endH)}:00`,
            hasColdChainTransport: Boolean(input.hasColdChainTransport),
          }
        : {}),
    };

    const profile: UserProfile = {
      id: makeId('demo-user'),
      email: 'demo@zerowaste.local',
      displayName: input.displayName.trim() || input.contactName.trim(),
      role: input.role,
      organizationId: organization.id,
      isDemo: true,
    };

    this.state = {
      ...this.state,
      organizations: [...this.state.organizations, organization],
    };

    return { organization, profile };
  }

  async createDonation(input: CreateDonationInput): Promise<{
    donation: Donation;
    events: StatusEvent[];
    notification?: NotificationItem;
  }> {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const donor = this.state.organizations.find((o) => o.id === input.donorId);
    if (!donor) {
      throw new Error('Selected donor organization does not exist.');
    }

    if (!Number.isFinite(input.quantityValue) || input.quantityValue <= 0) {
      throw new Error('Quantity must be greater than zero.');
    }
    if (!Number.isInteger(input.totalServings) || input.totalServings <= 0) {
      throw new Error('Estimated servings must be a positive whole number.');
    }

    const screening = evaluatePreliminaryScreening(input, nowMs, makeId('scr'));
    const nextStatus: Donation['status'] =
      screening.outcome === 'eligible_for_consideration'
        ? 'available'
        : screening.outcome === 'requires_review'
          ? 'requires_review'
          : 'ineligible';

    const donation: Donation = {
      id: makeId('don'),
      donorId: input.donorId,
      title: input.title.trim(),
      category: input.category,
      quantityValue: input.quantityValue,
      quantityUnit: input.quantityUnit,
      totalServings: input.totalServings,
      remainingServings: input.totalServings,
      preparedAt: input.preparedAt,
      pickupWindowStart: input.pickupWindowStart,
      pickupWindowEnd: input.pickupWindowEnd,
      expiresAt: input.expiresAt,
      storageCondition: input.storageCondition,
      allergens: input.allergens,
      dietaryTags: input.dietaryTags,
      locationLabel: input.locationLabel.trim(),
      handlingNotes: input.handlingNotes.trim(),
      status: nextStatus,
      screening,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const createdEvent: StatusEvent = {
      id: makeId('evt'),
      donationId: donation.id,
      toStatus: 'created',
      actorRole: 'donor',
      actorLabel: donor.name,
      note: `Created donation for ${donation.totalServings} servings.`,
      timestamp: nowIso,
    };

    const screeningEvent: StatusEvent = {
      id: makeId('evt'),
      donationId: donation.id,
      fromStatus: 'screening',
      toStatus: nextStatus,
      actorRole: 'screening_rule',
      actorLabel: 'Preliminary screening engine',
      note: screening.summary,
      timestamp: nowIso,
    };

    const notification: NotificationItem =
      nextStatus === 'available'
        ? {
            id: makeId('notif'),
            recipientRole: 'ngo',
            title: `New surplus listed: ${donation.title}`,
            detail: `${donation.totalServings} servings from ${donor.name}.`,
            donationId: donation.id,
            severity: 'info',
            createdAt: nowIso,
            read: false,
          }
        : {
            id: makeId('notif'),
            recipientRole: 'donor',
            recipientOrgId: donor.id,
            title:
              nextStatus === 'requires_review'
                ? `Review required: ${donation.title}`
                : `Ineligible listing: ${donation.title}`,
            detail: screening.summary,
            donationId: donation.id,
            severity: nextStatus === 'requires_review' ? 'review' : 'warning',
            createdAt: nowIso,
            read: false,
          };

    this.state = {
      ...this.state,
      donations: [donation, ...this.state.donations],
      statusEvents: [screeningEvent, createdEvent, ...this.state.statusEvents],
      notifications: [notification, ...this.state.notifications],
    };

    return { donation, events: [createdEvent, screeningEvent], notification };
  }

  async reviewFlaggedDonation(params: {
    donationId: string;
    decision: 'approve_to_available' | 'mark_ineligible';
    reviewerName: string;
    notes: string;
  }): Promise<{ donation: Donation; event: StatusEvent }> {
    const existing = this.state.donations.find((d) => d.id === params.donationId);
    if (!existing) throw new Error('Donation not found.');
    if (existing.status !== 'requires_review') {
      throw new Error('Only donations in "requires_review" can be manually reviewed.');
    }

    const nowIso = new Date().toISOString();
    const approved = params.decision === 'approve_to_available';
    const nextStatus: Donation['status'] = approved ? 'available' : 'ineligible';

    const updated: Donation = {
      ...existing,
      status: nextStatus,
      updatedAt: nowIso,
      screening: {
        ...existing.screening,
        outcome: approved ? 'eligible_for_consideration' : 'ineligible',
        summary: approved
          ? `Approved for consideration by ${params.reviewerName}.`
          : `Marked ineligible after human review by ${params.reviewerName}.`,
        reviewedByHuman: true,
        humanReviewNotes: params.notes,
      },
    };

    const event: StatusEvent = {
      id: makeId('evt'),
      donationId: existing.id,
      fromStatus: 'requires_review',
      toStatus: nextStatus,
      actorRole: 'donor',
      actorLabel: `${params.reviewerName} (Simulated review)`,
      note: params.notes || updated.screening.summary,
      timestamp: nowIso,
    };

    this.state = {
      ...this.state,
      donations: this.state.donations.map((d) => (d.id === existing.id ? updated : d)),
      statusEvents: [event, ...this.state.statusEvents],
    };

    return { donation: updated, event };
  }

  async cancelDonation(donationId: string, reason: string): Promise<{ donation: Donation; event: StatusEvent }> {
    const existing = this.state.donations.find((d) => d.id === donationId);
    if (!existing) throw new Error('Donation not found.');
    if (['collected', 'distributed', 'completed', 'cancelled', 'ineligible'].includes(existing.status)) {
      throw new Error(`Cannot cancel a donation in "${existing.status}" state.`);
    }

    const nowIso = new Date().toISOString();
    const updated: Donation = { ...existing, status: 'cancelled', updatedAt: nowIso };
    const affectedNgoIds = new Set(
      this.state.allocations
        .filter((a) => a.donationId === donationId && a.status !== 'cancelled' && a.status !== 'completed')
        .map((a) => a.ngoId),
    );
    const updatedAllocations = this.state.allocations.map((a) =>
      a.donationId === donationId && a.status !== 'cancelled' && a.status !== 'completed'
        ? { ...a, status: 'cancelled' as const }
        : a,
    );
    const updatedPickups = this.state.pickups.map((p) =>
      p.donationId === donationId && p.status === 'scheduled'
        ? { ...p, status: 'cancelled' as const }
        : p,
    );

    const event: StatusEvent = {
      id: makeId('evt'),
      donationId,
      fromStatus: existing.status,
      toStatus: 'cancelled',
      actorRole: 'donor',
      actorLabel: 'Donor institution',
      note: reason.trim() || 'Cancelled before collection.',
      timestamp: nowIso,
    };

    const notificationsToAdd: NotificationItem[] = [...affectedNgoIds].map((ngoId) => ({
      id: makeId('notif'),
      recipientRole: 'ngo',
      recipientOrgId: ngoId,
      title: `Donation cancelled: ${existing.title}`,
      detail: reason.trim() || 'The donor withdrew this surplus batch prior to collection.',
      donationId,
      severity: 'warning',
      createdAt: nowIso,
      read: false,
    }));

    this.state = {
      ...this.state,
      donations: this.state.donations.map((d) => (d.id === donationId ? updated : d)),
      allocations: updatedAllocations,
      pickups: updatedPickups,
      statusEvents: [event, ...this.state.statusEvents],
      notifications: [...notificationsToAdd, ...this.state.notifications],
    };

    return { donation: updated, event };
  }

  async getRecommendationsForNgo(ngoId: string): Promise<DonationRecommendation[]> {
    const ngo = this.state.organizations.find((o) => o.id === ngoId && o.role === 'ngo');
    if (!ngo) return [];
    return computeRecommendationsForNgo(
      ngo,
      this.state.donations,
      this.state.organizations,
      this.state.allocations,
    );
  }

  async reserveAllocation(input: CreateAllocationInput): Promise<{
    allocation: Allocation;
    donation: Donation;
    event: StatusEvent;
    notification: NotificationItem;
  }> {
    const donation = this.state.donations.find((d) => d.id === input.donationId);
    const ngo = this.state.organizations.find((o) => o.id === input.ngoId && o.role === 'ngo');
    if (!donation || !ngo) {
      throw new Error('Donation or NGO organization not found.');
    }

    const validation = validateAllocationRequest(
      donation,
      ngo,
      input.requestedServings,
      this.state.allocations,
    );
    if (!validation.valid) {
      throw new Error(validation.error ?? 'Invalid allocation request.');
    }

    const nowIso = new Date().toISOString();
    const allocation: Allocation = {
      id: makeId('alc'),
      donationId: donation.id,
      ngoId: ngo.id,
      allocatedServings: input.requestedServings,
      status: 'reserved',
      reservedAt: nowIso,
      notes: input.notes?.trim() || undefined,
    };

    const nextAllocations = [allocation, ...this.state.allocations];
    const nextRemaining = donation.remainingServings - input.requestedServings;
    const tentativeDonation: Donation = {
      ...donation,
      remainingServings: nextRemaining,
      updatedAt: nowIso,
    };
    const nextDonationStatus = deriveDonationStatusFromAllocations(
      tentativeDonation,
      nextAllocations.filter((a) => a.donationId === donation.id),
    );
    const updatedDonation: Donation = {
      ...tentativeDonation,
      status: nextDonationStatus,
    };

    const event: StatusEvent = {
      id: makeId('evt'),
      donationId: donation.id,
      allocationId: allocation.id,
      fromStatus: donation.status,
      toStatus: nextDonationStatus,
      actorRole: 'ngo',
      actorLabel: ngo.name,
      note: `Reserved ${input.requestedServings} servings (${nextRemaining} remaining unallocated).`,
      timestamp: nowIso,
    };

    const notification: NotificationItem = {
      id: makeId('notif'),
      recipientRole: 'donor',
      recipientOrgId: donation.donorId,
      title: `Allocation reserved by ${ngo.name}`,
      detail: `${input.requestedServings} servings of "${donation.title}" reserved. Awaiting pickup scheduling.`,
      donationId: donation.id,
      severity: 'info',
      createdAt: nowIso,
      read: false,
    };

    this.state = {
      ...this.state,
      donations: this.state.donations.map((d) => (d.id === donation.id ? updatedDonation : d)),
      allocations: nextAllocations,
      statusEvents: [event, ...this.state.statusEvents],
      notifications: [notification, ...this.state.notifications],
    };

    return { allocation, donation: updatedDonation, event, notification };
  }

  async schedulePickup(input: SchedulePickupInput): Promise<{
    pickup: Pickup;
    allocation: Allocation;
    donation: Donation;
    event: StatusEvent;
  }> {
    const allocation = this.state.allocations.find((a) => a.id === input.allocationId);
    if (!allocation) throw new Error('Allocation not found.');
    if (!canTransitionAllocation(allocation.status, 'pickup_scheduled')) {
      throw new Error(`Cannot schedule pickup for an allocation in "${allocation.status}" state.`);
    }

    const donation = this.state.donations.find((d) => d.id === allocation.donationId);
    const ngo = this.state.organizations.find((o) => o.id === allocation.ngoId);
    if (!donation || !ngo) throw new Error('Associated donation or NGO missing.');

    if (!input.courierName.trim()) {
      throw new Error('Courier name is required to schedule pickup.');
    }

    const scheduledMs = new Date(input.scheduledFor).getTime();
    if (Number.isNaN(scheduledMs)) {
      throw new Error('Enter a valid pickup arrival date and time.');
    }
    const windowStartMs = new Date(donation.pickupWindowStart).getTime();
    const windowEndMs = new Date(donation.pickupWindowEnd).getTime();
    const expiresMs = new Date(donation.expiresAt).getTime();
    if (!Number.isNaN(expiresMs) && scheduledMs > expiresMs) {
      throw new Error('Pickup arrival cannot be scheduled after the collection deadline.');
    }
    if (!Number.isNaN(windowStartMs) && scheduledMs < windowStartMs - 60_000) {
      throw new Error('Pickup arrival cannot be earlier than the donor pickup window start.');
    }
    if (!Number.isNaN(windowEndMs) && scheduledMs > windowEndMs + 60_000) {
      throw new Error('Pickup arrival must fall within the donor pickup window.');
    }

    const nowIso = new Date().toISOString();
    const pickup: Pickup = {
      id: makeId('pck'),
      allocationId: allocation.id,
      donationId: donation.id,
      ngoId: ngo.id,
      scheduledFor: input.scheduledFor,
      vehicleType: input.vehicleType,
      courierName: input.courierName.trim(),
      insulatedContainersCount: Math.max(1, input.insulatedContainersCount),
      status: 'scheduled',
    };

    const updatedAllocation: Allocation = {
      ...allocation,
      status: 'pickup_scheduled',
    };
    const nextAllocations = this.state.allocations.map((a) =>
      a.id === allocation.id ? updatedAllocation : a,
    );
    const nextDonationStatus = deriveDonationStatusFromAllocations(
      donation,
      nextAllocations.filter((a) => a.donationId === donation.id),
    );
    const updatedDonation: Donation = {
      ...donation,
      status: nextDonationStatus,
      updatedAt: nowIso,
    };

    const event: StatusEvent = {
      id: makeId('evt'),
      donationId: donation.id,
      allocationId: allocation.id,
      fromStatus: allocation.status,
      toStatus: 'pickup_scheduled',
      actorRole: 'ngo',
      actorLabel: ngo.name,
      note: `Pickup scheduled with ${pickup.courierName} (${pickup.insulatedContainersCount} insulated container(s)).`,
      timestamp: nowIso,
    };

    this.state = {
      ...this.state,
      pickups: [pickup, ...this.state.pickups.filter((p) => p.allocationId !== allocation.id)],
      allocations: nextAllocations,
      donations: this.state.donations.map((d) => (d.id === donation.id ? updatedDonation : d)),
      statusEvents: [event, ...this.state.statusEvents],
    };

    return { pickup, allocation: updatedAllocation, donation: updatedDonation, event };
  }

  async completeCollection(
    pickupId: string,
    checklist: CollectionVerificationChecklist,
  ): Promise<{
    pickup: Pickup;
    allocation: Allocation;
    donation: Donation;
    event: StatusEvent;
  }> {
    const pickup = this.state.pickups.find((p) => p.id === pickupId);
    if (!pickup) throw new Error('Pickup record not found.');

    const allocation = this.state.allocations.find((a) => a.id === pickup.allocationId);
    const donation = this.state.donations.find((d) => d.id === pickup.donationId);
    const ngo = this.state.organizations.find((o) => o.id === pickup.ngoId);
    if (!allocation || !donation || !ngo) throw new Error('Related allocation or donation missing.');

    if (!canTransitionAllocation(allocation.status, 'collected')) {
      throw new Error(`Allocation cannot move from "${allocation.status}" to "collected".`);
    }

    if (!checklist.temperatureChecked || !checklist.packagingIntact || !checklist.allergensConfirmed) {
      throw new Error('All three human handoff verification checks must be confirmed before collection.');
    }

    const nowIso = new Date().toISOString();
    const updatedPickup: Pickup = {
      ...pickup,
      status: 'collected',
      collectedAt: nowIso,
      verification: checklist,
    };
    const updatedAllocation: Allocation = {
      ...allocation,
      status: 'collected',
    };

    const nextAllocations = this.state.allocations.map((a) =>
      a.id === allocation.id ? updatedAllocation : a,
    );
    const nextDonationStatus = deriveDonationStatusFromAllocations(
      donation,
      nextAllocations.filter((a) => a.donationId === donation.id),
    );
    const updatedDonation: Donation = {
      ...donation,
      status: nextDonationStatus,
      updatedAt: nowIso,
    };

    const event: StatusEvent = {
      id: makeId('evt'),
      donationId: donation.id,
      allocationId: allocation.id,
      fromStatus: 'pickup_scheduled',
      toStatus: 'collected',
      actorRole: 'ngo',
      actorLabel: ngo.name,
      note: `Collected ${allocation.allocatedServings} servings; thermal, packaging & allergen check signed by ${checklist.verifierName || 'courier'}.`,
      timestamp: nowIso,
    };

    this.state = {
      ...this.state,
      pickups: this.state.pickups.map((p) => (p.id === pickupId ? updatedPickup : p)),
      allocations: nextAllocations,
      donations: this.state.donations.map((d) => (d.id === donation.id ? updatedDonation : d)),
      statusEvents: [event, ...this.state.statusEvents],
    };

    return { pickup: updatedPickup, allocation: updatedAllocation, donation: updatedDonation, event };
  }

  async markPickupUnsuccessful(
    pickupId: string,
    reason: string,
  ): Promise<{
    pickup: Pickup;
    allocation: Allocation;
    donation: Donation;
    event: StatusEvent;
  }> {
    const pickup = this.state.pickups.find((p) => p.id === pickupId);
    if (!pickup) throw new Error('Pickup not found.');
    const allocation = this.state.allocations.find((a) => a.id === pickup.allocationId);
    const donation = this.state.donations.find((d) => d.id === pickup.donationId);
    const ngo = this.state.organizations.find((o) => o.id === pickup.ngoId);
    if (!allocation || !donation || !ngo) throw new Error('Related records missing.');

    if (!canTransitionAllocation(allocation.status, 'pickup_unsuccessful')) {
      throw new Error(`Allocation cannot transition from "${allocation.status}" to "pickup_unsuccessful".`);
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const updatedPickup: Pickup = {
      ...pickup,
      status: 'unsuccessful',
      unsuccessfulReason: reason.trim() || 'Pickup handoff unsuccessful.',
    };
    const updatedAllocation: Allocation = {
      ...allocation,
      status: 'pickup_unsuccessful',
    };
    const nextAllocations = this.state.allocations.map((a) =>
      a.id === allocation.id ? updatedAllocation : a,
    );
    const isWindowOpen = new Date(donation.expiresAt).getTime() > nowMs;
    const nextRemaining = isWindowOpen
      ? Math.min(donation.totalServings, donation.remainingServings + allocation.allocatedServings)
      : donation.remainingServings;
    const tentativeDonation: Donation = {
      ...donation,
      remainingServings: nextRemaining,
      status: isWindowOpen ? donation.status : 'expired',
      updatedAt: nowIso,
    };
    const nextStatus = isWindowOpen
      ? deriveDonationStatusFromAllocations(
          tentativeDonation,
          nextAllocations.filter((a) => a.donationId === donation.id),
        )
      : 'expired';
    const updatedDonation: Donation = {
      ...tentativeDonation,
      status: nextStatus,
    };

    const event: StatusEvent = {
      id: makeId('evt'),
      donationId: donation.id,
      allocationId: allocation.id,
      fromStatus: 'pickup_scheduled',
      toStatus: 'pickup_unsuccessful',
      actorRole: 'ngo',
      actorLabel: ngo.name,
      note: updatedPickup.unsuccessfulReason ?? 'Pickup marked unsuccessful.',
      timestamp: nowIso,
    };

    this.state = {
      ...this.state,
      pickups: this.state.pickups.map((p) => (p.id === pickupId ? updatedPickup : p)),
      allocations: nextAllocations,
      donations: this.state.donations.map((d) => (d.id === donation.id ? updatedDonation : d)),
      statusEvents: [event, ...this.state.statusEvents],
    };

    return { pickup: updatedPickup, allocation: updatedAllocation, donation: updatedDonation, event };
  }

  async recordDistribution(
    allocationId: string,
    distributedServings: number,
    notes: string,
  ): Promise<{
    pickup?: Pickup;
    allocation: Allocation;
    donation: Donation;
    event: StatusEvent;
  }> {
    const allocation = this.state.allocations.find((a) => a.id === allocationId);
    if (!allocation) throw new Error('Allocation not found.');
    if (!canTransitionAllocation(allocation.status, 'distributed')) {
      throw new Error(`Allocation must be collected before distribution (current: ${allocation.status}).`);
    }

    const donation = this.state.donations.find((d) => d.id === allocation.donationId);
    const ngo = this.state.organizations.find((o) => o.id === allocation.ngoId);
    if (!donation || !ngo) throw new Error('Related records missing.');

    const boundedServings = Math.max(1, Math.min(allocation.allocatedServings, distributedServings));
    const nowIso = new Date().toISOString();

    const updatedAllocation: Allocation = {
      ...allocation,
      status: 'distributed',
    };
    const nextAllocations = this.state.allocations.map((a) =>
      a.id === allocationId ? updatedAllocation : a,
    );

    let updatedPickup: Pickup | undefined;
    const nextPickups = this.state.pickups.map((p) => {
      if (p.allocationId !== allocationId) return p;
      updatedPickup = {
        ...p,
        distributedServings: boundedServings,
        distributedAt: nowIso,
        distributionNotes: notes.trim() || 'Distributed to community recipients.',
      };
      return updatedPickup;
    });

    const nextDonationStatus = deriveDonationStatusFromAllocations(
      donation,
      nextAllocations.filter((a) => a.donationId === donation.id),
    );
    const updatedDonation: Donation = {
      ...donation,
      status: nextDonationStatus,
      updatedAt: nowIso,
    };

    const event: StatusEvent = {
      id: makeId('evt'),
      donationId: donation.id,
      allocationId: allocation.id,
      fromStatus: 'collected',
      toStatus: 'distributed',
      actorRole: 'ngo',
      actorLabel: ngo.name,
      note: `Distributed ${boundedServings} servings. ${notes.trim()}`.trim(),
      timestamp: nowIso,
    };

    this.state = {
      ...this.state,
      allocations: nextAllocations,
      pickups: nextPickups,
      donations: this.state.donations.map((d) => (d.id === donation.id ? updatedDonation : d)),
      statusEvents: [event, ...this.state.statusEvents],
    };

    return { pickup: updatedPickup, allocation: updatedAllocation, donation: updatedDonation, event };
  }

  async completeAllocation(allocationId: string): Promise<{
    pickup?: Pickup;
    allocation: Allocation;
    donation: Donation;
    event: StatusEvent;
  }> {
    const allocation = this.state.allocations.find((a) => a.id === allocationId);
    if (!allocation) throw new Error('Allocation not found.');
    if (!canTransitionAllocation(allocation.status, 'completed')) {
      throw new Error(`Allocation cannot transition from "${allocation.status}" to "completed".`);
    }

    const donation = this.state.donations.find((d) => d.id === allocation.donationId);
    const ngo = this.state.organizations.find((o) => o.id === allocation.ngoId);
    if (!donation || !ngo) throw new Error('Related records missing.');

    const nowIso = new Date().toISOString();
    const updatedAllocation: Allocation = {
      ...allocation,
      status: 'completed',
    };
    const nextAllocations = this.state.allocations.map((a) =>
      a.id === allocationId ? updatedAllocation : a,
    );

    let updatedPickup: Pickup | undefined;
    const nextPickups = this.state.pickups.map((p) => {
      if (p.allocationId !== allocationId) return p;
      updatedPickup = {
        ...p,
        completedAt: nowIso,
        distributedServings: p.distributedServings ?? allocation.allocatedServings,
      };
      return updatedPickup;
    });

    const nextDonationStatus = deriveDonationStatusFromAllocations(
      donation,
      nextAllocations.filter((a) => a.donationId === donation.id),
    );
    const updatedDonation: Donation = {
      ...donation,
      status: nextDonationStatus,
      updatedAt: nowIso,
    };

    const event: StatusEvent = {
      id: makeId('evt'),
      donationId: donation.id,
      allocationId: allocation.id,
      fromStatus: allocation.status,
      toStatus: 'completed',
      actorRole: 'ngo',
      actorLabel: ngo.name,
      note: `Closed allocation cycle for ${allocation.allocatedServings} servings.`,
      timestamp: nowIso,
    };

    this.state = {
      ...this.state,
      allocations: nextAllocations,
      pickups: nextPickups,
      donations: this.state.donations.map((d) => (d.id === donation.id ? updatedDonation : d)),
      statusEvents: [event, ...this.state.statusEvents],
    };

    return { pickup: updatedPickup, allocation: updatedAllocation, donation: updatedDonation, event };
  }

  async sweepExpiredDonations(nowMs: number = Date.now()): Promise<{ expiredIds: string[] }> {
    const expirableStatuses = new Set<Donation['status']>([
      'available',
      'matched',
      'allocated',
      'pickup_scheduled',
      'requires_review',
    ]);
    const expiredDonations = this.state.donations.filter(
      (d) => expirableStatuses.has(d.status) && new Date(d.expiresAt).getTime() <= nowMs,
    );
    if (expiredDonations.length === 0) {
      return { expiredIds: [] };
    }

    const expiredIdSet = new Set(expiredDonations.map((d) => d.id));
    const nowIso = new Date(nowMs).toISOString();

    const nextDonations = this.state.donations.map((d) =>
      expiredIdSet.has(d.id) ? { ...d, status: 'expired' as const, updatedAt: nowIso } : d,
    );
    const nextAllocations = this.state.allocations.map((a) =>
      expiredIdSet.has(a.donationId) && (a.status === 'reserved' || a.status === 'pickup_scheduled')
        ? { ...a, status: 'cancelled' as const }
        : a,
    );
    const nextPickups = this.state.pickups.map((p) =>
      expiredIdSet.has(p.donationId) && p.status === 'scheduled'
        ? { ...p, status: 'cancelled' as const }
        : p,
    );

    const newEvents: StatusEvent[] = expiredDonations.map((d) => ({
      id: makeId('evt'),
      donationId: d.id,
      fromStatus: d.status,
      toStatus: 'expired',
      actorRole: 'system',
      actorLabel: 'Collection window monitor',
      note: 'Collection deadline elapsed prior to pickup completion; listing withdrawn.',
      timestamp: nowIso,
    }));

    const newNotifications: NotificationItem[] = expiredDonations.map((d) => ({
      id: makeId('notif'),
      recipientRole: 'donor',
      recipientOrgId: d.donorId,
      title: `Collection window elapsed: ${d.title}`,
      detail: 'Deadline passed; uncollected reservations were closed and listing moved to history.',
      donationId: d.id,
      severity: 'warning',
      createdAt: nowIso,
      read: false,
    }));

    this.state = {
      ...this.state,
      donations: nextDonations,
      allocations: nextAllocations,
      pickups: nextPickups,
      statusEvents: [...newEvents, ...this.state.statusEvents],
      notifications: [...newNotifications, ...this.state.notifications],
    };

    return { expiredIds: [...expiredIdSet] };
  }

  computeImpactSnapshot(snapshot: PlatformSnapshot): ImpactSnapshot {
    const nowMs = Date.now();
    const activeStatuses = new Set<Donation['status']>([
      'available',
      'matched',
      'allocated',
      'pickup_scheduled',
      'requires_review',
    ]);
    const activeDonationsCount = snapshot.donations.filter((d) => activeStatuses.has(d.status)).length;
    const totalServingsOffered = snapshot.donations
      .filter((d) => d.status !== 'ineligible' && d.status !== 'cancelled')
      .reduce((sum, d) => sum + d.totalServings, 0);

    const liveAllocations = snapshot.allocations.filter(
      (a) => a.status !== 'cancelled' && a.status !== 'pickup_unsuccessful',
    );
    const totalServingsAllocated = liveAllocations.reduce((sum, a) => sum + a.allocatedServings, 0);
    const totalServingsDistributed = liveAllocations
      .filter((a) => a.status === 'distributed' || a.status === 'completed')
      .reduce((sum, a) => sum + a.allocatedServings, 0);

    const expiringSoonCount = snapshot.donations.filter((d) => {
      if (!activeStatuses.has(d.status)) return false;
      const minsLeft = (new Date(d.expiresAt).getTime() - nowMs) / 60_000;
      return minsLeft > 0 && minsLeft <= 120;
    }).length;

    return {
      totalDonationsCount: snapshot.donations.length,
      activeDonationsCount,
      totalServingsOffered,
      totalServingsAllocated,
      totalServingsDistributed,
      activeAllocationRoutes: liveAllocations.length,
      expiringSoonCount,
      isSimulatedDemo: true,
    };
  }
}
