import { Moon, Sun, Volume2, VolumeX } from 'lucide-react';
import { clsx } from 'clsx';
import { useThemeStore } from '@/hooks/useThemeStore';

export function ThemeSoundControls({ className }: { className?: string }) {
  const theme = useThemeStore((s) => s.theme);
  const soundEnabled = useThemeStore((s) => s.soundEnabled);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);
  const toggleSound = useThemeStore((s) => s.toggleSound);

  const isDark = theme === 'dark';

  return (
    <div className={clsx('inline-flex items-center gap-1.5', className)}>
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

      <button
        type="button"
        onClick={toggleSound}
        aria-pressed={soundEnabled}
        aria-label={soundEnabled ? 'Mute interface sounds' : 'Enable interface sounds'}
        title={soundEnabled ? 'Sound effects on' : 'Sound effects muted'}
        className={clsx(
          'relative inline-flex h-9 w-9 items-center justify-center rounded-[var(--zw-radius-control)] border',
          'transition-[background-color,border-color,color,transform] duration-150 ease-[var(--ease-out)]',
          'active:scale-[0.94] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--zw-oxblood)]',
          soundEnabled
            ? 'border-[var(--zw-border)] bg-[var(--zw-surface)] text-[var(--zw-oxblood)] hover:border-[var(--zw-oxblood)] hover:bg-[var(--zw-rose-wash)]/45'
            : 'border-[var(--zw-border)] bg-[var(--zw-canvas)] text-[var(--zw-ink-muted)] hover:text-[var(--zw-ink)]',
        )}
      >
        {soundEnabled ? (
          <Volume2 className="h-4 w-4" aria-hidden="true" />
        ) : (
          <VolumeX className="h-4 w-4" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
