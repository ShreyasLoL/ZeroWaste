import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { clsx } from 'clsx';
import { Loader2 } from 'lucide-react';

const buttonVariants = cva(
  [
    'inline-flex items-center justify-center gap-2 font-medium',
    'rounded-[var(--zw-radius-control)] cursor-pointer select-none',
    'transition-[background-color,border-color,color,transform,opacity] duration-150 ease-[var(--ease-out)]',
    'active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--zw-oxblood)]',
  ].join(' '),
  {
    variants: {
      variant: {
        primary:
          'bg-[var(--zw-oxblood)] text-[var(--zw-surface)] border border-[var(--zw-oxblood)] hover:bg-[var(--zw-oxblood-hover)] hover:border-[var(--zw-oxblood-hover)]',
        secondary:
          'bg-[var(--zw-surface)] text-[var(--zw-ink)] border border-[var(--zw-border-strong)] hover:bg-[var(--zw-canvas)] hover:border-[var(--zw-ink-muted)]',
        subtle:
          'bg-[var(--zw-surface-muted)]/60 text-[var(--zw-ink)] border border-[var(--zw-border)] hover:bg-[var(--zw-surface-muted)]',
        ghost:
          'bg-transparent text-[var(--zw-ink-muted)] border border-transparent hover:bg-[var(--zw-surface-muted)]/45 hover:text-[var(--zw-ink)]',
        danger:
          'bg-[var(--zw-error-bg)] text-[var(--zw-error-fg)] border border-[var(--zw-error-border)] hover:bg-[var(--zw-error-hover)]',
      },
      size: {
        sm: 'min-h-[36px] px-3 py-1.5 text-[13px]',
        md: 'min-h-[42px] px-4 py-2 text-[14px]',
        lg: 'min-h-[46px] px-5 py-2.5 text-[15px]',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, loading = false, disabled, children, type = 'button', ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        className={clsx(buttonVariants({ variant, size }), className)}
        {...props}
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />}
        {children}
      </button>
    );
  },
);

Button.displayName = 'Button';
