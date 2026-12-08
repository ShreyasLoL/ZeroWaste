import type { ReactNode } from 'react';
import { clsx } from 'clsx';
import {
  AlertTriangle,
  Ban,
  CalendarClock,
  CheckCircle2,
  Clock,
  Info,
  PackageCheck,
  ShieldAlert,
  Sparkles,
  Truck,
  XCircle,
} from 'lucide-react';
import type { AllocationStatus, DonationStatus, ScreeningOutcome } from '@/types/domain';

type SemanticTone = 'success' | 'review' | 'error' | 'info' | 'neutral' | 'oxblood';

const TONE_CLASSES: Record<SemanticTone, string> = {
  success: 'bg-[var(--zw-success-bg)] text-[var(--zw-success-fg)] border-[var(--zw-success-border)]',
  review: 'bg-[var(--zw-review-bg)] text-[var(--zw-review-fg)] border-[var(--zw-review-border)]',
  error: 'bg-[var(--zw-error-bg)] text-[var(--zw-error-fg)] border-[var(--zw-error-border)]',
  info: 'bg-[var(--zw-info-bg)] text-[var(--zw-info-fg)] border-[var(--zw-info-border)]',
  neutral: 'bg-[var(--zw-neutral-bg)] text-[var(--zw-neutral-fg)] border-[var(--zw-neutral-border)]',
  oxblood: 'bg-[var(--zw-rose-wash)] text-[var(--zw-oxblood)] border-[var(--zw-dusty-rose)]',
};

export function Badge({
  tone = 'neutral',
  icon,
  children,
  className,
}: {
  tone?: SemanticTone;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] font-medium leading-5 whitespace-nowrap',
        TONE_CLASSES[tone],
        className,
      )}
    >
      {icon && <span className="shrink-0" aria-hidden="true">{icon}</span>}
      {children}
    </span>
  );
}

const DONATION_STATUS_META: Record<
  DonationStatus,
  { label: string; tone: SemanticTone; Icon: typeof Info }
> = {
  created: { label: 'Created', tone: 'neutral', Icon: Clock },
  screening: { label: 'Screening', tone: 'info', Icon: Clock },
  available: { label: 'Available', tone: 'info', Icon: Sparkles },
  matched: { label: 'Matched', tone: 'info', Icon: Sparkles },
  allocated: { label: 'Allocated', tone: 'oxblood', Icon: PackageCheck },
  pickup_scheduled: { label: 'Pickup scheduled', tone: 'oxblood', Icon: CalendarClock },
  collected: { label: 'Collected', tone: 'success', Icon: Truck },
  distributed: { label: 'Distributed', tone: 'success', Icon: CheckCircle2 },
  completed: { label: 'Completed', tone: 'success', Icon: CheckCircle2 },
  requires_review: { label: 'Requires review', tone: 'review', Icon: AlertTriangle },
  cancelled: { label: 'Cancelled', tone: 'neutral', Icon: Ban },
  expired: { label: 'Expired', tone: 'error', Icon: Clock },
  ineligible: { label: 'Ineligible', tone: 'error', Icon: ShieldAlert },
  pickup_unsuccessful: { label: 'Pickup unsuccessful', tone: 'error', Icon: XCircle },
};

export function DonationStatusBadge({ status }: { status: DonationStatus }) {
  const meta = DONATION_STATUS_META[status];
  const Icon = meta.Icon;
  return (
    <Badge tone={meta.tone} icon={<Icon className="h-3.5 w-3.5" />}>
      {meta.label}
    </Badge>
  );
}

const ALLOCATION_STATUS_META: Record<
  AllocationStatus,
  { label: string; tone: SemanticTone; Icon: typeof Info }
> = {
  reserved: { label: 'Reserved', tone: 'oxblood', Icon: PackageCheck },
  pickup_scheduled: { label: 'Pickup scheduled', tone: 'info', Icon: CalendarClock },
  collected: { label: 'Collected', tone: 'success', Icon: Truck },
  distributed: { label: 'Distributed', tone: 'success', Icon: CheckCircle2 },
  completed: { label: 'Completed', tone: 'success', Icon: CheckCircle2 },
  cancelled: { label: 'Cancelled', tone: 'neutral', Icon: Ban },
  pickup_unsuccessful: { label: 'Pickup unsuccessful', tone: 'error', Icon: XCircle },
};

export function AllocationStatusBadge({ status }: { status: AllocationStatus }) {
  const meta = ALLOCATION_STATUS_META[status];
  const Icon = meta.Icon;
  return (
    <Badge tone={meta.tone} icon={<Icon className="h-3.5 w-3.5" />}>
      {meta.label}
    </Badge>
  );
}

const SCREENING_META: Record<
  ScreeningOutcome,
  { label: string; tone: SemanticTone; Icon: typeof Info }
> = {
  eligible_for_consideration: {
    label: 'Eligible for consideration',
    tone: 'success',
    Icon: CheckCircle2,
  },
  requires_review: {
    label: 'Requires review',
    tone: 'review',
    Icon: AlertTriangle,
  },
  ineligible: {
    label: 'Ineligible',
    tone: 'error',
    Icon: ShieldAlert,
  },
};

export function ScreeningOutcomeBadge({ outcome }: { outcome: ScreeningOutcome }) {
  const meta = SCREENING_META[outcome];
  const Icon = meta.Icon;
  return (
    <Badge tone={meta.tone} icon={<Icon className="h-3.5 w-3.5" />}>
      {meta.label}
    </Badge>
  );
}
