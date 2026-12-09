import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { Wordmark } from './Wordmark';

const TEAM_MEMBERS = [
  { name: 'Naila', srn: 'R25EI031', github: 'https://github.com/nailaismayill' },
  { name: 'Yumna', srn: 'R25EI058', github: 'https://github.com/Yumna-dev1' },
  { name: 'Shreyas', srn: 'R25EI041', github: 'https://github.com/ShreyasLoL' },
] as const;

const GITHUB_URL = 'https://github.com/ShreyasLoL/ZeroWaste';

interface SiteFooterProps {
  variant?: 'landing' | 'workspace';
  onOpenRegister?: () => void;
  onOpenSignIn?: () => void;
}

export function SiteFooter({
  variant = 'workspace',
  onOpenRegister,
  onOpenSignIn,
}: SiteFooterProps) {
  const isLanding = variant === 'landing';

  return (
    <footer className="border-t border-[var(--zw-border)] bg-[var(--zw-surface)]">
      <div
        className={
          isLanding
            ? 'mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-10 space-y-6'
            : 'mx-auto max-w-[1440px] px-4 py-5 sm:px-6 lg:px-8 space-y-4'
        }
      >
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-[13px] text-[var(--zw-ink-muted)]">
          {isLanding ? (
            <div className="flex flex-wrap items-center gap-4">
              <Wordmark />
              <span>Surplus food redistribution network · Live &amp; demo modes</span>
            </div>
          ) : (
            <span>ZeroWaste — Real-time surplus food redistribution</span>
          )}

          <nav className="flex flex-wrap items-center gap-5 text-[13px]" aria-label="Footer navigation">
            {isLanding ? (
              <>
                {onOpenRegister && (
                  <button
                    type="button"
                    onClick={onOpenRegister}
                    className="transition-colors duration-150 hover:text-[var(--zw-ink)] cursor-pointer"
                  >
                    Register organization
                  </button>
                )}
                {onOpenSignIn && (
                  <button
                    type="button"
                    onClick={onOpenSignIn}
                    className="transition-colors duration-150 hover:text-[var(--zw-ink)] cursor-pointer"
                  >
                    Sign in
                  </button>
                )}
                <Link to="/intelligence" className="transition-colors duration-150 hover:text-[var(--zw-ink)]">
                  How it works
                </Link>
              </>
            ) : (
              <>
                <Link to="/" className="transition-colors duration-150 hover:text-[var(--zw-ink)]">
                  Overview
                </Link>
                <Link to="/intelligence" className="transition-colors duration-150 hover:text-[var(--zw-ink)]">
                  How it works
                </Link>
              </>
            )}
          </nav>
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-t border-[var(--zw-border)]/75 pt-4 text-[12.5px] text-[var(--zw-ink-muted)]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-[var(--zw-ink-muted)] mr-1">Built by</span>
            <ul className="flex flex-wrap items-center gap-2" aria-label="Project contributors">
              {TEAM_MEMBERS.map((member) => (
                <li key={member.srn}>
                  <a
                    href={member.github}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${member.name} on GitHub (opens in a new tab)`}
                    className="group inline-flex items-center gap-2 rounded-full border border-[var(--zw-border)] bg-[var(--zw-canvas)]/80 px-3 py-1 no-underline transition-[background-color,border-color,transform] duration-150 ease-[var(--ease-out)] hover:border-[var(--zw-oxblood)] hover:bg-[var(--zw-rose-wash)]/45 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--zw-oxblood)]"
                  >
                    <span className="font-semibold text-[var(--zw-ink)] transition-colors duration-150 group-hover:text-[var(--zw-oxblood)]">
                      {member.name}
                    </span>
                    <span
                      aria-hidden="true"
                      className="h-3 w-px bg-[var(--zw-border-strong)]"
                    />
                    <span className="font-mono text-[11.5px] tabular-nums tracking-[0.01em] text-[var(--zw-oxblood)]">
                      {member.srn}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="ZeroWaste GitHub repository (opens in a new tab)"
            className="inline-flex w-fit items-center gap-2 rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-canvas)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--zw-ink)] no-underline transition-[background-color,border-color,color] duration-150 ease-[var(--ease-out)] hover:border-[var(--zw-oxblood)] hover:bg-[var(--zw-rose-wash)]/45 hover:text-[var(--zw-oxblood)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--zw-oxblood)]"
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 16 16"
              fill="currentColor"
              aria-hidden="true"
              className="shrink-0"
            >
              <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
            </svg>
            <span translate="no">ShreyasLoL/ZeroWaste</span>
            <ArrowUpRight className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
          </a>
        </div>
      </div>
    </footer>
  );
}
