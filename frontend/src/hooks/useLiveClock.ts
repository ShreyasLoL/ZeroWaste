import { useEffect } from 'react';
import { usePlatformStore } from './usePlatformStore';

/**
 * Keeps remaining-window countdowns fresh and sweeps expired donations
 * into `expired` status every 30 seconds while a page is open.
 */
export function useLiveExpiryMonitor(intervalMs: number = 30_000): number {
  const nowMs = usePlatformStore((s) => s.nowMs);
  const tickClock = usePlatformStore((s) => s.tickClock);

  useEffect(() => {
    void tickClock(Date.now(), false);
    const id = window.setInterval(() => {
      void tickClock(Date.now(), true);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [tickClock, intervalMs]);

  return nowMs;
}
