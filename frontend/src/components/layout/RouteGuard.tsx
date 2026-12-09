import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { usePlatformStore } from '@/hooks/usePlatformStore';
import type { OrganizationRole } from '@/types/domain';

function SessionGateFallback() {
  return (
    <div
      className="min-h-screen bg-[var(--zw-canvas)] flex items-center justify-center p-6"
      role="status"
      aria-live="polite"
    >
      <div className="rounded-[var(--zw-radius-card)] border border-[var(--zw-border)] bg-[var(--zw-surface)] px-5 py-3 text-[13px] text-[var(--zw-ink-muted)]">
        Checking your workspace…
      </div>
    </div>
  );
}

export function RequireRole({
  role,
  children,
}: {
  role: OrganizationRole;
  children: ReactNode;
}) {
  const profile = usePlatformStore((s) => s.profile);
  const authLoading = usePlatformStore((s) => s.authLoading);

  if (authLoading) {
    return <SessionGateFallback />;
  }

  if (!profile) {
    return <Navigate to={`/?auth=1&role=${role}`} replace />;
  }

  if (profile.role !== role) {
    return <Navigate to={profile.role === 'donor' ? '/donor' : '/ngo'} replace />;
  }

  return <>{children}</>;
}

export function RoleRedirect() {
  const profile = usePlatformStore((s) => s.profile);
  const authLoading = usePlatformStore((s) => s.authLoading);

  if (authLoading) {
    return <SessionGateFallback />;
  }

  if (!profile) {
    return <Navigate to="/?auth=1" replace />;
  }

  return <Navigate to={profile.role === 'donor' ? '/donor' : '/ngo'} replace />;
}
