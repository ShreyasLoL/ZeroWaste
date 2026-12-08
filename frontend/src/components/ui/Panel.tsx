import type { HTMLAttributes, ReactNode } from 'react';
import { clsx } from 'clsx';

type PanelSurface = 'paper' | 'parchment' | 'limestone' | 'rose';

const SURFACE_CLASSES: Record<PanelSurface, string> = {
  paper: 'bg-[var(--zw-surface)] border-[var(--zw-border)]',
  parchment: 'bg-[var(--zw-canvas)] border-[var(--zw-border)]',
  limestone: 'bg-[var(--zw-surface-muted)]/55 border-[var(--zw-border-strong)]/60',
  rose: 'bg-[var(--zw-rose-wash)]/55 border-[var(--zw-dusty-rose)]',
};

export interface PanelProps extends HTMLAttributes<HTMLDivElement> {
  surface?: PanelSurface;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  children: ReactNode;
}

const PADDING_CLASSES = {
  none: '',
  sm: 'p-3.5',
  md: 'p-5',
  lg: 'p-6 sm:p-7',
};

export function Panel({
  surface = 'paper',
  padding = 'md',
  className,
  children,
  ...props
}: PanelProps) {
  return (
    <div
      className={clsx(
        'rounded-[var(--zw-radius-card)] border',
        SURFACE_CLASSES[surface],
        PADDING_CLASSES[padding],
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}
