import { Link } from 'react-router-dom';

export function Wordmark({ to = '/' }: { to?: string }) {
  return (
    <Link
      to={to}
      className="inline-flex items-center gap-2.5 text-[var(--zw-ink)] no-underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--zw-oxblood)] rounded-[4px]"
    >
      <svg
        width="28"
        height="28"
        viewBox="0 0 48 48"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="2"
          y="2"
          width="44"
          height="44"
          rx="11"
          strokeWidth="1.5"
          className="fill-[var(--zw-oxblood)] stroke-[var(--zw-oxblood)] [[data-theme=dark]_&]:fill-[var(--zw-rose-wash)] [[data-theme=dark]_&]:stroke-[var(--zw-border-strong)]"
        />
        <path
          d="M14 15.5 H31.5 C34 15.5, 34.5 17.8, 32.5 19.6 L15.5 28.4 C13.5 30.2, 14 32.5, 16.5 32.5 H34"
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="stroke-[var(--zw-surface)] [[data-theme=dark]_&]:stroke-[var(--zw-ink)]"
        />
        <path
          d="M20 24 L28 24"
          strokeWidth="3.2"
          strokeLinecap="round"
          className="stroke-[var(--zw-dusty-rose)] [[data-theme=dark]_&]:stroke-[var(--zw-oxblood)]"
        />
        <circle
          cx="14"
          cy="15.5"
          r="3.4"
          className="fill-[var(--zw-dusty-rose)] [[data-theme=dark]_&]:fill-[var(--zw-oxblood)]"
        />
        <circle
          cx="34"
          cy="32.5"
          r="3.4"
          className="fill-[var(--zw-surface)] [[data-theme=dark]_&]:fill-[var(--zw-ink)]"
        />
      </svg>
      <span translate="no" className="font-serif text-[20px] font-semibold tracking-[-0.02em] text-[var(--zw-ink)]">
        ZeroWaste
      </span>
    </Link>
  );
}
