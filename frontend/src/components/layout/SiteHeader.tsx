import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { Wordmark } from './Wordmark';
import { Button } from '@/components/ui/Button';

export function SiteHeader() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--zw-border)]/80 bg-[var(--zw-canvas)]/92 backdrop-blur-[6px]">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
        <Wordmark />

        <nav className="hidden md:flex items-center gap-7 text-[14px] font-medium text-[var(--zw-ink-muted)]" aria-label="Primary">
          <a href="#problem" className="transition-colors duration-150 hover:text-[var(--zw-ink)]">
            Distribution gap
          </a>
          <a href="#lifecycle" className="transition-colors duration-150 hover:text-[var(--zw-ink)]">
            Lifecycle
          </a>
          <Link to="/intelligence" className="transition-colors duration-150 hover:text-[var(--zw-ink)]">
            Intelligence
          </Link>
          <Link to="/network-lab" className="transition-colors duration-150 hover:text-[var(--zw-ink)]">
            Network lab
          </Link>
        </nav>

        <div className="hidden md:flex items-center gap-2.5">
          <Link to="/ngo">
            <Button variant="secondary" size="sm">
              NGO feed
            </Button>
          </Link>
          <Link to="/donor">
            <Button variant="primary" size="sm">
              Donor portal
            </Button>
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-surface)] text-[var(--zw-ink)] md:hidden cursor-pointer"
        >
          {mobileOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-[var(--zw-border)] bg-[var(--zw-surface)] px-4 py-4 md:hidden">
          <nav className="flex flex-col gap-3 text-[15px] font-medium" aria-label="Mobile navigation">
            <a href="#problem" onClick={() => setMobileOpen(false)} className="py-1.5 text-[var(--zw-ink)]">
              Distribution gap
            </a>
            <a href="#lifecycle" onClick={() => setMobileOpen(false)} className="py-1.5 text-[var(--zw-ink)]">
              Lifecycle
            </a>
            <Link to="/intelligence" onClick={() => setMobileOpen(false)} className="py-1.5 text-[var(--zw-ink)]">
              Intelligence
            </Link>
            <Link to="/network-lab" onClick={() => setMobileOpen(false)} className="py-1.5 text-[var(--zw-ink)]">
              Network lab
            </Link>
            <div className="mt-2 grid grid-cols-2 gap-2.5 pt-2 border-t border-[var(--zw-border)]">
              <Link to="/ngo" onClick={() => setMobileOpen(false)}>
                <Button variant="secondary" className="w-full">
                  NGO feed
                </Button>
              </Link>
              <Link to="/donor" onClick={() => setMobileOpen(false)}>
                <Button variant="primary" className="w-full">
                  Donor portal
                </Button>
              </Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
