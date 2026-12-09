import type { RealtimeChannel, User } from '@supabase/supabase-js';
import {
  canTransitionAllocation,
  deriveDonationStatusFromAllocations,
} from '@/lib/lifecycle';
import { computeRecommendationsForNgo } from '@/lib/matching';
import { evaluatePreliminaryScreening } from '@/lib/screening';
import { supabase } from '@/lib/supabaseClient';
import type {
  Allergen,
  Allocation,
  CollectionVerificationChecklist,
  CreateAllocationInput,
  CreateDonationInput,
  DietaryTag,
  Donation,
  DonationCategory,
  DonationRecommendation,
  ImpactSnapshot,
  NotificationItem,
  Organization,
  Pickup,
  RegisterOrganizationInput,
  SchedulePickupInput,
  ScreeningAssessment,
  StatusEvent,
  UserProfile,
} from '@/types/domain';
import type { PlatformServiceContract, PlatformSnapshot } from './contracts';

export type { UserProfile };

const PENDING_ORG_STORAGE_KEY = 'zerowaste_pending_org_v1';

interface StashedPendingOrg {
  email: string;
  input: RegisterOrganizationInput;
}

export function stashPendingOrganization(email: string, input: RegisterOrganizationInput): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const payload: StashedPendingOrg = { email: email.trim().toLowerCase(), input };
    window.localStorage.setItem(PENDING_ORG_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export function consumePendingOrganization(email?: string | null): RegisterOrganizationInput | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(PENDING_ORG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StashedPendingOrg;
    if (email && parsed.email !== email.trim().toLowerCase()) {
      return null;
    }
    window.localStorage.removeItem(PENDING_ORG_STORAGE_KEY);
    return parsed.input;
  } catch {
    return null;
  }
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

function requireClient() {
  if (!supabase) {
    throw new Error('Supabase client is not configured.');
  }
  return supabase;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function mapOrganization(row: any): Organization {
  return {
    id: row.id,
    name: row.name,
    role: row.role,
    institutionType: row.institution_type,
    neighborhood: row.neighborhood,
    addressLabel: row.address_label,
    contactName: row.contact_name,
    contactPhone: row.contact_phone,
    lat: row.lat ?? undefined,
    lng: row.lng ?? undefined,
    schematicPoint: { x: row.schematic_x ?? 50, y: row.schematic_y ?? 50 },
    dailyCapacityServings: row.daily_capacity_servings ?? undefined,
    acceptedCategories: (row.accepted_categories ?? []) as DonationCategory[],
    dietaryCapabilities: (row.dietary_capabilities ?? []) as DietaryTag[],
    avoidedAllergens: (row.avoided_allergens ?? []) as Allergen[],
    operatingWindowLabel: row.operating_window_label ?? undefined,
    operatingStartHour: row.operating_start_hour ?? undefined,
    operatingEndHour: row.operating_end_hour ?? undefined,
    hasColdChainTransport: Boolean(row.has_cold_chain_transport),
  };
}

function mapDonation(row: any): Donation {
  return {
    id: row.id,
    donorId: row.donor_id,
    title: row.title,
    category: row.category,
    quantityValue: Number(row.quantity_value),
    quantityUnit: row.quantity_unit,
    totalServings: Number(row.total_servings),
    remainingServings: Number(row.remaining_servings),
    preparedAt: row.prepared_at,
    pickupWindowStart: row.pickup_window_start,
    pickupWindowEnd: row.pickup_window_end,
    expiresAt: row.expires_at,
    storageCondition: row.storage_condition,
    allergens: (row.allergens ?? []) as Allergen[],
    dietaryTags: (row.dietary_tags ?? []) as DietaryTag[],
    locationLabel: row.location_label,
    handlingNotes: row.handling_notes ?? '',
    status: row.status,
    screening: row.screening as ScreeningAssessment,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapAllocation(row: any): Allocation {
  return {
    id: row.id,
    donationId: row.donation_id,
    ngoId: row.ngo_id,
    allocatedServings: Number(row.allocated_servings),
    status: row.status,
    reservedAt: row.reserved_at,
    notes: row.notes ?? undefined,
  };
}

function mapPickup(row: any): Pickup {
  return {
    id: row.id,
    allocationId: row.allocation_id,
    donationId: row.donation_id,
    ngoId: row.ngo_id,
    scheduledFor: row.scheduled_for,
    vehicleType: row.vehicle_type,
    courierName: row.courier_name,
    insulatedContainersCount: Number(row.insulated_containers_count),
    status: row.status,
    verification: row.verification ?? undefined,
    collectedAt: row.collected_at ?? undefined,
    unsuccessfulReason: row.unsuccessful_reason ?? undefined,
    distributionNotes: row.distribution_notes ?? undefined,
    distributedServings: row.distributed_servings ?? undefined,
    distributedAt: row.distributed_at ?? undefined,
    completedAt: row.completed_at ?? undefined,
  };
}

function mapStatusEvent(row: any): StatusEvent {
  return {
    id: row.id,
    donationId: row.donation_id,
    allocationId: row.allocation_id ?? undefined,
    fromStatus: row.from_status ?? undefined,
    toStatus: row.to_status,
    actorRole: row.actor_role,
    actorLabel: row.actor_label,
    note: row.note ?? '',
    timestamp: row.timestamp,
  };
}

function mapNotification(row: any): NotificationItem {
  return {
    id: row.id,
    recipientRole: row.recipient_role,
    recipientOrgId: row.recipient_org_id ?? undefined,
    title: row.title,
    detail: row.detail,
    donationId: row.donation_id ?? undefined,
    severity: row.severity,
    createdAt: row.created_at,
    read: Boolean(row.read),
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export class SupabasePlatformService implements PlatformServiceContract {
  async loadSnapshot(): Promise<PlatformSnapshot> {
    const client = requireClient();
    const [orgsRes, donsRes, alcsRes, picksRes, evtsRes, notifsRes] = await Promise.all([
      client.from('organizations').select('*').order('name'),
      client.from('donations').select('*').order('created_at', { ascending: false }),
      client.from('allocations').select('*').order('reserved_at', { ascending: false }),
      client.from('pickups').select('*').order('scheduled_for', { ascending: false }),
      client.from('status_events').select('*').order('timestamp', { ascending: false }).limit(80),
      client.from('notifications').select('*').order('created_at', { ascending: false }).limit(50),
    ]);

    if (orgsRes.error) throw orgsRes.error;
    if (donsRes.error) throw donsRes.error;
    if (alcsRes.error) throw alcsRes.error;
    if (picksRes.error) throw picksRes.error;
    if (evtsRes.error) throw evtsRes.error;
    if (notifsRes.error) throw notifsRes.error;

    return {
      organizations: (orgsRes.data ?? []).map(mapOrganization),
      donations: (donsRes.data ?? []).map(mapDonation),
      allocations: (alcsRes.data ?? []).map(mapAllocation),
      pickups: (picksRes.data ?? []).map(mapPickup),
      statusEvents: (evtsRes.data ?? []).map(mapStatusEvent),
      notifications: (notifsRes.data ?? []).map(mapNotification),
    };
  }

  async registerOrganization(input: RegisterOrganizationInput): Promise<{
    organization: Organization;
    profile: UserProfile;
  }> {
    const client = requireClient();
    const { data, error } = await client.rpc('register_organization', {
      p_role: input.role,
      p_name: input.name.trim(),
      p_institution_type: input.institutionType.trim(),
      p_address_label: input.addressLabel.trim(),
      p_neighborhood: input.neighborhood.trim() || 'Bengaluru',
      p_lat: input.lat,
      p_lng: input.lng,
      p_contact_name: input.contactName.trim(),
      p_contact_phone: input.contactPhone.trim(),
      p_display_name: input.displayName.trim(),
      p_daily_capacity_servings: input.role === 'ngo' ? (input.dailyCapacityServings ?? null) : null,
      p_accepted_categories: input.role === 'ngo' ? (input.acceptedCategories ?? []) : [],
      p_dietary_capabilities: input.role === 'ngo' ? (input.dietaryCapabilities ?? []) : [],
      p_operating_start_hour: input.role === 'ngo' ? (input.operatingStartHour ?? null) : null,
      p_operating_end_hour: input.role === 'ngo' ? (input.operatingEndHour ?? null) : null,
      p_has_cold_chain_transport: input.role === 'ngo' ? Boolean(input.hasColdChainTransport) : false,
    });

    if (error || !data) {
      throw new Error(error?.message ?? 'Could not register organization.');
    }

    const { profile } = await this.getSessionAndProfile();
    if (!profile) {
      throw new Error('Organization created, but user profile could not be loaded.');
    }

    return {
      organization: mapOrganization(data),
      profile,
    };
  }

  async createDonation(input: CreateDonationInput): Promise<{
    donation: Donation;
    events: StatusEvent[];
    notification?: NotificationItem;
  }> {
    const client = requireClient();
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    const { data: donorRow, error: donorErr } = await client
      .from('organizations')
      .select('id,name')
      .eq('id', input.donorId)
      .single();
    if (donorErr || !donorRow) {
      throw new Error('Selected donor organization not found.');
    }

    const screening = evaluatePreliminaryScreening(input, nowMs, makeId('scr'));
    const nextStatus: Donation['status'] =
      screening.outcome === 'eligible_for_consideration'
        ? 'available'
        : screening.outcome === 'requires_review'
          ? 'requires_review'
          : 'ineligible';

    const donationId = makeId('don');
    const { data: userData } = await client.auth.getUser();

    const { data: inserted, error: insertErr } = await client
      .from('donations')
      .insert({
        id: donationId,
        donor_id: input.donorId,
        title: input.title.trim(),
        category: input.category,
        quantity_value: input.quantityValue,
        quantity_unit: input.quantityUnit,
        total_servings: input.totalServings,
        remaining_servings: input.totalServings,
        prepared_at: input.preparedAt,
        pickup_window_start: input.pickupWindowStart,
        pickup_window_end: input.pickupWindowEnd,
        expires_at: input.expiresAt,
        storage_condition: input.storageCondition,
        allergens: input.allergens,
        dietary_tags: input.dietaryTags,
        location_label: input.locationLabel.trim(),
        handling_notes: input.handlingNotes.trim(),
        status: nextStatus,
        screening,
        created_by: userData.user?.id ?? null,
        created_at: nowIso,
        updated_at: nowIso,
      })
      .select('*')
      .single();

    if (insertErr || !inserted) {
      throw new Error(insertErr?.message ?? 'Failed to save donation in Supabase.');
    }

    const createdEvent: StatusEvent = {
      id: makeId('evt'),
      donationId,
      toStatus: 'created',
      actorRole: 'donor',
      actorLabel: donorRow.name,
      note: `Created donation for ${input.totalServings} servings.`,
      timestamp: nowIso,
    };

    const screeningEvent: StatusEvent = {
      id: makeId('evt'),
      donationId,
      fromStatus: 'screening',
      toStatus: nextStatus,
      actorRole: 'screening_rule',
      actorLabel: 'Preliminary screening engine',
      note: screening.summary,
      timestamp: nowIso,
    };

    await client.from('status_events').insert([
      {
        id: createdEvent.id,
        donation_id: donationId,
        to_status: createdEvent.toStatus,
        actor_role: createdEvent.actorRole,
        actor_label: createdEvent.actorLabel,
        note: createdEvent.note,
        timestamp: createdEvent.timestamp,
      },
      {
        id: screeningEvent.id,
        donation_id: donationId,
        from_status: screeningEvent.fromStatus,
        to_status: screeningEvent.toStatus,
        actor_role: screeningEvent.actorRole,
        actor_label: screeningEvent.actorLabel,
        note: screeningEvent.note,
        timestamp: screeningEvent.timestamp,
      },
    ]);

    const notification: NotificationItem =
      nextStatus === 'available'
        ? {
            id: makeId('notif'),
            recipientRole: 'ngo',
            title: `New surplus listed: ${input.title.trim()}`,
            detail: `${input.totalServings} servings from ${donorRow.name}.`,
            donationId,
            severity: 'info',
            createdAt: nowIso,
            read: false,
          }
        : {
            id: makeId('notif'),
            recipientRole: 'donor',
            recipientOrgId: input.donorId,
            title:
              nextStatus === 'requires_review'
                ? `Review required: ${input.title.trim()}`
                : `Ineligible listing: ${input.title.trim()}`,
            detail: screening.summary,
            donationId,
            severity: nextStatus === 'requires_review' ? 'review' : 'warning',
            createdAt: nowIso,
            read: false,
          };

    await client.from('notifications').insert({
      id: notification.id,
      recipient_role: notification.recipientRole,
      recipient_org_id: notification.recipientOrgId ?? null,
      title: notification.title,
      detail: notification.detail,
      donation_id: donationId,
      severity: notification.severity,
      created_at: notification.createdAt,
      read: false,
    });

    return {
      donation: mapDonation(inserted),
      events: [createdEvent, screeningEvent],
      notification,
    };
  }

  async reviewFlaggedDonation(params: {
    donationId: string;
    decision: 'approve_to_available' | 'mark_ineligible';
    reviewerName: string;
    notes: string;
  }): Promise<{ donation: Donation; event: StatusEvent }> {
    const client = requireClient();
    const { data: existingRow, error: fetchErr } = await client
      .from('donations')
      .select('*')
      .eq('id', params.donationId)
      .single();
    if (fetchErr || !existingRow) throw new Error('Donation not found.');

    const existing = mapDonation(existingRow);
    const nowIso = new Date().toISOString();
    const approved = params.decision === 'approve_to_available';
    const nextStatus: Donation['status'] = approved ? 'available' : 'ineligible';

    const updatedScreening: ScreeningAssessment = {
      ...existing.screening,
      outcome: approved ? 'eligible_for_consideration' : 'ineligible',
      summary: approved
        ? `Approved for consideration by ${params.reviewerName}.`
        : `Marked ineligible after human review by ${params.reviewerName}.`,
      reviewedByHuman: true,
      humanReviewNotes: params.notes,
    };

    const { data: updatedRow, error: updateErr } = await client
      .from('donations')
      .update({
        status: nextStatus,
        screening: updatedScreening,
        updated_at: nowIso,
      })
      .eq('id', params.donationId)
      .select('*')
      .single();
    if (updateErr || !updatedRow) {
      throw new Error(updateErr?.message ?? 'Failed to update review state.');
    }

    const event: StatusEvent = {
      id: makeId('evt'),
      donationId: existing.id,
      fromStatus: 'requires_review',
      toStatus: nextStatus,
      actorRole: 'donor',
      actorLabel: `${params.reviewerName} (Coordinator review)`,
      note: params.notes || updatedScreening.summary,
      timestamp: nowIso,
    };
    await client.from('status_events').insert({
      id: event.id,
      donation_id: event.donationId,
      from_status: event.fromStatus,
      to_status: event.toStatus,
      actor_role: event.actorRole,
      actor_label: event.actorLabel,
      note: event.note,
      timestamp: event.timestamp,
    });

    return { donation: mapDonation(updatedRow), event };
  }

  async cancelDonation(donationId: string, reason: string): Promise<{ donation: Donation; event: StatusEvent }> {
    const client = requireClient();
    const { data: existingRow, error: fetchErr } = await client
      .from('donations')
      .select('*')
      .eq('id', donationId)
      .single();
    if (fetchErr || !existingRow) throw new Error('Donation not found.');

    const nowIso = new Date().toISOString();
    const { data: updatedRow, error: updErr } = await client
      .from('donations')
      .update({ status: 'cancelled', updated_at: nowIso })
      .eq('id', donationId)
      .select('*')
      .single();
    if (updErr || !updatedRow) {
      throw new Error(updErr?.message ?? 'Unable to cancel donation.');
    }

    await client
      .from('allocations')
      .update({ status: 'cancelled' })
      .eq('donation_id', donationId)
      .neq('status', 'cancelled');

    const event: StatusEvent = {
      id: makeId('evt'),
      donationId,
      fromStatus: existingRow.status,
      toStatus: 'cancelled',
      actorRole: 'donor',
      actorLabel: 'Donor institution',
      note: reason.trim() || 'Cancelled before collection.',
      timestamp: nowIso,
    };
    await client.from('status_events').insert({
      id: event.id,
      donation_id: donationId,
      from_status: event.fromStatus,
      to_status: 'cancelled',
      actor_role: 'donor',
      actor_label: event.actorLabel,
      note: event.note,
      timestamp: nowIso,
    });

    return { donation: mapDonation(updatedRow), event };
  }

  async getRecommendationsForNgo(ngoId: string): Promise<DonationRecommendation[]> {
    const snap = await this.loadSnapshot();
    const ngo = snap.organizations.find((o) => o.id === ngoId && o.role === 'ngo');
    if (!ngo) return [];
    return computeRecommendationsForNgo(ngo, snap.donations, snap.organizations, snap.allocations);
  }

  async reserveAllocation(input: CreateAllocationInput): Promise<{
    allocation: Allocation;
    donation: Donation;
    event: StatusEvent;
    notification: NotificationItem;
  }> {
    const client = requireClient();
    const allocationId = makeId('alc');

    const { error: rpcErr } = await client.rpc('reserve_donation_allocation', {
      p_allocation_id: allocationId,
      p_donation_id: input.donationId,
      p_ngo_id: input.ngoId,
      p_requested_servings: input.requestedServings,
      p_notes: input.notes ?? null,
    });
    if (rpcErr) {
      throw new Error(rpcErr.message);
    }

    const [alcRes, donRes, evtRes, notifRes] = await Promise.all([
      client.from('allocations').select('*').eq('id', allocationId).single(),
      client.from('donations').select('*').eq('id', input.donationId).single(),
      client.from('status_events').select('*').eq('allocation_id', allocationId).order('timestamp', { ascending: false }).limit(1).maybeSingle(),
      client.from('notifications').select('*').eq('donation_id', input.donationId).order('created_at', { ascending: false }).limit(1).maybeSingle(),
    ]);

    if (alcRes.error || !alcRes.data) throw new Error('Allocation saved but could not reload record.');
    if (donRes.error || !donRes.data) throw new Error('Donation updated but could not reload record.');

    return {
      allocation: mapAllocation(alcRes.data),
      donation: mapDonation(donRes.data),
      event: evtRes.data
        ? mapStatusEvent(evtRes.data)
        : {
            id: makeId('evt'),
            donationId: input.donationId,
            allocationId,
            toStatus: 'allocated',
            actorRole: 'ngo',
            actorLabel: input.ngoId,
            note: `Reserved ${input.requestedServings} servings.`,
            timestamp: new Date().toISOString(),
          },
      notification: notifRes.data
        ? mapNotification(notifRes.data)
        : {
            id: makeId('notif'),
            recipientRole: 'donor',
            title: 'Allocation reserved',
            detail: `${input.requestedServings} servings reserved.`,
            donationId: input.donationId,
            severity: 'info',
            createdAt: new Date().toISOString(),
            read: false,
          },
    };
  }

  private async syncAggregateDonationStatus(donationId: string): Promise<Donation> {
    const client = requireClient();
    const [donRes, alcRes] = await Promise.all([
      client.from('donations').select('*').eq('id', donationId).single(),
      client.from('allocations').select('*').eq('donation_id', donationId),
    ]);
    if (donRes.error || !donRes.data) throw new Error('Donation not found.');

    const donation = mapDonation(donRes.data);
    const donationAllocations = (alcRes.data ?? []).map(mapAllocation);
    const nextStatus = deriveDonationStatusFromAllocations(donation, donationAllocations);

    if (nextStatus === donation.status) return donation;

    const { data: updated, error: updErr } = await client
      .from('donations')
      .update({ status: nextStatus, updated_at: new Date().toISOString() })
      .eq('id', donationId)
      .select('*')
      .single();
    if (updErr || !updated) throw new Error(updErr?.message ?? 'Failed to sync donation status.');
    return mapDonation(updated);
  }

  async schedulePickup(input: SchedulePickupInput): Promise<{
    pickup: Pickup;
    allocation: Allocation;
    donation: Donation;
    event: StatusEvent;
  }> {
    const client = requireClient();
    const { data: alcRow, error: alcErr } = await client
      .from('allocations')
      .select('*')
      .eq('id', input.allocationId)
      .single();
    if (alcErr || !alcRow) throw new Error('Allocation not found.');

    const allocation = mapAllocation(alcRow);
    if (!canTransitionAllocation(allocation.status, 'pickup_scheduled')) {
      throw new Error(`Cannot schedule pickup from "${allocation.status}".`);
    }

    const pickupId = makeId('pck');
    const { data: pckRow, error: pckErr } = await client
      .from('pickups')
      .upsert(
        {
          id: pickupId,
          allocation_id: allocation.id,
          donation_id: allocation.donationId,
          ngo_id: allocation.ngoId,
          scheduled_for: input.scheduledFor,
          vehicle_type: input.vehicleType,
          courier_name: input.courierName.trim(),
          insulated_containers_count: Math.max(1, input.insulatedContainersCount),
          status: 'scheduled',
        },
        { onConflict: 'allocation_id' },
      )
      .select('*')
      .single();
    if (pckErr || !pckRow) throw new Error(pckErr?.message ?? 'Failed to schedule pickup.');

    const { data: updAlc, error: updAlcErr } = await client
      .from('allocations')
      .update({ status: 'pickup_scheduled' })
      .eq('id', allocation.id)
      .select('*')
      .single();
    if (updAlcErr || !updAlc) throw new Error(updAlcErr?.message ?? 'Failed to update allocation.');

    const updatedDonation = await this.syncAggregateDonationStatus(allocation.donationId);
    const nowIso = new Date().toISOString();
    const event: StatusEvent = {
      id: makeId('evt'),
      donationId: allocation.donationId,
      allocationId: allocation.id,
      fromStatus: allocation.status,
      toStatus: 'pickup_scheduled',
      actorRole: 'ngo',
      actorLabel: allocation.ngoId,
      note: `Pickup scheduled with ${input.courierName.trim()}.`,
      timestamp: nowIso,
    };
    await client.from('status_events').insert({
      id: event.id,
      donation_id: event.donationId,
      allocation_id: event.allocationId,
      from_status: event.fromStatus,
      to_status: event.toStatus,
      actor_role: event.actorRole,
      actor_label: event.actorLabel,
      note: event.note,
      timestamp: nowIso,
    });

    return {
      pickup: mapPickup(pckRow),
      allocation: mapAllocation(updAlc),
      donation: updatedDonation,
      event,
    };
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
    const client = requireClient();
    const nowIso = new Date().toISOString();

    const { data: pckRow, error: pckErr } = await client
      .from('pickups')
      .update({
        status: 'collected',
        collected_at: nowIso,
        verification: checklist,
      })
      .eq('id', pickupId)
      .select('*')
      .single();
    if (pckErr || !pckRow) throw new Error(pckErr?.message ?? 'Pickup not found.');

    const { data: updAlc, error: alcErr } = await client
      .from('allocations')
      .update({ status: 'collected' })
      .eq('id', pckRow.allocation_id)
      .select('*')
      .single();
    if (alcErr || !updAlc) throw new Error(alcErr?.message ?? 'Failed to update allocation.');

    const updatedDonation = await this.syncAggregateDonationStatus(pckRow.donation_id);
    const event: StatusEvent = {
      id: makeId('evt'),
      donationId: pckRow.donation_id,
      allocationId: pckRow.allocation_id,
      fromStatus: 'pickup_scheduled',
      toStatus: 'collected',
      actorRole: 'ngo',
      actorLabel: checklist.verifierName || pckRow.courier_name,
      note: `Collected ${updAlc.allocated_servings} servings after 3-point dock verification.`,
      timestamp: nowIso,
    };
    await client.from('status_events').insert({
      id: event.id,
      donation_id: event.donationId,
      allocation_id: event.allocationId,
      from_status: event.fromStatus,
      to_status: event.toStatus,
      actor_role: event.actorRole,
      actor_label: event.actorLabel,
      note: event.note,
      timestamp: nowIso,
    });

    return {
      pickup: mapPickup(pckRow),
      allocation: mapAllocation(updAlc),
      donation: updatedDonation,
      event,
    };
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
    const client = requireClient();
    const nowIso = new Date().toISOString();

    const { data: pckRow, error: pckErr } = await client
      .from('pickups')
      .update({
        status: 'unsuccessful',
        unsuccessful_reason: reason.trim() || 'Pickup handoff unsuccessful.',
      })
      .eq('id', pickupId)
      .select('*')
      .single();
    if (pckErr || !pckRow) throw new Error(pckErr?.message ?? 'Pickup not found.');

    const { data: updAlc, error: alcErr } = await client
      .from('allocations')
      .update({ status: 'pickup_unsuccessful' })
      .eq('id', pckRow.allocation_id)
      .select('*')
      .single();
    if (alcErr || !updAlc) throw new Error(alcErr?.message ?? 'Allocation update failed.');

    const { data: donRow } = await client
      .from('donations')
      .select('*')
      .eq('id', pckRow.donation_id)
      .single();
    if (donRow) {
      const nextRem = Math.min(donRow.total_servings, donRow.remaining_servings + updAlc.allocated_servings);
      await client
        .from('donations')
        .update({ remaining_servings: nextRem, updated_at: nowIso })
        .eq('id', donRow.id);
    }

    const updatedDonation = await this.syncAggregateDonationStatus(pckRow.donation_id);
    const event: StatusEvent = {
      id: makeId('evt'),
      donationId: pckRow.donation_id,
      allocationId: pckRow.allocation_id,
      fromStatus: 'pickup_scheduled',
      toStatus: 'pickup_unsuccessful',
      actorRole: 'ngo',
      actorLabel: pckRow.ngo_id,
      note: reason.trim() || 'Pickup marked unsuccessful.',
      timestamp: nowIso,
    };
    await client.from('status_events').insert({
      id: event.id,
      donation_id: event.donationId,
      allocation_id: event.allocationId,
      from_status: event.fromStatus,
      to_status: event.toStatus,
      actor_role: event.actorRole,
      actor_label: event.actorLabel,
      note: event.note,
      timestamp: nowIso,
    });

    return {
      pickup: mapPickup(pckRow),
      allocation: mapAllocation(updAlc),
      donation: updatedDonation,
      event,
    };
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
    const client = requireClient();
    const nowIso = new Date().toISOString();

    const { data: updAlc, error: alcErr } = await client
      .from('allocations')
      .update({ status: 'distributed' })
      .eq('id', allocationId)
      .select('*')
      .single();
    if (alcErr || !updAlc) throw new Error(alcErr?.message ?? 'Allocation not found.');

    const bounded = Math.max(1, Math.min(updAlc.allocated_servings, distributedServings));
    const { data: pckRow } = await client
      .from('pickups')
      .update({
        distributed_servings: bounded,
        distributed_at: nowIso,
        distribution_notes: notes.trim() || 'Distributed to community recipients.',
      })
      .eq('allocation_id', allocationId)
      .select('*')
      .maybeSingle();

    const updatedDonation = await this.syncAggregateDonationStatus(updAlc.donation_id);
    const event: StatusEvent = {
      id: makeId('evt'),
      donationId: updAlc.donation_id,
      allocationId,
      fromStatus: 'collected',
      toStatus: 'distributed',
      actorRole: 'ngo',
      actorLabel: updAlc.ngo_id,
      note: `Distributed ${bounded} servings. ${notes.trim()}`.trim(),
      timestamp: nowIso,
    };
    await client.from('status_events').insert({
      id: event.id,
      donation_id: event.donationId,
      allocation_id: event.allocationId,
      from_status: event.fromStatus,
      to_status: event.toStatus,
      actor_role: event.actorRole,
      actor_label: event.actorLabel,
      note: event.note,
      timestamp: nowIso,
    });

    return {
      pickup: pckRow ? mapPickup(pckRow) : undefined,
      allocation: mapAllocation(updAlc),
      donation: updatedDonation,
      event,
    };
  }

  async completeAllocation(allocationId: string): Promise<{
    pickup?: Pickup;
    allocation: Allocation;
    donation: Donation;
    event: StatusEvent;
  }> {
    const client = requireClient();
    const nowIso = new Date().toISOString();

    const { data: updAlc, error: alcErr } = await client
      .from('allocations')
      .update({ status: 'completed' })
      .eq('id', allocationId)
      .select('*')
      .single();
    if (alcErr || !updAlc) throw new Error(alcErr?.message ?? 'Allocation not found.');

    const { data: pckRow } = await client
      .from('pickups')
      .update({ completed_at: nowIso })
      .eq('allocation_id', allocationId)
      .select('*')
      .maybeSingle();

    const updatedDonation = await this.syncAggregateDonationStatus(updAlc.donation_id);
    const event: StatusEvent = {
      id: makeId('evt'),
      donationId: updAlc.donation_id,
      allocationId,
      fromStatus: 'distributed',
      toStatus: 'completed',
      actorRole: 'ngo',
      actorLabel: updAlc.ngo_id,
      note: `Closed allocation cycle for ${updAlc.allocated_servings} servings.`,
      timestamp: nowIso,
    };
    await client.from('status_events').insert({
      id: event.id,
      donation_id: event.donationId,
      allocation_id: event.allocationId,
      from_status: event.fromStatus,
      to_status: event.toStatus,
      actor_role: event.actorRole,
      actor_label: event.actorLabel,
      note: event.note,
      timestamp: nowIso,
    });

    return {
      pickup: pckRow ? mapPickup(pckRow) : undefined,
      allocation: mapAllocation(updAlc),
      donation: updatedDonation,
      event,
    };
  }

  async sweepExpiredDonations(_nowMs?: number): Promise<{ expiredIds: string[] }> {
    // Expiry enforcement in production is handled server-side; client filters by expiresAt live.
    return { expiredIds: [] };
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

  async markNotificationsReadInDb(orgId?: string, role?: 'donor' | 'ngo'): Promise<void> {
    const client = requireClient();
    let query = client.from('notifications').update({ read: true }).eq('read', false);
    if (orgId) {
      query = query.or(`recipient_org_id.eq.${orgId},recipient_role.eq.${role ?? 'all'}`);
    } else if (role) {
      query = query.eq('recipient_role', role);
    }
    await query;
  }

  async getSessionAndProfile(): Promise<{ user: User | null; profile: UserProfile | null }> {
    const client = requireClient();
    const { data: sessionData } = await client.auth.getSession();
    const user = sessionData.session?.user ?? null;
    if (!user) return { user: null, profile: null };

    const { data: prof } = await client
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (!prof) return { user, profile: null };
    return {
      user,
      profile: {
        id: prof.id,
        email: prof.email,
        displayName: prof.display_name,
        role: prof.role,
        organizationId: prof.organization_id,
      },
    };
  }

  async signIn(email: string, password: string): Promise<{ user: User; profile: UserProfile | null }> {
    const client = requireClient();
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error || !data.user) {
      throw new Error(error?.message ?? 'Sign-in failed.');
    }
    const { profile } = await this.getSessionAndProfile();
    return { user: data.user, profile };
  }

  async signUp(
    email: string,
    password: string,
  ): Promise<{ user: User | null; needsEmailConfirmation: boolean }> {
    const client = requireClient();
    const { data, error } = await client.auth.signUp({
      email,
      password,
    });
    if (error) {
      throw new Error(error.message);
    }
    if (!data.session || !data.user) {
      return { user: data.user, needsEmailConfirmation: true };
    }

    return { user: data.user, needsEmailConfirmation: false };
  }

  async signOut(): Promise<void> {
    const client = requireClient();
    await client.auth.signOut();
  }

  subscribeToRealtime(onChange: () => void): () => void {
    const client = requireClient();
    const channel: RealtimeChannel = client
      .channel('zerowaste-live-feed')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'donations' }, onChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'allocations' }, onChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pickups' }, onChange)
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }
}
