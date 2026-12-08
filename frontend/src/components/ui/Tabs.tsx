import type { ReactNode } from 'react';
import { Tabs as BaseTabs } from '@base-ui/react/tabs';
import { clsx } from 'clsx';

export interface TabOption {
  value: string;
  label: string;
  count?: number;
}

export function Tabs({
  value,
  onValueChange,
  options,
  children,
  className,
}: {
  value: string;
  onValueChange: (value: string) => void;
  options: TabOption[];
  children?: ReactNode;
  className?: string;
}) {
  return (
    <BaseTabs.Root
      value={value}
      onValueChange={(next) => {
        if (typeof next === 'string') onValueChange(next);
      }}
      className={className}
    >
      <BaseTabs.List className="relative flex flex-wrap items-center gap-1 border-b border-[var(--zw-border)] pb-0">
        {options.map((opt) => (
          <BaseTabs.Tab
            key={opt.value}
            value={opt.value}
            className={clsx(
              'relative inline-flex min-h-[42px] items-center gap-2 px-3.5 py-2 text-[14px] font-medium cursor-pointer',
              'text-[var(--zw-ink-muted)] transition-[color] duration-150',
              'hover:text-[var(--zw-ink)]',
              'data-[active]:text-[var(--zw-oxblood)] data-[active]:font-semibold',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--zw-oxblood)] rounded-t-[var(--zw-radius-control)]',
            )}
          >
            <span>{opt.label}</span>
            {typeof opt.count === 'number' && (
              <span className="tabular-nums rounded-full bg-[var(--zw-surface-muted)]/75 px-2 py-0.5 text-[11px] font-semibold text-[var(--zw-ink)]">
                {opt.count}
              </span>
            )}
          </BaseTabs.Tab>
        ))}
        <BaseTabs.Indicator className="absolute bottom-[-1px] left-0 h-[2px] w-[var(--active-tab-width)] translate-x-[var(--active-tab-left)] bg-[var(--zw-oxblood)] transition-[transform,width] duration-200 ease-[var(--ease-out)]" />
      </BaseTabs.List>
      {children}
    </BaseTabs.Root>
  );
}

export const TabPanel = BaseTabs.Panel;
