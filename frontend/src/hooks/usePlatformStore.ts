import type { User } from '@supabase/supabase-js';
import { create } from 'zustand';
import { isSupabaseConfigured } from '@/lib/supabaseClient';
import { createSeedSnapshot } from '@/mocks/seedData';
import type { PlatformSnapshot } from '@/services/contracts';
import {
  createPlatformService,
  DEMO_STORAGE_KEY,
  loadPersistedSnapshot,
  persistSnapshot,
} from '@/services/platformService';
import {
  SupabasePlatformService,
  type UserProfile,
} from '@/services/supabasePlatformService';
import type {
  CollectionVerificationChecklist,
  CreateAllocationInput,
  CreateDonationInput,
  Donation,
  DonationRecommendation,
  ImpactSnapshot,
  OrganizationRole,
  SchedulePickupInput,
} from '@/types/domain';

const mockService = createPlatformService();
const supabaseService = isSupabaseConfigured ? new SupabasePlatformService() : null;

interface PlatformStoreState extends PlatformSnapshot {
  backendMode: 'supabase' | 'demo';
  hydrated: boolean;
  syncError: string | null;
  authUser: User | null;
  authProfile: UserProfile | null;

  activeDonorId: string;
  activeNgoId: string;
  nowMs: number;
  setActiveDonorId: (id: string) => void;
  setActiveNgoId: (id: string) => void;
  tickClock: (nowMs?: number, forceUpdate?: boolean) => Promise<void>;

  initSupabase: () => Promise<void>;
  refreshFromSupabase: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (params: {
    email: string;
    password: string;
    displayName: string;
    role: OrganizationRole;
    organizationId: string;
  }) => Promise<{ needsEmailConfirmation: boolean }>;
  signOut: () => Promise<void>;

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

let realtimeUnsubscribe: (() => void) | null = null;

export const usePlatformStore = create<PlatformStoreState>((set, get) => {
  const initial = mockService.getState();

  const syncFromMock = () => {
    const next = mockService.getState();
    persistSnapshot(next);
    set({ ...next });
  };

  const canWriteLive = () => Boolean(supabaseService && get().authProfile);

  const syncLiveSnapshot = async () => {
    if (!supabaseService) return;
    const snap = await supabaseService.loadSnapshot();
    set({ ...snap, hydrated: true, syncError: null });
  };

  return {
    ...initial,
    backendMode: isSupabaseConfigured ? 'supabase' : 'demo',
    hydrated: !isSupabaseConfigured,
    syncError: null,
    authUser: null,
    authProfile: null,

    activeDonorId: 'donor-deccan',
    activeNgoId: 'ngo-seva',
    nowMs: Date.now(),

    setActiveDonorId: (id) => set({ activeDonorId: id }),
    setActiveNgoId: (id) => set({ activeNgoId: id }),

    initSupabase: async () => {
      if (!supabaseService) return;
      try {
        const [snap, session] = await Promise.all([
          supabaseService.loadSnapshot(),
          supabaseService.getSessionAndProfile(),
        ]);
        mockService.setState(snap);

        set((prev) => ({
          ...snap,
          hydrated: true,
          syncError: null,
          authUser: session.user,
          authProfile: session.profile,
          activeDonorId:
            session.profile?.role === 'donor' ? session.profile.organizationId : prev.activeDonorId,
          activeNgoId:
            session.profile?.role === 'ngo' ? session.profile.organizationId : prev.activeNgoId,
        }));

        if (!realtimeUnsubscribe) {
          realtimeUnsubscribe = supabaseService.subscribeToRealtime(() => {
            void get().refreshFromSupabase();
          });
        }
      } catch (err) {
        set({
          hydrated: true,
          syncError: err instanceof Error ? err.message : 'Unable to connect to Supabase.',
        });
      }
    },

    refreshFromSupabase: async () => {
      if (!supabaseService) return;
      try {
        await syncLiveSnapshot();
      } catch {
        // Keep current UI state on transient realtime refresh error
      }
    },

    signIn: async (email, password) => {
      if (!supabaseService) throw new Error('Supabase is not configured.');
      const { user, profile } = await supabaseService.signIn(email, password);
      set((prev) => ({
        authUser: user,
        authProfile: profile,
        activeDonorId: profile?.role === 'donor' ? profile.organizationId : prev.activeDonorId,
        activeNgoId: profile?.role === 'ngo' ? profile.organizationId : prev.activeNgoId,
      }));
      await syncLiveSnapshot();
    },

    signUp: async (params) => {
      if (!supabaseService) throw new Error('Supabase is not configured.');
      const res = await supabaseService.signUp(params);
      if (!res.needsEmailConfirmation) {
        set((prev) => ({
          authUser: res.user,
          authProfile: res.profile,
          activeDonorId:
            res.profile?.role === 'donor' ? res.profile.organizationId : prev.activeDonorId,
          activeNgoId:
            res.profile?.role === 'ngo' ? res.profile.organizationId : prev.activeNgoId,
        }));
        await syncLiveSnapshot();
      }
      return { needsEmailConfirmation: res.needsEmailConfirmation };
    },

    signOut: async () => {
      if (!supabaseService) return;
      await supabaseService.signOut();
      set({ authUser: null, authProfile: null });
    },

    tickClock: async (nowMs = Date.now(), forceUpdate = true) => {
      if (canWriteLive() && supabaseService) {
        if (forceUpdate) set({ nowMs });
        return;
      }
      const { expiredIds } = await mockService.sweepExpiredDonations(nowMs);
      if (expiredIds.length > 0) {
        const next = mockService.getState();
        persistSnapshot(next);
        set({ ...next, nowMs });
      } else if (forceUpdate) {
        set({ nowMs });
      }
    },

    createDonation: async (input) => {
      if (canWriteLive() && supabaseService) {
        const { donation } = await supabaseService.createDonation(input);
        await syncLiveSnapshot();
        return donation;
      }
      const { donation } = await mockService.createDonation(input);
      syncFromMock();
      return donation;
    },

    reviewFlaggedDonation: async (params) => {
      if (canWriteLive() && supabaseService) {
        const { donation } = await supabaseService.reviewFlaggedDonation(params);
        await syncLiveSnapshot();
        return donation;
      }
      const { donation } = await mockService.reviewFlaggedDonation(params);
      syncFromMock();
      return donation;
    },

    cancelDonation: async (donationId, reason) => {
      if (canWriteLive() && supabaseService) {
        await supabaseService.cancelDonation(donationId, reason);
        await syncLiveSnapshot();
        return;
      }
      await mockService.cancelDonation(donationId, reason);
      syncFromMock();
    },

    reserveAllocation: async (input) => {
      if (canWriteLive() && supabaseService) {
        await supabaseService.reserveAllocation(input);
        await syncLiveSnapshot();
        return;
      }
      await mockService.reserveAllocation(input);
      syncFromMock();
    },

    schedulePickup: async (input) => {
      if (canWriteLive() && supabaseService) {
        await supabaseService.schedulePickup(input);
        await syncLiveSnapshot();
        return;
      }
      await mockService.schedulePickup(input);
      syncFromMock();
    },

    completeCollection: async (pickupId, checklist) => {
      if (canWriteLive() && supabaseService) {
        await supabaseService.completeCollection(pickupId, checklist);
        await syncLiveSnapshot();
        return;
      }
      await mockService.completeCollection(pickupId, checklist);
      syncFromMock();
    },

    markPickupUnsuccessful: async (pickupId, reason) => {
      if (canWriteLive() && supabaseService) {
        await supabaseService.markPickupUnsuccessful(pickupId, reason);
        await syncLiveSnapshot();
        return;
      }
      await mockService.markPickupUnsuccessful(pickupId, reason);
      syncFromMock();
    },

    recordDistribution: async (allocationId, distributedServings, notes) => {
      if (canWriteLive() && supabaseService) {
        await supabaseService.recordDistribution(allocationId, distributedServings, notes);
        await syncLiveSnapshot();
        return;
      }
      await mockService.recordDistribution(allocationId, distributedServings, notes);
      syncFromMock();
    },

    completeAllocation: async (allocationId) => {
      if (canWriteLive() && supabaseService) {
        await supabaseService.completeAllocation(allocationId);
        await syncLiveSnapshot();
        return;
      }
      await mockService.completeAllocation(allocationId);
      syncFromMock();
    },

    getRecommendationsForActiveNgo: async () => {
      if (supabaseService) {
        return supabaseService.getRecommendationsForNgo(get().activeNgoId);
      }
      return mockService.getRecommendationsForNgo(get().activeNgoId);
    },

    getImpactSnapshot: () => {
      const state = get();
      const target = supabaseService ?? mockService;
      return target.computeImpactSnapshot({
        organizations: state.organizations,
        donations: state.donations,
        allocations: state.allocations,
        pickups: state.pickups,
        statusEvents: state.statusEvents,
        notifications: state.notifications,
      });
    },

    markNotificationsRead: (role) => {
      if (canWriteLive() && supabaseService) {
        const profile = get().authProfile;
        void supabaseService.markNotificationsReadInDb(profile?.organizationId, role).then(() => {
          void syncLiveSnapshot();
        });
      }
      const current = mockService.getState();
      const updatedNotifications = current.notifications.map((n) =>
        !role || n.recipientRole === role || n.recipientRole === 'all'
          ? { ...n, read: true }
          : n,
      );
      mockService.setState({ ...current, notifications: updatedNotifications });
      syncFromMock();
    },

    resetDemoState: () => {
      const fresh = createSeedSnapshot();
      mockService.setState(fresh);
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

// Real-time cross-tab synchronization for local demo sandbox mode
if (typeof window !== 'undefined' && !isSupabaseConfigured) {
  window.addEventListener('storage', (event: StorageEvent) => {
    if (event.key !== DEMO_STORAGE_KEY || !event.newValue) return;
    const synced = loadPersistedSnapshot();
    mockService.setState(synced);
    usePlatformStore.setState({ ...synced, nowMs: Date.now() });
  });
}
