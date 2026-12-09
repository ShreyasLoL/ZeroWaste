import { create } from 'zustand';
import { playSoundCue, setSoundEngineEnabled } from '@/lib/soundEngine';

export type ThemeMode = 'light' | 'dark';

const THEME_STORAGE_KEY = 'zerowaste-theme-v1';
const SOUND_STORAGE_KEY = 'zerowaste-sound-v1';

function detectInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage access errors
  }
  if (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  ) {
    return 'dark';
  }
  return 'light';
}

function detectInitialSound(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const saved = window.localStorage.getItem(SOUND_STORAGE_KEY);
    if (saved === '0' || saved === 'false') return false;
  } catch {
    // Ignore storage access errors
  }
  return true;
}

export function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', theme === 'dark' ? '#161112' : '#F0EBE3');
  }
}

const initialTheme = detectInitialTheme();
const initialSound = detectInitialSound();
applyThemeToDocument(initialTheme);
setSoundEngineEnabled(initialSound);

interface ThemeAndSoundState {
  theme: ThemeMode;
  soundEnabled: boolean;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: (origin?: { x: number; y: number }) => void;
  toggleSound: () => void;
}

export const useThemeStore = create<ThemeAndSoundState>((set, get) => ({
  theme: initialTheme,
  soundEnabled: initialSound,

  setTheme: (theme) => {
    applyThemeToDocument(theme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota errors
    }
    set({ theme });
  },

  toggleTheme: (origin) => {
    const next: ThemeMode = get().theme === 'dark' ? 'light' : 'dark';
    playSoundCue(next === 'dark' ? 'themeDark' : 'themeLight');

    const commit = () => get().setTheme(next);

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const docWithTransition =
      typeof document !== 'undefined'
        ? (document as Document & {
            startViewTransition?: (cb: () => void) => { ready: Promise<void> };
          })
        : null;

    if (!reducedMotion && origin && docWithTransition?.startViewTransition) {
      const { x, y } = origin;
      const maxRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y),
      );

      const transition = docWithTransition.startViewTransition(() => {
        commit();
      });

      void transition.ready
        .then(() => {
          document.documentElement.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${maxRadius}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: 420,
              easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
              pseudoElement: '::view-transition-new(root)',
            },
          );
        })
        .catch(() => {});
      return;
    }

    commit();
  },

  toggleSound: () => {
    const next = !get().soundEnabled;
    setSoundEngineEnabled(next);
    try {
      window.localStorage.setItem(SOUND_STORAGE_KEY, next ? '1' : '0');
    } catch {
      // Ignore storage quota errors
    }
    if (next) {
      playSoundCue('soundOn', true);
    }
    set({ soundEnabled: next });
  },
}));
