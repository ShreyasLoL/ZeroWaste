import { Link } from 'react-router-dom';

export function Wordmark({ to = '/' }: { to?: string }) {
  return (
    <Link
      to={to}
      className="inline-flex items-center gap-2.5 text-[var(--zw-ink)] no-underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--zw-oxblood)] rounded-[4px]"
    >
      <svg
        width="26"
        height="26"
        viewBox="0 0 26 26"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="1"
          y="1"
          width="24"
          height="24"
          rx="6"
          fill="var(--zw-surface)"
          stroke="var(--zw-border)"
          strokeWidth="1.2"
        />
        <path
          d="M6.5 8.5C11.5 8.5 13 13 19.5 8.5"
          stroke="var(--zw-dusty-rose)"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          d="M6.5 17.5C12.5 17.5 13.5 13 19.5 17.5"
          stroke="var(--zw-oxblood)"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <circle cx="6.5" cy="8.5" r="2.1" fill="var(--zw-oxblood)" />
        <circle cx="6.5" cy="17.5" r="2.1" fill="var(--zw-ink)" />
        <circle cx="19.5" cy="8.5" r="2" fill="var(--zw-dusty-rose)" stroke="var(--zw-oxblood)" strokeWidth="1" />
        <circle cx="19.5" cy="17.5" r="2.2" fill="var(--zw-oxblood)" />
      </svg>
      <span translate="no" className="font-serif text-[20px] font-semibold tracking-[-0.02em] text-[var(--zw-ink)]">
        ZeroWaste
      </span>
    </Link>
  );
}
