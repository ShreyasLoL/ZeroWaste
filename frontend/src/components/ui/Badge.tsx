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
import {
  mapAllocationStatusToDisplay,
  mapDonationStatusToDisplay,
  type DisplayStageKey,
} from '@/lib/lifecycle';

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

const STAGE_STYLE_META: Record<
  DisplayStageKey,
  { tone: SemanticTone; Icon: typeof Info }
> = {
  posted: { tone: 'info', Icon: Sparkles },
  claimed: { tone: 'oxblood', Icon: PackageCheck },
  picked_up: { tone: 'success', Icon: Truck },
  delivered: { tone: 'success', Icon: CheckCircle2 },
  cancelled: { tone: 'neutral', Icon: Ban },
  expired: { tone: 'error', Icon: Clock },
};

export function DonationStatusBadge({ status }: { status: DonationStatus }) {
  const display = mapDonationStatusToDisplay(status);
  if (display.needsReview) {
    return (
      <Badge tone="review" icon={<AlertTriangle className="h-3.5 w-3.5" />}>
        {display.label} · Needs review
      </Badge>
    );
  }
  const style =
    status === 'ineligible'
      ? { tone: 'error' as SemanticTone, Icon: ShieldAlert }
      : status === 'pickup_unsuccessful'
        ? { tone: 'error' as SemanticTone, Icon: XCircle }
        : status === 'pickup_scheduled'
          ? { tone: 'oxblood' as SemanticTone, Icon: CalendarClock }
          : STAGE_STYLE_META[display.key];
  const Icon = style.Icon;
  return (
    <Badge tone={style.tone} icon={<Icon className="h-3.5 w-3.5" />}>
      {display.label}
    </Badge>
  );
}

export function AllocationStatusBadge({ status }: { status: AllocationStatus }) {
  const display = mapAllocationStatusToDisplay(status);
  const style =
    status === 'pickup_unsuccessful'
      ? { tone: 'error' as SemanticTone, Icon: XCircle }
      : status === 'pickup_scheduled'
        ? { tone: 'info' as SemanticTone, Icon: CalendarClock }
        : STAGE_STYLE_META[display.key];
  const Icon = style.Icon;
  return (
    <Badge tone={style.tone} icon={<Icon className="h-3.5 w-3.5" />}>
      {display.label}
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
