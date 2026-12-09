import { Moon, Sun } from 'lucide-react';
import { clsx } from 'clsx';
import { useThemeStore } from '@/hooks/useThemeStore';

export function ThemeSoundControls({ className }: { className?: string }) {
  const theme = useThemeStore((s) => s.theme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);

  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        toggleTheme({
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        });
      }}
      aria-pressed={isDark}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={clsx(
        'relative inline-flex h-9 w-9 items-center justify-center rounded-[var(--zw-radius-control)] border',
        'border-[var(--zw-border)] bg-[var(--zw-surface)] text-[var(--zw-ink)]',
        'transition-[background-color,border-color,color,transform] duration-150 ease-[var(--ease-out)]',
        'hover:border-[var(--zw-oxblood)] hover:bg-[var(--zw-rose-wash)]/45 hover:text-[var(--zw-oxblood)]',
        'active:scale-[0.94] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--zw-oxblood)]',
        className,
      )}
    >
      <Sun
        className={clsx(
          'absolute h-4 w-4 transition-[opacity,transform] duration-200 ease-[var(--ease-out)]',
          isDark ? 'opacity-100 rotate-0 scale-100' : 'opacity-0 -rotate-45 scale-75',
        )}
        aria-hidden="true"
      />
      <Moon
        className={clsx(
          'absolute h-4 w-4 transition-[opacity,transform] duration-200 ease-[var(--ease-out)]',
          isDark ? 'opacity-0 rotate-45 scale-75' : 'opacity-100 rotate-0 scale-100',
        )}
        aria-hidden="true"
      />
    </button>
  );
}
