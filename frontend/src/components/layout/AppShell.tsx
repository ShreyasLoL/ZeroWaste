import { useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Popover } from '@base-ui/react/popover';
import { clsx } from 'clsx';
import { Bell, Building2, Check, ChevronDown, LogIn, LogOut, Menu, RotateCcw, X } from 'lucide-react';
import { toast } from 'sonner';
import { usePlatformStore } from '@/hooks/usePlatformStore';
import { formatDateTime } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { AuthDialog } from './AuthDialog';
import { SiteFooter } from './SiteFooter';
import { ThemeSoundControls } from './ThemeSoundControls';
import { Wordmark } from './Wordmark';

interface AppShellProps {
  workspaceRole?: 'donor' | 'ngo' | 'network';
  children: ReactNode;
}

interface NavItem {
  id: string;
  to: string;
  label: string;
  isActive: (pathname: string, params: URLSearchParams) => boolean;
}

const DONOR_NAV: NavItem[] = [
  {
    id: 'donor-new',
    to: '/donor?new=1',
    label: 'Post food',
    isActive: (p, q) => p === '/donor' && q.get('new') === '1',
  },
  {
    id: 'donor-listings',
    to: '/donor?tab=active',
    label: 'My listings',
    isActive: (p, q) =>
      p === '/donor' && q.get('new') !== '1' && q.get('tab') !== 'impact',
  },
  {
    id: 'donor-impact',
    to: '/donor?tab=impact',
    label: 'Impact',
    isActive: (p, q) => p === '/donor' && q.get('tab') === 'impact',
  },
];

const NGO_NAV: NavItem[] = [
  {
    id: 'ngo-feed',
    to: '/ngo?tab=feed',
    label: 'Find food',
    isActive: (p, q) => p === '/ngo' && (q.get('tab') ?? 'feed') === 'feed',
  },
  {
    id: 'ngo-pickups',
    to: '/ngo?tab=pickups',
    label: 'My pickups',
    isActive: (p, q) => p === '/ngo' && q.get('tab') === 'pickups',
  },
  {
    id: 'ngo-history',
    to: '/ngo?tab=history',
    label: 'History',
    isActive: (p, q) => p === '/ngo' && q.get('tab') === 'history',
  },
];

export function AppShell({ workspaceRole = 'network', children }: AppShellProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const searchParams = new URLSearchParams(location.search);

  const {
    organizations,
    profile,
    exitSession,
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

  const isDemo = Boolean(profile?.isDemo);
  const effectiveRole =
    workspaceRole === 'network' ? profile?.role ?? 'network' : workspaceRole;

  const navItems: NavItem[] =
    effectiveRole === 'donor'
      ? DONOR_NAV
      : effectiveRole === 'ngo'
        ? NGO_NAV
        : [
            {
              id: 'home',
              to: '/',
              label: 'Overview',
              isActive: (p) => p === '/',
            },
            {
              id: 'how-it-works',
              to: '/intelligence',
              label: 'How it works',
              isActive: (p) => p === '/intelligence',
            },
          ];

  const donors = organizations.filter((o) => o.role === 'donor');
  const ngos = organizations.filter((o) => o.role === 'ngo');

  const activeOrgId =
    profile && !profile.isDemo
      ? profile.organizationId
      : workspaceRole === 'donor'
        ? activeDonorId
        : workspaceRole === 'ngo'
          ? activeNgoId
          : '';
  const activeOrg = organizations.find((o) => o.id === activeOrgId);

  const relevantNotifications = notifications.filter(
    (n) =>
      workspaceRole === 'network' ||
      n.recipientRole === workspaceRole ||
      n.recipientRole === 'all',
  );
  const unreadCount = relevantNotifications.filter((n) => !n.read).length;

  async function handleExitSession() {
    const wasDemo = isDemo;
    await exitSession();
    toast.info(wasDemo ? 'Exited demo workspace.' : 'Signed out.');
    navigate('/');
  }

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
              {navItems.map((item) => {
                const active = item.isActive(location.pathname, searchParams);
                return (
                  <Link
                    key={item.id}
                    to={item.to}
                    aria-current={active ? 'page' : undefined}
                    className={clsx(
                      'rounded-[var(--zw-radius-control)] px-3 py-1.5 text-[14px] font-medium transition-[background-color,color] duration-150',
                      active
                        ? 'bg-[var(--zw-rose-wash)]/75 text-[var(--zw-oxblood)] font-semibold'
                        : 'text-[var(--zw-ink-muted)] hover:bg-[var(--zw-canvas)] hover:text-[var(--zw-ink)]',
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            <ThemeSoundControls />

            {/* Demo switcher (only in demo mode) or fixed signed-in organization label */}
            {(workspaceRole === 'donor' || workspaceRole === 'ngo') &&
              (isDemo ? (
                <div className="hidden sm:flex items-center gap-2 rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-canvas)] px-2.5 py-1">
                  <Building2
                    className="h-3.5 w-3.5 text-[var(--zw-ink-muted)] shrink-0"
                    aria-hidden="true"
                  />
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
                    className="bg-transparent text-[13px] font-medium text-[var(--zw-ink)] pr-2 py-0.5 focus-visible:outline-none cursor-pointer max-w-[190px] truncate"
                  >
                    {(workspaceRole === 'donor' ? donors : ngos).map((org) => (
                      <option key={org.id} value={org.id}>
                        {org.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                activeOrg && (
                  <div className="hidden sm:flex items-center gap-2 rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-canvas)] px-2.5 py-1 text-[13px] font-medium text-[var(--zw-ink)]">
                    <Building2
                      className="h-3.5 w-3.5 text-[var(--zw-ink-muted)] shrink-0"
                      aria-hidden="true"
                    />
                    <span className="max-w-[200px] truncate">{activeOrg.name}</span>
                  </div>
                )
              ))}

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
                  <Popover.Popup className="w-[min(360px,calc(100vw-2rem))] rounded-[var(--zw-radius-card)] border border-[var(--zw-border)] bg-[var(--zw-surface)] p-4 shadow-[var(--zw-shadow-popover)] outline-none">
                    <div className="flex items-center justify-between border-b border-[var(--zw-border)] pb-2.5">
                      <span className="text-[14px] font-semibold text-[var(--zw-ink)]">
                        Activity updates
                      </span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={() => markNotificationsRead()}
                          className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--zw-oxblood)] hover:underline cursor-pointer"
                        >
                          <Check className="h-3 w-3" aria-hidden="true" />
                          Mark read
                        </button>
                      )}
                    </div>
                    <div className="mt-2.5 max-h-72 space-y-2 overflow-y-auto pr-1">
                      {relevantNotifications.length === 0 ? (
                        <p className="py-4 text-center text-[13px] text-[var(--zw-ink-muted)]">
                          No activity notifications yet.
                        </p>
                      ) : (
                        relevantNotifications.slice(0, 8).map((n) => (
                          <div
                            key={n.id}
                            className={clsx(
                              'rounded-[var(--zw-radius-control)] border px-3 py-2 text-[13px]',
                              n.read
                                ? 'border-[var(--zw-border)] bg-[var(--zw-canvas)]/50'
                                : 'border-[var(--zw-dusty-rose)] bg-[var(--zw-rose-wash)]/45',
                            )}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[var(--zw-ink)]">{n.title}</span>
                              {!n.read && <Badge tone="oxblood">New</Badge>}
                            </div>
                            <p className="mt-0.5 text-[12.5px] leading-5 text-[var(--zw-ink-muted)]">
                              {n.detail}
                            </p>
                            <span className="mt-1 block font-mono text-[11px] tabular-nums text-[var(--zw-ink-muted)]">
                              {formatDateTime(n.createdAt)}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>

            {/* Account / demo controls */}
            {isDemo ? (
              <div className="hidden sm:flex items-center gap-1.5">
                <Popover.Root>
                  <Popover.Trigger
                    aria-label="Demo session options"
                    className="inline-flex h-9 items-center gap-1.5 rounded-[var(--zw-radius-control)] border border-[var(--zw-review-border)] bg-[var(--zw-review-bg)]/60 px-2.5 text-[12.5px] font-medium text-[var(--zw-review-fg)] transition-[background-color,transform] duration-150 ease-[var(--ease-out)] hover:bg-[var(--zw-review-bg)] active:scale-[0.97] cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--zw-oxblood)]"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--zw-review-fg)]" aria-hidden="true" />
                    <span>Demo</span>
                    <ChevronDown className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
                  </Popover.Trigger>
                  <Popover.Portal>
                    <Popover.Positioner sideOffset={8} align="end" className="z-50">
                      <Popover.Popup className="w-52 rounded-[var(--zw-radius-card)] border border-[var(--zw-border)] bg-[var(--zw-surface)] p-1.5 shadow-[var(--zw-shadow-popover)] outline-none">
                        <div className="mb-1 border-b border-[var(--zw-border)] px-2.5 py-1.5 text-[11.5px] text-[var(--zw-ink-muted)]">
                          Local demo session
                        </div>
                        <button
                          type="button"
                          onClick={() => setConfirmResetOpen(true)}
                          className="flex w-full items-center gap-2 rounded-[var(--zw-radius-control)] px-2.5 py-2 text-left text-[13px] font-medium text-[var(--zw-ink)] transition-colors hover:bg-[var(--zw-canvas)] cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5 text-[var(--zw-ink-muted)]" aria-hidden="true" />
                          Reset sample data
                        </button>
                        <button
                          type="button"
                          onClick={handleExitSession}
                          className="flex w-full items-center gap-2 rounded-[var(--zw-radius-control)] px-2.5 py-2 text-left text-[13px] font-medium text-[var(--zw-ink)] transition-colors hover:bg-[var(--zw-canvas)] cursor-pointer"
                        >
                          <LogOut className="h-3.5 w-3.5 text-[var(--zw-ink-muted)]" aria-hidden="true" />
                          Exit demo
                        </button>
                      </Popover.Popup>
                    </Popover.Positioner>
                  </Popover.Portal>
                </Popover.Root>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setAuthOpen(true)}
                >
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sign in</span>
                </Button>
              </div>
            ) : profile ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleExitSession}
                className="hidden sm:inline-flex"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign out</span>
              </Button>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setAuthOpen(true)}
                className="hidden sm:inline-flex"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign in</span>
              </Button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-label="Toggle workspace menu"
              className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-canvas)] text-[var(--zw-ink)] lg:hidden cursor-pointer"
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-[var(--zw-border)] bg-[var(--zw-surface)] px-4 py-3 lg:hidden space-y-3">
            {isDemo && (
              <div className="flex items-center justify-between gap-2">
                <Badge tone="review">Demo mode</Badge>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setConfirmResetOpen(true);
                  }}
                  className="text-[12.5px] font-medium text-[var(--zw-ink-muted)] hover:text-[var(--zw-ink)] cursor-pointer"
                >
                  Reset sample data
                </button>
              </div>
            )}

            <nav className="grid grid-cols-3 gap-2" aria-label="Mobile workspace links">
              {navItems.map((item) => {
                const active = item.isActive(location.pathname, searchParams);
                return (
                  <Link
                    key={item.id}
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className={clsx(
                      'rounded-[var(--zw-radius-control)] border px-3 py-2 text-center text-[13.5px] font-medium',
                      active
                        ? 'border-[var(--zw-oxblood)] bg-[var(--zw-rose-wash)]/70 text-[var(--zw-oxblood)] font-semibold'
                        : 'border-[var(--zw-border)] bg-[var(--zw-canvas)] text-[var(--zw-ink)]',
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            {(workspaceRole === 'donor' || workspaceRole === 'ngo') &&
              (isDemo ? (
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="mobile-org-select"
                    className="text-[12px] font-medium text-[var(--zw-ink-muted)]"
                  >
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
              ) : (
                activeOrg && (
                  <div className="flex items-center gap-2 rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-canvas)] px-3 py-2 text-[13px] font-medium text-[var(--zw-ink)]">
                    <Building2
                      className="h-4 w-4 text-[var(--zw-ink-muted)] shrink-0"
                      aria-hidden="true"
                    />
                    <span className="truncate">{activeOrg.name}</span>
                  </div>
                )
              ))}

            <div className="flex flex-wrap gap-2">
              {(!profile || isDemo) && (
                <Button
                  variant="primary"
                  size="sm"
                  className="flex-1"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setAuthOpen(true);
                  }}
                >
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  Sign in or register
                </Button>
              )}
              {profile && (
                <Button
                  variant="secondary"
                  size="sm"
                  className="flex-1"
                  onClick={async () => {
                    setMobileMenuOpen(false);
                    await handleExitSession();
                  }}
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  {isDemo ? 'Exit demo' : 'Sign out'}
                </Button>
              )}
            </div>
          </div>
        )}
      </header>

      <main id="main-content" className="flex-1">
        {children}
      </main>

      <SiteFooter variant="workspace" />

      <Dialog
        open={confirmResetOpen}
        onOpenChange={setConfirmResetOpen}
        title="Reset demo sample data?"
        description="This restores the sample donations, claims, and pickups in your browser."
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
              toast.success('Demo sample data restored.');
            }}
          >
            Restore sample data
          </Button>
        </div>
      </Dialog>

      <AuthDialog
        open={authOpen}
        onOpenChange={setAuthOpen}
        defaultRole={workspaceRole === 'ngo' ? 'ngo' : 'donor'}
        onAuthenticated={() => navigate('/app')}
      />
    </div>
  );
}
