import { describe, expect, it } from 'vitest';
import { evaluatePreliminaryScreening, SCREENING_SAFETY_DISCLAIMER } from '@/lib/screening';
import {
  canTransitionAllocation,
  canTransitionDonation,
  deriveDonationStatusFromAllocations,
  mapAllocationStatusToDisplay,
  mapDonationStatusToDisplay,
  validateAllocationRequest,
} from '@/lib/lifecycle';
import { computeRecommendationsForNgo, evaluateRecommendation, haversineDistanceKm } from '@/lib/matching';
import { createSeedSnapshot } from '@/mocks/seedData';
import { MockPlatformService } from '@/services/mockPlatformService';

describe('ZeroWaste domain & lifecycle rules', () => {
  it('marks fresh hot-held cooked meals as eligible_for_consideration with safety disclaimer', () => {
    const now = Date.now();
    const res = evaluatePreliminaryScreening(
      {
        category: 'cooked_meals',
        storageCondition: 'hot_held_above_60c',
        preparedAt: new Date(now - 45 * 60_000).toISOString(),
        pickupWindowStart: new Date(now + 15 * 60_000).toISOString(),
        pickupWindowEnd: new Date(now + 120 * 60_000).toISOString(),
        expiresAt: new Date(now + 150 * 60_000).toISOString(),
        totalServings: 60,
        handlingNotes: 'Sealed in insulated stainless Cambro carriers.',
        allergens: ['dairy'],
      },
      now,
    );

    expect(res.outcome).toBe('eligible_for_consideration');
    expect(res.disclaimer).toBe(SCREENING_SAFETY_DISCLAIMER);
  });

  it('flags borderline hot-held cooked meals (3.1h) as requires_review', () => {
    const now = Date.now();
    const res = evaluatePreliminaryScreening(
      {
        category: 'cooked_meals',
        storageCondition: 'hot_held_above_60c',
        preparedAt: new Date(now - 3.1 * 3_600_000).toISOString(),
        pickupWindowStart: new Date(now + 15 * 60_000).toISOString(),
        pickupWindowEnd: new Date(now + 90 * 60_000).toISOString(),
        expiresAt: new Date(now + 100 * 60_000).toISOString(),
        totalServings: 40,
        handlingNotes: 'Held in banquet cabinet; requires dock temperature check.',
        allergens: [],
      },
      now,
    );

    expect(res.outcome).toBe('requires_review');
  });

  it('marks ambient-stored cooked meals as ineligible', () => {
    const now = Date.now();
    const res = evaluatePreliminaryScreening(
      {
        category: 'cooked_meals',
        storageCondition: 'ambient_dry',
        preparedAt: new Date(now - 30 * 60_000).toISOString(),
        pickupWindowStart: new Date(now + 15 * 60_000).toISOString(),
        pickupWindowEnd: new Date(now + 90 * 60_000).toISOString(),
        expiresAt: new Date(now + 100 * 60_000).toISOString(),
        totalServings: 40,
        handlingNotes: 'Left on counter.',
        allergens: [],
      },
      now,
    );

    expect(res.outcome).toBe('ineligible');
  });

  it('prevents over-allocation beyond remaining servings or NGO capacity', () => {
    const snap = createSeedSnapshot();
    const openDonation = snap.donations.find((d) => d.id === 'don-101')!;
    const eastsideNgo = snap.organizations.find((o) => o.id === 'ngo-eastside')!; // 110 daily cap

    const overDonation = validateAllocationRequest(
      openDonation,
      eastsideNgo,
      openDonation.remainingServings + 10,
      snap.allocations,
    );
    expect(overDonation.valid).toBe(false);

    const zeroServings = validateAllocationRequest(
      openDonation,
      eastsideNgo,
      0,
      snap.allocations,
    );
    expect(zeroServings.valid).toBe(false);

    const validPartial = validateAllocationRequest(
      openDonation,
      eastsideNgo,
      40,
      snap.allocations,
    );
    expect(validPartial.valid).toBe(true);
  });

  it('keeps multi-recipient donation out of collected state when remainingServings > 0', () => {
    const snap = createSeedSnapshot();
    const partialDon = { ...snap.donations.find((d) => d.id === 'don-102')!, remainingServings: 55 };
    const collectedPartialAllocation = [
      {
        id: 'alc-test',
        donationId: partialDon.id,
        ngoId: 'ngo-harborview',
        allocatedServings: 65,
        status: 'collected' as const,
        reservedAt: new Date().toISOString(),
      },
    ];
    expect(deriveDonationStatusFromAllocations(partialDon, collectedPartialAllocation)).toBe('allocated');
  });

  it('enforces valid state machine transitions', () => {
    expect(canTransitionDonation('available', 'allocated')).toBe(true);
    expect(canTransitionDonation('available', 'distributed')).toBe(false);
    expect(canTransitionAllocation('reserved', 'pickup_scheduled')).toBe(true);
    expect(canTransitionAllocation('reserved', 'completed')).toBe(false);
  });

  it('produces deterministic 7-factor explainable recommendations', () => {
    const snap = createSeedSnapshot();
    const seva = snap.organizations.find((o) => o.id === 'ngo-seva')!;
    const recs = computeRecommendationsForNgo(
      seva,
      snap.donations,
      snap.organizations,
      snap.allocations,
    );
    expect(recs.length).toBeGreaterThan(0);
    expect(recs[0]!.factors).toHaveLength(7);
    expect(recs[0]!.methodology).toBe('deterministic_weighted_heuristic_demo');
  });

  it('executes full end-to-end donation -> allocation -> pickup -> collection -> distribution -> completion lifecycle', async () => {
    const now = Date.now();
    const service = new MockPlatformService(createSeedSnapshot(now));

    const { donation } = await service.createDonation({
      donorId: 'donor-deccan',
      title: 'Evening khichdi & vegetable curry',
      category: 'cooked_meals',
      quantityValue: 20,
      quantityUnit: 'kg',
      totalServings: 60,
      preparedAt: new Date(now - 30 * 60_000).toISOString(),
      pickupWindowStart: new Date(now + 10 * 60_000).toISOString(),
      pickupWindowEnd: new Date(now + 120 * 60_000).toISOString(),
      expiresAt: new Date(now + 150 * 60_000).toISOString(),
      storageCondition: 'hot_held_above_60c',
      allergens: [],
      dietaryTags: ['vegetarian'],
      locationLabel: '42 Millers Rd, Loading Bay B',
      handlingNotes: 'Insulated steel cambro pans sealed.',
    });

    expect(donation.status).toBe('available');

    const { allocation, donation: afterReserve } = await service.reserveAllocation({
      donationId: donation.id,
      ngoId: 'ngo-seva',
      requestedServings: 60,
    });
    expect(afterReserve.remainingServings).toBe(0);
    expect(afterReserve.status).toBe('allocated');

    const { pickup, donation: afterSchedule } = await service.schedulePickup({
      allocationId: allocation.id,
      scheduledFor: new Date(now + 30 * 60_000).toISOString(),
      vehicleType: 'insulated_van',
      courierName: 'Ananya Menon',
      insulatedContainersCount: 2,
    });
    expect(afterSchedule.status).toBe('pickup_scheduled');

    const { donation: afterCollect } = await service.completeCollection(pickup.id, {
      temperatureChecked: true,
      packagingIntact: true,
      allergensConfirmed: true,
      verifierName: 'Ananya Menon',
    });
    expect(afterCollect.status).toBe('collected');

    const { donation: afterDist } = await service.recordDistribution(
      allocation.id,
      60,
      'Distributed at evening meal counter.',
    );
    expect(afterDist.status).toBe('distributed');

    const { donation: afterComplete } = await service.completeAllocation(allocation.id);
    expect(afterComplete.status).toBe('completed');
  });

  it('cancelling a donation also cancels scheduled pickups and notifies affected NGOs', async () => {
    const now = Date.now();
    const service = new MockPlatformService(createSeedSnapshot(now));

    const { donation } = await service.createDonation({
      donorId: 'donor-deccan',
      title: 'Chapati & vegetable korma',
      category: 'cooked_meals',
      quantityValue: 18,
      quantityUnit: 'kg',
      totalServings: 50,
      preparedAt: new Date(now - 30 * 60_000).toISOString(),
      pickupWindowStart: new Date(now + 10 * 60_000).toISOString(),
      pickupWindowEnd: new Date(now + 120 * 60_000).toISOString(),
      expiresAt: new Date(now + 150 * 60_000).toISOString(),
      storageCondition: 'hot_held_above_60c',
      allergens: [],
      dietaryTags: ['vegetarian'],
      locationLabel: 'Loading Bay B',
      handlingNotes: 'Packed in insulated Cambro food carriers.',
    });

    const { allocation } = await service.reserveAllocation({
      donationId: donation.id,
      ngoId: 'ngo-seva',
      requestedServings: 30,
    });

    const { pickup } = await service.schedulePickup({
      allocationId: allocation.id,
      scheduledFor: new Date(now + 30 * 60_000).toISOString(),
      vehicleType: 'insulated_van',
      courierName: 'Ananya Menon',
      insulatedContainersCount: 2,
    });

    await service.cancelDonation(donation.id, 'Consumed in campus service');
    const state = service.getState();

    expect(state.donations.find((d) => d.id === donation.id)?.status).toBe('cancelled');
    expect(state.allocations.find((a) => a.id === allocation.id)?.status).toBe('cancelled');
    expect(state.pickups.find((p) => p.id === pickup.id)?.status).toBe('cancelled');
    expect(
      state.notifications.some(
        (n) => n.donationId === donation.id && n.recipientOrgId === 'ngo-seva',
      ),
    ).toBe(true);
  });

  it('validates pickup windows and handles unsuccessful pickup & expiry sweeps accurately', async () => {
    const now = Date.now();
    const service = new MockPlatformService(createSeedSnapshot(now));

    const { donation } = await service.createDonation({
      donorId: 'donor-deccan',
      title: 'Vegetable pulao trays',
      category: 'cooked_meals',
      quantityValue: 12,
      quantityUnit: 'kg',
      totalServings: 40,
      preparedAt: new Date(now - 20 * 60_000).toISOString(),
      pickupWindowStart: new Date(now + 15 * 60_000).toISOString(),
      pickupWindowEnd: new Date(now + 90 * 60_000).toISOString(),
      expiresAt: new Date(now + 120 * 60_000).toISOString(),
      storageCondition: 'hot_held_above_60c',
      allergens: ['shellfish'],
      dietaryTags: [],
      locationLabel: 'Loading Bay B',
      handlingNotes: 'Sealed hot pans; verify dock temperature.',
    });

    // Check avoided allergen match & bounded suggested allocation text
    const seva = service.getState().organizations.find((o) => o.id === 'ngo-seva')!;
    const recs = await service.getRecommendationsForNgo(seva.id);
    const rec = recs.find((r) => r.donationId === donation.id)!;
    expect(rec.avoidedAllergenMatches).toEqual(['shellfish']);

    const { allocation } = await service.reserveAllocation({
      donationId: donation.id,
      ngoId: 'ngo-seva',
      requestedServings: 40,
    });

    // Reject pickup outside window
    await expect(
      service.schedulePickup({
        allocationId: allocation.id,
        scheduledFor: new Date(now + 150 * 60_000).toISOString(),
        vehicleType: 'insulated_van',
        courierName: 'Ananya Menon',
        insulatedContainersCount: 2,
      }),
    ).rejects.toThrow(/deadline|window/i);

    const { pickup } = await service.schedulePickup({
      allocationId: allocation.id,
      scheduledFor: new Date(now + 30 * 60_000).toISOString(),
      vehicleType: 'insulated_van',
      courierName: 'Ananya Menon',
      insulatedContainersCount: 2,
    });

    // Unsuccessful pickup while window is open restores remaining servings
    const { donation: afterFail } = await service.markPickupUnsuccessful(
      pickup.id,
      'Courier delayed by traffic',
    );
    expect(afterFail.remainingServings).toBe(40);
    expect(afterFail.status).toBe('available');

    // Sweep past expiry transitions donation to expired
    const { expiredIds } = await service.sweepExpiredDonations(now + 125 * 60_000);
    expect(expiredIds).toContain(donation.id);
    expect(service.getState().donations.find((d) => d.id === donation.id)?.status).toBe('expired');
  });

  it('computes Haversine distances accurately and falls back to schematic distance when coordinates are absent', () => {
    // Indiranagar to Koramangala in Bengaluru (~5.1 km great-circle distance)
    const km = haversineDistanceKm(12.9784, 77.6408, 12.9352, 77.6245);
    expect(km).toBeGreaterThanOrEqual(4.5);
    expect(km).toBeLessThanOrEqual(5.8);

    const seed = createSeedSnapshot();
    const donorWithCoords = seed.organizations.find((o) => o.role === 'donor')!;
    const ngoWithCoords = seed.organizations.find((o) => o.role === 'ngo')!;
    const sampleDonation = seed.donations[0]!;

    const realRec = evaluateRecommendation(
      ngoWithCoords,
      sampleDonation,
      donorWithCoords,
      seed.allocations,
    );
    expect(realRec.factors.find((f) => f.key === 'distance')?.explanation).toContain('km away');

    const donorWithoutCoords = { ...donorWithCoords, lat: undefined, lng: undefined };
    const fallbackRec = evaluateRecommendation(
      ngoWithCoords,
      sampleDonation,
      donorWithoutCoords,
      seed.allocations,
    );
    expect(fallbackRec.factors.find((f) => f.key === 'distance')?.explanation).toContain(
      'estimated distance',
    );
  });

  it('maps all 14 donation statuses and 7 allocation statuses to the simplified 4-stage display model', () => {
    const expectedDonations: Record<string, string> = {
      created: 'Posted',
      screening: 'Posted',
      requires_review: 'Posted',
      available: 'Posted',
      matched: 'Claimed',
      allocated: 'Claimed',
      pickup_scheduled: 'Claimed',
      collected: 'Picked up',
      distributed: 'Delivered',
      completed: 'Delivered',
      cancelled: 'Cancelled',
      ineligible: 'Cancelled',
      pickup_unsuccessful: 'Cancelled',
      expired: 'Expired',
    };

    for (const [status, expectedLabel] of Object.entries(expectedDonations)) {
      const mapped = mapDonationStatusToDisplay(status as Parameters<typeof mapDonationStatusToDisplay>[0]);
      expect(mapped.label).toBe(expectedLabel);
      if (status === 'requires_review') {
        expect(mapped.needsReview).toBe(true);
      }
    }

    const expectedAllocations: Record<string, string> = {
      reserved: 'Claimed',
      pickup_scheduled: 'Claimed',
      collected: 'Picked up',
      distributed: 'Delivered',
      completed: 'Delivered',
      cancelled: 'Cancelled',
      pickup_unsuccessful: 'Cancelled',
    };

    for (const [status, expectedLabel] of Object.entries(expectedAllocations)) {
      const mapped = mapAllocationStatusToDisplay(
        status as Parameters<typeof mapAllocationStatusToDisplay>[0],
      );
      expect(mapped.label).toBe(expectedLabel);
    }
  });

  it('registers donor and NGO organizations with coordinates in MockPlatformService', async () => {
    const service = new MockPlatformService(createSeedSnapshot());

    const donorRes = await service.registerOrganization({
      role: 'donor',
      name: 'Malleswaram Tiffin Room',
      institutionType: 'Restaurant',
      addressLabel: 'Sampige Rd, Malleswaram',
      neighborhood: 'Malleswaram',
      lat: 13.0068,
      lng: 77.5692,
      contactName: 'Raghavendra Rao',
      contactPhone: '+91 98450 11223',
      displayName: 'Raghavendra Rao',
    });

    expect(donorRes.organization.lat).toBe(13.0068);
    expect(donorRes.profile.role).toBe('donor');
    expect(donorRes.profile.organizationId).toBe(donorRes.organization.id);

    const ngoRes = await service.registerOrganization({
      role: 'ngo',
      name: 'Jayanagar Hunger Relief',
      institutionType: 'NGO / Shelter',
      addressLabel: '4th Block, Jayanagar',
      neighborhood: 'Jayanagar',
      lat: 12.9299,
      lng: 77.5824,
      contactName: 'Deepa Kulkarni',
      contactPhone: '+91 98450 44556',
      displayName: 'Deepa Kulkarni',
      dailyCapacityServings: 180,
      acceptedCategories: ['cooked_meals', 'bakery_pastry'],
      dietaryCapabilities: ['vegetarian'],
      operatingStartHour: 8,
      operatingEndHour: 21,
      hasColdChainTransport: true,
    });

    expect(ngoRes.organization.dailyCapacityServings).toBe(180);
    expect(ngoRes.profile.role).toBe('ngo');

    await expect(
      service.registerOrganization({
        role: 'ngo',
        name: 'Broken Capacity NGO',
        institutionType: 'NGO / Shelter',
        addressLabel: 'Bengaluru',
        neighborhood: 'Central',
        lat: 12.9716,
        lng: 77.5946,
        contactName: 'Test User',
        contactPhone: '+91 90000 00000',
        displayName: 'Test User',
        dailyCapacityServings: 0,
      }),
    ).rejects.toThrow(/capacity/i);
  });
});
