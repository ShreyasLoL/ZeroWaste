import { createSeedSnapshot } from '@/mocks/seedData';
import type { PlatformServiceContract, PlatformSnapshot } from './contracts';
import { MockPlatformService } from './mockPlatformService';

export const DEMO_STORAGE_KEY = 'zerowaste-demo-state-v1';

export function loadPersistedSnapshot(): PlatformSnapshot {
  if (typeof window === 'undefined') {
    return createSeedSnapshot();
  }
  try {
    const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) return createSeedSnapshot();
    const parsed = JSON.parse(raw) as Partial<PlatformSnapshot>;
    if (
      Array.isArray(parsed.organizations) &&
      Array.isArray(parsed.donations) &&
      Array.isArray(parsed.allocations) &&
      Array.isArray(parsed.pickups) &&
      Array.isArray(parsed.statusEvents) &&
      Array.isArray(parsed.notifications)
    ) {
      return parsed as PlatformSnapshot;
    }
  } catch {
    // Fall back to fresh seed state
  }
  return createSeedSnapshot();
}

export function persistSnapshot(snapshot: PlatformSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Factory isolating service instantiation behind PlatformServiceContract.
 * Swap MockPlatformService for a Supabase + FastAPI adapter when VITE_API_MODE=production.
 */
export function createPlatformService(initialSnapshot?: PlatformSnapshot): PlatformServiceContract & {
  getState: () => PlatformSnapshot;
  setState: (next: PlatformSnapshot) => void;
} {
  return new MockPlatformService(initialSnapshot ?? loadPersistedSnapshot());
}
