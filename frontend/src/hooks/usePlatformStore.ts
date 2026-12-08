import { create } from 'zustand';
import { createSeedSnapshot } from '@/mocks/seedData';
import type { PlatformSnapshot } from '@/services/contracts';
import {
  createPlatformService,
  DEMO_STORAGE_KEY,
  loadPersistedSnapshot,
  persistSnapshot,
} from '@/services/platformService';
import type {
  CollectionVerificationChecklist,
  CreateAllocationInput,
  CreateDonationInput,
  Donation,
  DonationRecommendation,
  ImpactSnapshot,
  SchedulePickupInput,
} from '@/types/domain';

const service = createPlatformService();

interface PlatformStoreState extends PlatformSnapshot {
  activeDonorId: string;
  activeNgoId: string;
  nowMs: number;
  setActiveDonorId: (id: string) => void;
  setActiveNgoId: (id: string) => void;
  tickClock: (nowMs?: number, forceUpdate?: boolean) => Promise<void>;

  createDonation: (input: CreateDonationInput) => Promise<Donation>;
  reviewFlaggedDonation: (params: {
    donationId: string;
    decision: 'approve_to_available' | 'mark_ineligible';
    reviewerName: string;
    notes: string;
  }) => Promise<Donation>;
  cancelDonation: (donationId: string, reason: string) => Promise<void>;

  reserveAllocation: (input: CreateAllocationInput) => Promise<void>;
  schedulePickup: (input: SchedulePickupInput) => Promise<void>;
  completeCollection: (pickupId: string, checklist: CollectionVerificationChecklist) => Promise<void>;
  markPickupUnsuccessful: (pickupId: string, reason: string) => Promise<void>;
  recordDistribution: (allocationId: string, distributedServings: number, notes: string) => Promise<void>;
  completeAllocation: (allocationId: string) => Promise<void>;

  getRecommendationsForActiveNgo: () => Promise<DonationRecommendation[]>;
  getImpactSnapshot: () => ImpactSnapshot;
  markNotificationsRead: (role?: 'donor' | 'ngo') => void;
  resetDemoState: () => void;
}

export const usePlatformStore = create<PlatformStoreState>((set, get) => {
  const initial = service.getState();

  const syncFromService = () => {
    const next = service.getState();
    persistSnapshot(next);
    set({ ...next });
  };

  return {
    ...initial,
    activeDonorId: 'donor-deccan',
    activeNgoId: 'ngo-seva',
    nowMs: Date.now(),

    setActiveDonorId: (id) => set({ activeDonorId: id }),
    setActiveNgoId: (id) => set({ activeNgoId: id }),

    tickClock: async (nowMs = Date.now(), forceUpdate = true) => {
      const { expiredIds } = await service.sweepExpiredDonations(nowMs);
      if (expiredIds.length > 0) {
        const next = service.getState();
        persistSnapshot(next);
        set({ ...next, nowMs });
      } else if (forceUpdate) {
        set({ nowMs });
      }
    },

    createDonation: async (input) => {
      const { donation } = await service.createDonation(input);
      syncFromService();
      return donation;
    },

    reviewFlaggedDonation: async (params) => {
      const { donation } = await service.reviewFlaggedDonation(params);
      syncFromService();
      return donation;
    },

    cancelDonation: async (donationId, reason) => {
      await service.cancelDonation(donationId, reason);
      syncFromService();
    },

    reserveAllocation: async (input) => {
      await service.reserveAllocation(input);
      syncFromService();
    },

    schedulePickup: async (input) => {
      await service.schedulePickup(input);
      syncFromService();
    },

    completeCollection: async (pickupId, checklist) => {
      await service.completeCollection(pickupId, checklist);
      syncFromService();
    },

    markPickupUnsuccessful: async (pickupId, reason) => {
      await service.markPickupUnsuccessful(pickupId, reason);
      syncFromService();
    },

    recordDistribution: async (allocationId, distributedServings, notes) => {
      await service.recordDistribution(allocationId, distributedServings, notes);
      syncFromService();
    },

    completeAllocation: async (allocationId) => {
      await service.completeAllocation(allocationId);
      syncFromService();
    },

    getRecommendationsForActiveNgo: async () => {
      return service.getRecommendationsForNgo(get().activeNgoId);
    },

    getImpactSnapshot: () => {
      const state = get();
      return service.computeImpactSnapshot({
        organizations: state.organizations,
        donations: state.donations,
        allocations: state.allocations,
        pickups: state.pickups,
        statusEvents: state.statusEvents,
        notifications: state.notifications,
      });
    },

    markNotificationsRead: (role) => {
      const current = service.getState();
      const updatedNotifications = current.notifications.map((n) =>
        !role || n.recipientRole === role || n.recipientRole === 'all'
          ? { ...n, read: true }
          : n,
      );
      service.setState({ ...current, notifications: updatedNotifications });
      syncFromService();
    },

    resetDemoState: () => {
      const fresh = createSeedSnapshot();
      service.setState(fresh);
      persistSnapshot(fresh);
      set({
        ...fresh,
        activeDonorId: 'donor-deccan',
        activeNgoId: 'ngo-seva',
        nowMs: Date.now(),
      });
    },
  };
});

// Real-time cross-tab synchronization when Donor & NGO portals run in separate tabs
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event: StorageEvent) => {
    if (event.key !== DEMO_STORAGE_KEY || !event.newValue) return;
    const synced = loadPersistedSnapshot();
    service.setState(synced);
    usePlatformStore.setState({ ...synced, nowMs: Date.now() });
  });
}
