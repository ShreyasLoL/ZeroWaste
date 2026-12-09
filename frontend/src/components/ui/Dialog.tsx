import type { ReactNode } from 'react';
import { Dialog as BaseDialog } from '@base-ui/react/dialog';
import { clsx } from 'clsx';
import { X } from 'lucide-react';

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  variant?: 'modal' | 'drawer';
  maxWidthClassName?: string;
  children: ReactNode;
}

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  variant = 'modal',
  maxWidthClassName = 'max-w-2xl',
  children,
}: DialogProps) {
  return (
    <BaseDialog.Root open={open} onOpenChange={onOpenChange}>
      <BaseDialog.Portal>
        <BaseDialog.Backdrop
          className={clsx(
            'fixed inset-0 z-50 bg-[var(--zw-backdrop)] backdrop-blur-[2px]',
            'transition-opacity duration-200 ease-[var(--ease-out)] data-[ending-style]:duration-150',
            'data-[starting-style]:opacity-0 data-[ending-style]:opacity-0',
          )}
        />
        <BaseDialog.Popup
          className={clsx(
            'fixed z-50 bg-[var(--zw-surface)] text-[var(--zw-ink)] border border-[var(--zw-border)]',
            'overscroll-contain overflow-y-auto shadow-[var(--zw-shadow-modal)]',
            'focus-visible:outline-none',
            variant === 'modal'
              ? clsx(
                  'left-1/2 top-1/2 w-[calc(100vw-24px)] max-h-[calc(100vh-32px)] -translate-x-1/2 -translate-y-1/2',
                  'rounded-[var(--zw-radius-panel)] p-5 sm:p-7',
                  maxWidthClassName,
                  'transition-[opacity,transform] duration-220 ease-[var(--ease-out)] data-[ending-style]:duration-150',
                  'data-[starting-style]:opacity-0 data-[starting-style]:scale-[0.96]',
                  'data-[ending-style]:opacity-0 data-[ending-style]:scale-[0.97]',
                )
              : clsx(
                  'right-0 top-0 bottom-0 w-full max-w-xl border-l',
                  'p-5 sm:p-6',
                  'transition-[opacity,transform] duration-260 ease-[var(--ease-drawer)] data-[ending-style]:duration-180',
                  'data-[starting-style]:opacity-0 data-[starting-style]:translate-x-8',
                  'data-[ending-style]:opacity-0 data-[ending-style]:translate-x-8',
                ),
          )}
        >
          <div className="flex items-start justify-between gap-4 border-b border-[var(--zw-border)] pb-4">
            <div className="min-w-0">
              <BaseDialog.Title className="font-serif text-[22px] font-semibold leading-tight text-[var(--zw-ink)]">
                {title}
              </BaseDialog.Title>
              {description && (
                <BaseDialog.Description className="mt-1 text-[14px] text-[var(--zw-ink-muted)]">
                  {description}
                </BaseDialog.Description>
              )}
            </div>
            <BaseDialog.Close
              aria-label="Close dialog"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--zw-radius-control)] border border-transparent text-[var(--zw-ink-muted)] transition-[background-color,color,transform] duration-150 ease-[var(--ease-out)] hover:bg-[var(--zw-canvas)] hover:text-[var(--zw-ink)] active:scale-[0.95] focus-visible:outline-2 focus-visible:outline-[var(--zw-oxblood)] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </BaseDialog.Close>
          </div>
          <div className="mt-5">{children}</div>
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}
