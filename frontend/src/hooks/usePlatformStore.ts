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
  consumePendingOrganization,
  stashPendingOrganization,
  SupabasePlatformService,
} from '@/services/supabasePlatformService';
import type {
  CollectionVerificationChecklist,
  CreateAllocationInput,
  CreateDonationInput,
  Donation,
  DonationRecommendation,
  ImpactSnapshot,
  OrganizationRole,
  RegisterOrganizationInput,
  SchedulePickupInput,
  UserProfile,
} from '@/types/domain';

const DEMO_PROFILE_KEY = 'zerowaste_demo_profile_v1';

function loadDemoProfile(): UserProfile | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(DEMO_PROFILE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as UserProfile;
  } catch {
    return null;
  }
}

function persistDemoProfile(profile: UserProfile | null): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (!profile) {
      window.localStorage.removeItem(DEMO_PROFILE_KEY);
    } else {
      window.localStorage.setItem(DEMO_PROFILE_KEY, JSON.stringify(profile));
    }
  } catch {
    // Ignore storage failures
  }
}

const mockService = createPlatformService();
const supabaseService = isSupabaseConfigured ? new SupabasePlatformService() : null;

interface PlatformStoreState extends PlatformSnapshot {
  backendMode: 'supabase' | 'demo';
  hydrated: boolean;
  authLoading: boolean;
  syncError: string | null;
  authUser: User | null;
  profile: UserProfile | null;
  /** Back-compat alias kept synced with profile for AppShell until Phase 3 */
  authProfile: UserProfile | null;

  activeDonorId: string;
  activeNgoId: string;
  nowMs: number;
  setActiveDonorId: (id: string) => void;
  setActiveNgoId: (id: string) => void;
  tickClock: (nowMs?: number, forceUpdate?: boolean) => Promise<void>;

  initSupabase: () => Promise<void>;
  refreshFromSupabase: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<UserProfile | null>;
  signUpWithOrganization: (params: {
    email: string;
    password: string;
    org: RegisterOrganizationInput;
  }) => Promise<{ needsEmailConfirmation: boolean; profile: UserProfile | null }>;
  completePendingRegistration: (org: RegisterOrganizationInput) => Promise<UserProfile>;
  enterDemoRole: (role: OrganizationRole) => UserProfile;
  exitSession: () => Promise<void>;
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
  const initialDemoProfile = isSupabaseConfigured ? null : loadDemoProfile();

  const syncFromMock = () => {
    const next = mockService.getState();
    persistSnapshot(next);
    set({ ...next });
  };

  const canWriteLive = () => {
    const p = get().profile;
    return Boolean(supabaseService && p && !p.isDemo);
  };

  const syncLiveSnapshot = async () => {
    if (!supabaseService) return;
    const snap = await supabaseService.loadSnapshot();
    set({ ...snap, hydrated: true, syncError: null });
  };

  const applyProfileState = (profile: UserProfile | null, user: User | null = get().authUser) => {
    if (profile?.isDemo) {
      persistDemoProfile(profile);
    } else if (profile) {
      persistDemoProfile(null);
    }
    set((prev) => ({
      authUser: user,
      profile,
      authProfile: profile,
      authLoading: false,
      activeDonorId: profile?.role === 'donor' ? profile.organizationId : prev.activeDonorId,
      activeNgoId: profile?.role === 'ngo' ? profile.organizationId : prev.activeNgoId,
    }));
  };

  return {
    ...initial,
    backendMode: isSupabaseConfigured ? 'supabase' : 'demo',
    hydrated: !isSupabaseConfigured,
    authLoading: isSupabaseConfigured && !initialDemoProfile,
    syncError: null,
    authUser: null,
    profile: initialDemoProfile,
    authProfile: initialDemoProfile,

    activeDonorId: initialDemoProfile?.role === 'donor' ? initialDemoProfile.organizationId : 'donor-deccan',
    activeNgoId: initialDemoProfile?.role === 'ngo' ? initialDemoProfile.organizationId : 'ngo-seva',
    nowMs: Date.now(),

    setActiveDonorId: (id) => {
      const current = get().profile;
      const org = get().organizations.find((o) => o.id === id && o.role === 'donor');
      if (current?.isDemo && current.role === 'donor' && org) {
        applyProfileState({
          ...current,
          displayName: org.contactName,
          organizationId: org.id,
        });
      }
      set({ activeDonorId: id });
    },

    setActiveNgoId: (id) => {
      const current = get().profile;
      const org = get().organizations.find((o) => o.id === id && o.role === 'ngo');
      if (current?.isDemo && current.role === 'ngo' && org) {
        applyProfileState({
          ...current,
          displayName: org.contactName,
          organizationId: org.id,
        });
      }
      set({ activeNgoId: id });
    },

    initSupabase: async () => {
      if (!supabaseService) {
        set({ hydrated: true, authLoading: false });
        return;
      }
      try {
        const [snap, session] = await Promise.all([
          supabaseService.loadSnapshot(),
          supabaseService.getSessionAndProfile(),
        ]);
        mockService.setState(snap);

        let resolvedProfile = session.profile;
        if (session.user && !resolvedProfile) {
          const pending = consumePendingOrganization(session.user.email);
          if (pending) {
            const reg = await supabaseService.registerOrganization(pending);
            resolvedProfile = reg.profile;
          }
        }

        const fallbackDemo = !session.user ? loadDemoProfile() : null;
        const activeProfile = resolvedProfile ?? fallbackDemo;
        const latestSnap =
          resolvedProfile && !session.profile ? await supabaseService.loadSnapshot() : snap;

        set((prev) => ({
          ...latestSnap,
          hydrated: true,
          authLoading: false,
          syncError: null,
          authUser: session.user,
          profile: activeProfile,
          authProfile: activeProfile,
          activeDonorId:
            activeProfile?.role === 'donor' ? activeProfile.organizationId : prev.activeDonorId,
          activeNgoId:
            activeProfile?.role === 'ngo' ? activeProfile.organizationId : prev.activeNgoId,
        }));

        if (!realtimeUnsubscribe) {
          realtimeUnsubscribe = supabaseService.subscribeToRealtime(() => {
            void get().refreshFromSupabase();
          });
        }
      } catch (err) {
        const fallbackDemo = loadDemoProfile();
        set({
          hydrated: true,
          authLoading: false,
          profile: fallbackDemo,
          authProfile: fallbackDemo,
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
      if (!supabaseService) {
        const org = get().organizations.find((o) => o.role === 'donor')!;
        const demoProfile: UserProfile = {
          id: 'demo-signin',
          email: email.trim() || 'demo@zerowaste.local',
          displayName: email.split('@')[0] || org.contactName,
          role: 'donor',
          organizationId: org.id,
          isDemo: true,
        };
        applyProfileState(demoProfile, null);
        return demoProfile;
      }

      const { user, profile: initialProfile } = await supabaseService.signIn(email, password);
      let resolvedProfile = initialProfile;
      if (!resolvedProfile) {
        const pending = consumePendingOrganization(user.email ?? email);
        if (pending) {
          const reg = await supabaseService.registerOrganization(pending);
          resolvedProfile = reg.profile;
        }
      }

      applyProfileState(resolvedProfile, user);
      await syncLiveSnapshot();
      return resolvedProfile;
    },

    signUpWithOrganization: async ({ email, password, org }) => {
      if (!supabaseService) {
        const { organization, profile } = await mockService.registerOrganization(org);
        const next = mockService.getState();
        persistSnapshot(next);
        set({ ...next });
        const namedProfile: UserProfile = {
          ...profile,
          email: email.trim() || 'demo@zerowaste.local',
          isDemo: true,
        };
        applyProfileState(namedProfile, null);
        set({
          activeDonorId: organization.role === 'donor' ? organization.id : get().activeDonorId,
          activeNgoId: organization.role === 'ngo' ? organization.id : get().activeNgoId,
        });
        return { needsEmailConfirmation: false, profile: namedProfile };
      }

      const res = await supabaseService.signUp(email, password);
      if (res.needsEmailConfirmation || !res.user) {
        stashPendingOrganization(email, org);
        return { needsEmailConfirmation: true, profile: null };
      }

      const { profile } = await supabaseService.registerOrganization(org);
      applyProfileState(profile, res.user);
      await syncLiveSnapshot();
      return { needsEmailConfirmation: false, profile };
    },

    completePendingRegistration: async (org) => {
      if (!supabaseService) {
        const res = await mockService.registerOrganization(org);
        syncFromMock();
        applyProfileState(res.profile, null);
        return res.profile;
      }
      const res = await supabaseService.registerOrganization(org);
      const { user } = await supabaseService.getSessionAndProfile();
      applyProfileState(res.profile, user);
      await syncLiveSnapshot();
      return res.profile;
    },

    enterDemoRole: (role) => {
      const state = get();
      const orgId = role === 'donor' ? state.activeDonorId : state.activeNgoId;
      const org =
        state.organizations.find((o) => o.id === orgId && o.role === role) ??
        state.organizations.find((o) => o.role === role)!;
      const demoProfile: UserProfile = {
        id: `demo-${role}`,
        email: 'demo@zerowaste.local',
        displayName: org.contactName,
        role,
        organizationId: org.id,
        isDemo: true,
      };
      applyProfileState(demoProfile, null);
      return demoProfile;
    },

    exitSession: async () => {
      const current = get().profile;
      if (supabaseService && current && !current.isDemo) {
        await supabaseService.signOut();
      }
      persistDemoProfile(null);
      set({ authUser: null, profile: null, authProfile: null });
    },

    signOut: async () => {
      await get().exitSession();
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
      if (canWriteLive() && supabaseService) {
        return supabaseService.getRecommendationsForNgo(get().activeNgoId);
      }
      return mockService.getRecommendationsForNgo(get().activeNgoId);
    },

    getImpactSnapshot: () => {
      const state = get();
      const target = canWriteLive() && supabaseService ? supabaseService : mockService;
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
        const profile = get().profile;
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
      persistDemoProfile(null);
      set({
        ...fresh,
        profile: null,
        authProfile: null,
        authUser: null,
        authLoading: false,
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
