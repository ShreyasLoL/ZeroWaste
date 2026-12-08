import { useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Popover } from '@base-ui/react/popover';
import { clsx } from 'clsx';
import { Bell, Building2, Check, LogIn, LogOut, Menu, RotateCcw, X } from 'lucide-react';
import { toast } from 'sonner';
import { usePlatformStore } from '@/hooks/usePlatformStore';
import { formatDateTime } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { AuthDialog } from './AuthDialog';
import { Wordmark } from './Wordmark';

interface AppShellProps {
  workspaceRole?: 'donor' | 'ngo' | 'network';
  children: ReactNode;
}

const NAV_ITEMS = [
  { to: '/donor', label: 'Donor portal' },
  { to: '/ngo', label: 'NGO feed' },
  { to: '/intelligence', label: 'Intelligence' },
  { to: '/network-lab', label: 'Network lab' },
];

export function AppShell({ workspaceRole = 'network', children }: AppShellProps) {
  const {
    organizations,
    backendMode,
    authProfile,
    signOut,
    activeDonorId,
    activeNgoId,
    setActiveDonorId,
    setActiveNgoId,
    notifications,
    markNotificationsRead,
    resetDemoState,
  } = usePlatformStore();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);

  const donors = organizations.filter((o) => o.role === 'donor');
  const ngos = organizations.filter((o) => o.role === 'ngo');

  const relevantNotifications = notifications.filter(
    (n) =>
      workspaceRole === 'network' ||
      n.recipientRole === workspaceRole ||
      n.recipientRole === 'all',
  );
  const unreadCount = relevantNotifications.filter((n) => !n.read).length;

  return (
    <div className="min-h-screen flex flex-col bg-[var(--zw-canvas)] text-[var(--zw-ink)]">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <header className="sticky top-0 z-40 border-b border-[var(--zw-border)] bg-[var(--zw-surface)]">
        <div className="mx-auto flex min-h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-5">
            <Wordmark />
            <nav className="hidden lg:flex items-center gap-1" aria-label="Workspace navigation">
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    clsx(
                      'rounded-[var(--zw-radius-control)] px-3 py-1.5 text-[14px] font-medium transition-[background-color,color] duration-150',
                      isActive
                        ? 'bg-[var(--zw-rose-wash)]/75 text-[var(--zw-oxblood)] font-semibold'
                        : 'text-[var(--zw-ink-muted)] hover:bg-[var(--zw-canvas)] hover:text-[var(--zw-ink)]',
                    )
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Active role organization switcher */}
            {(workspaceRole === 'donor' || workspaceRole === 'ngo') && (
              <div className="hidden sm:flex items-center gap-2 rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-canvas)] px-2.5 py-1">
                <Building2 className="h-3.5 w-3.5 text-[var(--zw-ink-muted)] shrink-0" aria-hidden="true" />
                <label htmlFor="active-org-select" className="sr-only">
                  Active {workspaceRole === 'donor' ? 'donor' : 'NGO'} organization
                </label>
                <select
                  id="active-org-select"
                  value={workspaceRole === 'donor' ? activeDonorId : activeNgoId}
                  onChange={(e) => {
                    if (workspaceRole === 'donor') {
                      setActiveDonorId(e.target.value);
                    } else {
                      setActiveNgoId(e.target.value);
                    }
                  }}
                  className="bg-transparent text-[13px] font-medium text-[var(--zw-ink)] pr-2 py-0.5 focus-visible:outline-none cursor-pointer"
                >
                  {(workspaceRole === 'donor' ? donors : ngos).map((org) => (
                    <option key={org.id} value={org.id}>
                      {org.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Notifications popover */}
            <Popover.Root>
              <Popover.Trigger
                aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-canvas)] text-[var(--zw-ink)] transition-[background-color,color,transform] duration-150 ease-[var(--ease-out)] hover:bg-[var(--zw-surface-muted)]/60 active:scale-[0.96] cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--zw-oxblood)]"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--zw-oxblood)] px-1 text-[10px] font-bold tabular-nums text-[var(--zw-surface)]">
                    {unreadCount}
                  </span>
                )}
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Positioner sideOffset={8} align="end" className="z-50">
                  <Popover.Popup
                    className={clsx(
                      'w-[340px] max-w-[calc(100vw-24px)] rounded-[var(--zw-radius-card)] border border-[var(--zw-border)] bg-[var(--zw-surface)] p-4 shadow-[var(--zw-shadow-popover)]',
                      'origin-[var(--transform-origin)] transition-[opacity,transform] duration-150 ease-[var(--ease-out)] data-[ending-style]:duration-120',
                      'data-[starting-style]:opacity-0 data-[starting-style]:scale-[0.96]',
                      'data-[ending-style]:opacity-0 data-[ending-style]:scale-[0.96]',
                    )}
                  >
                    <div className="flex items-center justify-between border-b border-[var(--zw-border)] pb-2.5">
                      <span className="text-[14px] font-semibold text-[var(--zw-ink)]">
                        Activity updates
                      </span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            markNotificationsRead(workspaceRole === 'network' ? undefined : workspaceRole)
                          }
                          className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--zw-oxblood)] hover:underline cursor-pointer"
                        >
                          <Check className="h-3 w-3" aria-hidden="true" />
                          Mark read
                        </button>
                      )}
                    </div>
                    <div className="mt-2.5 max-h-72 overflow-y-auto space-y-2">
                      {relevantNotifications.length === 0 ? (
                        <p className="py-4 text-center text-[13px] text-[var(--zw-ink-muted)]">
                          No recent notifications.
                        </p>
                      ) : (
                        relevantNotifications.slice(0, 8).map((n) => (
                          <div
                            key={n.id}
                            className={clsx(
                              'rounded-[var(--zw-radius-control)] border p-2.5 text-[12px]',
                              n.read
                                ? 'border-[var(--zw-border)]/70 bg-[var(--zw-canvas)]/50'
                                : 'border-[var(--zw-dusty-rose)] bg-[var(--zw-rose-wash)]/40',
                            )}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="font-semibold text-[var(--zw-ink)]">{n.title}</span>
                              {!n.read && (
                                <span
                                  className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[var(--zw-oxblood)]"
                                  aria-label="Unread"
                                />
                              )}
                            </div>
                            <p className="mt-0.5 text-[var(--zw-ink-muted)]">{n.detail}</p>
                            <p className="mt-1 font-mono text-[11px] text-[var(--zw-ink-muted)]">
                              {formatDateTime(n.createdAt)}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>

            {backendMode === 'supabase' ? (
              authProfile ? (
                <div className="hidden sm:flex items-center gap-2">
                  <Badge tone="success">Live · {authProfile.displayName}</Badge>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={async () => {
                      await signOut();
                      toast.info('Signed out (switched to local sandbox).');
                    }}
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Sign out</span>
                  </Button>
                </div>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setAuthOpen(true)}
                  className="hidden sm:inline-flex"
                >
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sign in (Live DB)</span>
                </Button>
              )
            ) : (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirmResetOpen(true)}
                className="hidden sm:inline-flex"
                title="Reset simulated demo data"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset demo</span>
              </Button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-label="Toggle workspace menu"
              className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-canvas)] text-[var(--zw-ink)] lg:hidden cursor-pointer"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-[var(--zw-border)] bg-[var(--zw-surface)] px-4 py-3 lg:hidden space-y-3">
            <nav className="grid grid-cols-2 gap-2" aria-label="Mobile workspace links">
              {NAV_ITEMS.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-canvas)] px-3 py-2 text-[14px] font-medium text-[var(--zw-ink)]"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
            {(workspaceRole === 'donor' || workspaceRole === 'ngo') && (
              <div className="flex flex-col gap-1">
                <label htmlFor="mobile-org-select" className="text-[12px] font-medium text-[var(--zw-ink-muted)]">
                  Active {workspaceRole === 'donor' ? 'donor' : 'NGO'}
                </label>
                <select
                  id="mobile-org-select"
                  value={workspaceRole === 'donor' ? activeDonorId : activeNgoId}
                  onChange={(e) => {
                    if (workspaceRole === 'donor') setActiveDonorId(e.target.value);
                    else setActiveNgoId(e.target.value);
                  }}
                  className="h-10 rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-canvas)] px-3 text-[14px]"
                >
                  {(workspaceRole === 'donor' ? donors : ngos).map((org) => (
                    <option key={org.id} value={org.id}>
                      {org.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {backendMode === 'supabase' && !authProfile && (
              <Button
                variant="primary"
                size="sm"
                className="w-full"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setAuthOpen(true);
                }}
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                Sign in to save live to Supabase
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              className="w-full"
              onClick={() => {
                setMobileMenuOpen(false);
                setConfirmResetOpen(true);
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset demonstration state
            </Button>
          </div>
        )}
      </header>

      <main id="main-content" className="flex-1">
        {children}
      </main>

      <Dialog
        open={confirmResetOpen}
        onOpenChange={setConfirmResetOpen}
        title="Reset demonstration state?"
        description="This restores the seeded demonstration donations, allocations, and pickups in your browser."
        maxWidthClassName="max-w-md"
      >
        <div className="flex justify-end gap-2.5 pt-2">
          <Button variant="secondary" onClick={() => setConfirmResetOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              resetDemoState();
              setConfirmResetOpen(false);
              toast.success('Demonstration state restored to baseline records.');
            }}
          >
            Restore baseline
          </Button>
        </div>
      </Dialog>
      <AuthDialog
        open={authOpen}
        onOpenChange={setAuthOpen}
        defaultRole={workspaceRole === 'ngo' ? 'ngo' : 'donor'}
      />
    </div>
  );
}
