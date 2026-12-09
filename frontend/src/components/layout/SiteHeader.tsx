import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { usePlatformStore } from '@/hooks/usePlatformStore';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ThemeSoundControls } from './ThemeSoundControls';
import { Wordmark } from './Wordmark';

interface SiteHeaderProps {
  onOpenAuth?: (mode: 'signin' | 'signup') => void;
}

export function SiteHeader({ onOpenAuth }: SiteHeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const profile = usePlatformStore((s) => s.profile);

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--zw-border)]/80 bg-[var(--zw-canvas)]/92 backdrop-blur-[6px]">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
        <Wordmark />

        <nav
          className="hidden md:flex items-center gap-7 text-[14px] font-medium text-[var(--zw-ink-muted)]"
          aria-label="Primary"
        >
          <a href="#problem" className="transition-colors duration-150 hover:text-[var(--zw-ink)]">
            Distribution gap
          </a>
          <a href="#lifecycle" className="transition-colors duration-150 hover:text-[var(--zw-ink)]">
            How it works
          </a>
          <a href="#impact" className="transition-colors duration-150 hover:text-[var(--zw-ink)]">
            Safety & matching
          </a>
          <Link to="/intelligence" className="transition-colors duration-150 hover:text-[var(--zw-ink)]">
            AI &amp; models
          </Link>
        </nav>

        <div className="hidden md:flex items-center gap-2.5">
          <ThemeSoundControls className="mr-1" />
          {profile ? (
            <>
              {profile.isDemo && <Badge tone="review">Demo mode</Badge>}
              <Link to="/app">
                <Button variant="primary" size="sm">
                  Open workspace
                </Button>
              </Link>
            </>
          ) : (
            <>
              {onOpenAuth ? (
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => onOpenAuth('signin')}
                  >
                    Sign in
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => onOpenAuth('signup')}
                  >
                    Get started
                  </Button>
                </>
              ) : (
                <>
                  <Link to="/?auth=1&mode=signin">
                    <Button variant="secondary" size="sm">
                      Sign in
                    </Button>
                  </Link>
                  <Link to="/?auth=1&mode=signup">
                    <Button variant="primary" size="sm">
                      Get started
                    </Button>
                  </Link>
                </>
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-2 md:hidden">
          <ThemeSoundControls />
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-surface)] text-[var(--zw-ink)] cursor-pointer"
          >
            {mobileOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-[var(--zw-border)] bg-[var(--zw-surface)] px-4 py-4 md:hidden">
          <nav className="flex flex-col gap-3 text-[15px] font-medium" aria-label="Mobile navigation">
            <a
              href="#problem"
              onClick={() => setMobileOpen(false)}
              className="py-1.5 text-[var(--zw-ink)]"
            >
              Distribution gap
            </a>
            <a
              href="#lifecycle"
              onClick={() => setMobileOpen(false)}
              className="py-1.5 text-[var(--zw-ink)]"
            >
              How it works
            </a>
            <a
              href="#impact"
              onClick={() => setMobileOpen(false)}
              className="py-1.5 text-[var(--zw-ink)]"
            >
              Safety & matching
            </a>
            <Link
              to="/intelligence"
              onClick={() => setMobileOpen(false)}
              className="py-1.5 text-[var(--zw-ink)]"
            >
              AI &amp; models
            </Link>
            <div className="mt-2 grid grid-cols-2 gap-2.5 pt-2 border-t border-[var(--zw-border)]">
              {profile ? (
                <Link
                  to="/app"
                  onClick={() => setMobileOpen(false)}
                  className="col-span-2"
                >
                  <Button variant="primary" className="w-full">
                    Open workspace
                  </Button>
                </Link>
              ) : onOpenAuth ? (
                <>
                  <Button
                    variant="secondary"
                    className="w-full"
                    onClick={() => {
                      setMobileOpen(false);
                      onOpenAuth('signin');
                    }}
                  >
                    Sign in
                  </Button>
                  <Button
                    variant="primary"
                    className="w-full"
                    onClick={() => {
                      setMobileOpen(false);
                      onOpenAuth('signup');
                    }}
                  >
                    Get started
                  </Button>
                </>
              ) : null}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
