import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import NumberFlow from '@number-flow/react';
import {
  ArrowRight,
  Clock,
  RotateCcw,
} from 'lucide-react';
import { HeroMapRedistribution } from '@/components/graphics/HeroMapRedistribution';
import type { DispatchStateSnapshot } from '@/components/graphics/heroMapEngine';
import { AuthDialog } from '@/components/layout/AuthDialog';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { SiteHeader } from '@/components/layout/SiteHeader';
import type { OrganizationRole } from '@/types/domain';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Panel';
import { TabPanel, Tabs } from '@/components/ui/Tabs';
import { useLiveExpiryMonitor } from '@/hooks/useLiveClock';
import { usePlatformStore } from '@/hooks/usePlatformStore';
import { playSoundCue } from '@/lib/soundEngine';
import {
  EXCEPTIONAL_LIFECYCLE_STATES,
  PRIMARY_LIFECYCLE_STAGES,
} from '@/lib/lifecycle';
import { STORAGE_AGE_THRESHOLDS } from '@/lib/screening';

const STORAGE_WINDOWS = [
  {
    id: 'hot',
    label: 'Hot-held (≥ 60 °C)',
    eligibleHours: STORAGE_AGE_THRESHOLDS.hot_held_above_60c.eligibleMaxHours,
    reviewMaxHours: STORAGE_AGE_THRESHOLDS.hot_held_above_60c.reviewMaxHours,
    scaleMaxHours: 24,
    note: 'Cooked institutional trays held in electric warmers or insulated Cambro carriers. Rapid dispatch prioritized.',
  },
  {
    id: 'chilled',
    label: 'Refrigerated (≤ 5 °C)',
    eligibleHours: STORAGE_AGE_THRESHOLDS.refrigerated_below_5c.eligibleMaxHours,
    reviewMaxHours: STORAGE_AGE_THRESHOLDS.refrigerated_below_5c.reviewMaxHours,
    scaleMaxHours: 28,
    note: 'Blast-chilled prepared meals and dairy. Requires insulated totes or refrigerated van transport.',
  },
  {
    id: 'ambient',
    label: 'Ambient dry',
    eligibleHours: STORAGE_AGE_THRESHOLDS.ambient_dry.eligibleMaxHours,
    reviewMaxHours: STORAGE_AGE_THRESHOLDS.ambient_dry.reviewMaxHours,
    scaleMaxHours: 40,
    note: 'Unstuffed bakery goods, produce, and sealed dry staples. Excluded for cooked meals or chilled dairy.',
  },
  {
    id: 'frozen',
    label: 'Frozen (≤ −18 °C)',
    eligibleHours: STORAGE_AGE_THRESHOLDS.frozen_below_minus18c.eligibleMaxHours,
    reviewMaxHours: STORAGE_AGE_THRESHOLDS.frozen_below_minus18c.reviewMaxHours,
    scaleMaxHours: 128,
    note: 'Longer redistribution horizon when recipient NGOs confirm freezer receiving capacity.',
  },
] as const;

const HERO_HEADLINE = 'Surplus has somewhere to go.';

const BEAT_ONE_START_MS = 60;
const BEAT_ONE_STEP_MS = 74;
const QUESTION_SHOW_MS = 575;
const QUESTION_HIDE_MS = 1020;
const DOT_SHOW_MS = [1060, 1185, 1310] as const;
const DOTS_CLEAR_MS = 1580;
const BEAT_TWO_START_MS = 1630;
const BEAT_TWO_STEP_MS = 52;
const CHAR_REVEAL_MS = 165;

const HERO_WORDS = (() => {
  const words = HERO_HEADLINE.split(' ');
  let beat2ElapsedMs = BEAT_TWO_START_MS;
  let globalCharIndex = 0;

  return words.map((word, wordIdx) => {
    const isBeatOne = wordIdx === 0;
    let beat1ElapsedMs = BEAT_ONE_START_MS;
    const chars = Array.from(word).map((ch) => {
      const charIdx = globalCharIndex++;
      if (isBeatOne) {
        const delayMs = beat1ElapsedMs;
        beat1ElapsedMs += BEAT_ONE_STEP_MS;
        return { ch, delayMs, charIdx };
      }
      const delayMs = beat2ElapsedMs;
      beat2ElapsedMs += BEAT_TWO_STEP_MS;
      return { ch, delayMs, charIdx };
    });
    if (!isBeatOne && wordIdx < words.length - 1) {
      beat2ElapsedMs += BEAT_TWO_STEP_MS;
    }
    return {
      word,
      chars,
      hasSpace: wordIdx < words.length - 1,
    };
  });
})();

const HERO_CHAR_DELAYS_MS = HERO_WORDS.flatMap((w) => w.chars.map((c) => c.delayMs));
const HERO_LAST_CHAR_MS = HERO_CHAR_DELAYS_MS[HERO_CHAR_DELAYS_MS.length - 1] ?? BEAT_TWO_START_MS;
const CARET_FADE_START_MS = HERO_LAST_CHAR_MS + 260;
const CARET_FADE_END_MS = CARET_FADE_START_MS + 340;

interface MeasuredCharBox {
  left: number;
  right: number;
  top: number;
  height: number;
}

function easeOutQuadCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

function HeroTypedHeadline({ immediate }: { immediate: boolean }) {
  const wrapRef = useRef<HTMLSpanElement | null>(null);
  const caretRef = useRef<HTMLSpanElement | null>(null);
  const suffixWrapRef = useRef<HTMLSpanElement | null>(null);
  const questionRef = useRef<HTMLSpanElement | null>(null);
  const dotsContainerRef = useRef<HTMLSpanElement | null>(null);
  const dotRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const charRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const boxesRef = useRef<MeasuredCharBox[]>([]);
  const suffixMetricsRef = useRef<{ qWidth: number; dotRights: number[] }>({
    qWidth: 0,
    dotRights: [0, 0, 0],
  });

  const measureBoxes = useCallback(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const wrapRect = wrap.getBoundingClientRect();
    boxesRef.current = charRefs.current.map((el) => {
      if (!el) return { left: 0, right: 0, top: 0, height: 0 };
      const r = el.getBoundingClientRect();
      return {
        left: r.left - wrapRect.left,
        right: r.right - wrapRect.left,
        top: r.top - wrapRect.top,
        height: r.height,
      };
    });

    const qRect = questionRef.current?.getBoundingClientRect();
    const dotsWrapRect = dotsContainerRef.current?.getBoundingClientRect();
    suffixMetricsRef.current = {
      qWidth: qRect ? qRect.width : 0,
      dotRights: [0, 1, 2].map((idx) => {
        const d = dotRefs.current[idx];
        if (!d || !dotsWrapRect) return 0;
        return d.getBoundingClientRect().right - dotsWrapRect.left;
      }),
    };
  }, []);

  useLayoutEffect(() => {
    measureBoxes();
    const wrap = wrapRef.current;
    if (!wrap || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measureBoxes());
    ro.observe(wrap);
    if (document.fonts?.ready) {
      void document.fonts.ready.then(() => measureBoxes());
    }
    return () => ro.disconnect();
  }, [measureBoxes]);

  useEffect(() => {
    const hideTransientSuffix = () => {
      if (questionRef.current) {
        questionRef.current.style.opacity = '0';
      }
      for (const d of dotRefs.current) {
        if (d) d.style.opacity = '0';
      }
    };

    const showAllStatic = () => {
      for (const el of charRefs.current) {
        if (!el) continue;
        el.style.opacity = '1';
        el.style.transform = 'translate3d(0, 0, 0)';
      }
      hideTransientSuffix();
      if (caretRef.current) {
        caretRef.current.style.opacity = '0';
      }
    };

    if (immediate) {
      showAllStatic();
      return;
    }

    measureBoxes();
    let rafId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const boxes = boxesRef.current;
      let latestIdx = -1;

      for (let i = 0; i < HERO_CHAR_DELAYS_MS.length; i++) {
        const el = charRefs.current[i];
        if (!el) continue;
        const startMs = HERO_CHAR_DELAYS_MS[i]!;
        if (elapsed >= startMs) {
          latestIdx = i;
          const p = Math.min(1, (elapsed - startMs) / CHAR_REVEAL_MS);
          const eased = easeOutQuadCubic(p);
          el.style.opacity = String(eased);
          el.style.transform = `translate3d(0, ${(1 - eased) * 4}px, 0)`;
        } else {
          el.style.opacity = '0';
          el.style.transform = 'translate3d(0, 4px, 0)';
        }
      }

      const box6 = boxes[6];
      if (suffixWrapRef.current && box6 && box6.height > 0) {
        suffixWrapRef.current.style.transform = `translate3d(${box6.right.toFixed(1)}px, ${box6.top.toFixed(1)}px, 0)`;
      }

      const inQuestionBeat = elapsed >= QUESTION_SHOW_MS && elapsed < QUESTION_HIDE_MS;
      const inDotsBeat = elapsed >= DOT_SHOW_MS[0] && elapsed < DOTS_CLEAR_MS;

      if (questionRef.current) {
        if (inQuestionBeat) {
          const qp = easeOutQuadCubic((elapsed - QUESTION_SHOW_MS) / 90);
          questionRef.current.style.opacity = String(qp);
          questionRef.current.style.transform = `translate3d(0, ${(1 - qp) * 3}px, 0)`;
        } else {
          questionRef.current.style.opacity = '0';
        }
      }

      let lastVisibleDot = -1;
      for (let k = 0; k < DOT_SHOW_MS.length; k++) {
        const d = dotRefs.current[k];
        if (!d) continue;
        if (inDotsBeat && elapsed >= DOT_SHOW_MS[k]!) {
          lastVisibleDot = k;
          const dp = easeOutQuadCubic((elapsed - DOT_SHOW_MS[k]!) / 80);
          d.style.opacity = String(dp);
          d.style.transform = `translate3d(0, ${(1 - dp) * 2}px, 0)`;
        } else {
          d.style.opacity = '0';
        }
      }

      const caret = caretRef.current;
      if (caret && boxes.length > 0) {
        const targetIdx = latestIdx >= 0 ? latestIdx : 0;
        let caretBox = boxes[targetIdx];
        let cx = latestIdx >= 0 && caretBox ? caretBox.right + 2 : caretBox ? Math.max(0, caretBox.left - 3) : 0;

        if (elapsed >= QUESTION_SHOW_MS && elapsed < BEAT_TWO_START_MS && box6 && box6.height > 0) {
          caretBox = box6;
          if (inQuestionBeat) {
            cx = box6.right + suffixMetricsRef.current.qWidth + 2;
          } else if (inDotsBeat && lastVisibleDot >= 0) {
            cx = box6.right + (suffixMetricsRef.current.dotRights[lastVisibleDot] ?? 0) + 2;
          } else {
            cx = box6.right + 2;
          }
        }

        if (caretBox && caretBox.height > 0) {
          const cy = caretBox.top + caretBox.height * 0.11;
          const ch = Math.max(20, caretBox.height * 0.78);
          caret.style.height = `${ch.toFixed(1)}px`;
          caret.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)`;

          let caretOpacity = 0.88;
          if (inQuestionBeat || (inDotsBeat && elapsed >= DOT_SHOW_MS[2])) {
            caretOpacity = 0.68 + 0.24 * Math.cos(((elapsed - QUESTION_SHOW_MS) / 260) * Math.PI);
          } else if (elapsed >= CARET_FADE_START_MS) {
            const fadeT = Math.min(
              1,
              (elapsed - CARET_FADE_START_MS) / (CARET_FADE_END_MS - CARET_FADE_START_MS),
            );
            caretOpacity = 0.88 * (1 - fadeT);
          }
          caret.style.opacity = String(Math.max(0, caretOpacity));
        }
      }

      if (elapsed < CARET_FADE_END_MS + 40) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        showAllStatic();
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [immediate, measureBoxes]);

  return (
    <h1 className="font-serif text-[clamp(42px,6.2vw,82px)] font-semibold leading-[1.04] tracking-[-0.028em] text-[var(--zw-ink)]">
      <span className="sr-only">{HERO_HEADLINE}</span>
      <span ref={wrapRef} aria-hidden="true" className="relative inline-block">
        {HERO_WORDS.map((wordObj, wIdx) => (
          <span key={wIdx} className="inline-block whitespace-nowrap">
            {wordObj.chars.map((c) => (
              <span
                key={c.charIdx}
                ref={(node) => {
                  charRefs.current[c.charIdx] = node;
                }}
                style={{
                  opacity: immediate ? 1 : 0,
                  transform: immediate ? 'translate3d(0, 0, 0)' : 'translate3d(0, 4px, 0)',
                }}
                className="inline-block will-change-[transform,opacity]"
              >
                {c.ch}
              </span>
            ))}
            {wordObj.hasSpace ? '\u00A0' : null}
          </span>
        ))}
        {!immediate && (
          <span
            ref={suffixWrapRef}
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 select-none whitespace-nowrap"
          >
            <span
              ref={questionRef}
              style={{ opacity: 0 }}
              className="inline-block will-change-[transform,opacity]"
            >
              ?
            </span>
            <span ref={dotsContainerRef} className="absolute top-0 left-0 inline-block whitespace-nowrap">
              {[0, 1, 2].map((dotIdx) => (
                <span
                  key={dotIdx}
                  ref={(node) => {
                    dotRefs.current[dotIdx] = node;
                  }}
                  style={{ opacity: 0 }}
                  className="inline-block will-change-[transform,opacity]"
                >
                  .
                </span>
              ))}
            </span>
          </span>
        )}
        {!immediate && (
          <span
            ref={caretRef}
            aria-hidden="true"
            style={{ opacity: 0 }}
            className="pointer-events-none absolute top-0 left-0 w-[2.5px] rounded-full bg-[var(--zw-oxblood)] will-change-[transform,opacity]"
          />
        )}
      </span>
    </h1>
  );
}

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return true;
    return window.matchMedia('(min-width: 768px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = () => setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isDesktop;
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

export function LandingPage() {
  useLiveExpiryMonitor();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const isDesktop = useIsDesktop();
  const prefersReducedMotion = usePrefersReducedMotion();
  const [selectedRouteIndex, setSelectedRouteIndex] = useState<number | null>(null);
  const [replayNonce, setReplayNonce] = useState(0);

  const [showParagraph, setShowParagraph] = useState(() => prefersReducedMotion);
  const [showOptions, setShowOptions] = useState(() => prefersReducedMotion);
  const [instantHeadline, setInstantHeadline] = useState(() => prefersReducedMotion);
  const paragraphRevealedRef = useRef(prefersReducedMotion);

  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signup');
  const [authRole, setAuthRole] = useState<OrganizationRole>('donor');

  const revealAllImmediately = useCallback(() => {
    paragraphRevealedRef.current = true;
    setInstantHeadline(true);
    setShowParagraph(true);
    setShowOptions(true);
  }, []);

  useEffect(() => {
    if (prefersReducedMotion) {
      revealAllImmediately();
    }
  }, [prefersReducedMotion, revealAllImmediately]);

  // Fallback guarantee so paragraph reveals cleanly right after Beat 2 even without Canvas 2D
  useEffect(() => {
    if (showParagraph || prefersReducedMotion) return;
    const fallbackTimer = window.setTimeout(() => {
      paragraphRevealedRef.current = true;
      setShowParagraph(true);
    }, 2680);
    return () => window.clearTimeout(fallbackTimer);
  }, [showParagraph, prefersReducedMotion]);

  // Options appear slightly after paragraph so both are settled cleanly well before vehicle reaches 70%
  useEffect(() => {
    if (!showParagraph || showOptions) return;
    const optionsTimer = window.setTimeout(() => setShowOptions(true), 260);
    return () => window.clearTimeout(optionsTimer);
  }, [showParagraph, showOptions]);

  const handleHeroDispatchChange = useCallback((snap: DispatchStateSnapshot) => {
    if (paragraphRevealedRef.current) return;
    if (
      (snap.storyAct === 'van_departure' && snap.progress >= 0.14) ||
      snap.storyAct === 'zoom_out' ||
      snap.storyAct === 'arrived_2d' ||
      snap.storyAct === 'network_2d'
    ) {
      paragraphRevealedRef.current = true;
      setShowParagraph(true);
    }
  }, []);

  const handleReplayStory = () => {
    playSoundCue('step');
    revealAllImmediately();
    setSelectedRouteIndex(null);
    setReplayNonce((n) => n + 1);
  };
  const [selectedStorageId, setSelectedStorageId] = useState<(typeof STORAGE_WINDOWS)[number]['id']>('hot');
  const [selectedStageIdx, setSelectedStageIdx] = useState(3);
  const [selectedExceptionIdx, setSelectedExceptionIdx] = useState<number | null>(null);

  const profile = usePlatformStore((s) => s.profile);
  const enterDemoRole = usePlatformStore((s) => s.enterDemoRole);
  const donations = usePlatformStore((s) => s.donations);
  const allocations = usePlatformStore((s) => s.allocations);
  const getImpactSnapshot = usePlatformStore((s) => s.getImpactSnapshot);
  const impact = getImpactSnapshot();
  void donations;
  void allocations;

  useEffect(() => {
    if (searchParams.get('auth') === '1') {
      const requestedMode = searchParams.get('mode') === 'signup' ? 'signup' : 'signin';
      const requestedRole: OrganizationRole = searchParams.get('role') === 'ngo' ? 'ngo' : 'donor';
      setAuthMode(requestedMode);
      setAuthRole(requestedRole);
      setAuthOpen(true);

      const next = new URLSearchParams(searchParams);
      next.delete('auth');
      next.delete('mode');
      next.delete('role');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const openRoleAuth = (mode: 'signin' | 'signup', role: OrganizationRole = 'donor') => {
    setAuthMode(mode);
    setAuthRole(role);
    setAuthOpen(true);
  };

  const activeStorage = STORAGE_WINDOWS.find((w) => w.id === selectedStorageId) ?? STORAGE_WINDOWS[0];
  const activeStage = PRIMARY_LIFECYCLE_STAGES[selectedStageIdx] ?? PRIMARY_LIFECYCLE_STAGES[0]!;
  const activeException =
    selectedExceptionIdx !== null ? EXCEPTIONAL_LIFECYCLE_STATES[selectedExceptionIdx] : null;

  return (
    <div className="min-h-screen bg-[var(--zw-canvas)] text-[var(--zw-ink)]">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <SiteHeader onOpenAuth={(mode) => openRoleAuth(mode, 'donor')} />

      <main id="main-content">
        {/* HERO — Integrated editorial typography + Parchment Map Redistribution */}
        <section className="relative overflow-hidden border-b border-[var(--zw-border)]">
          {/* Desktop full-bleed map entering zone (mounted only at md+ so one engine runs) */}
          {isDesktop && (
            <div className="absolute inset-0 z-0">
              <HeroMapRedistribution
                anchorMode="right"
                selectedRouteIndex={selectedRouteIndex}
                replayNonce={replayNonce}
                onDispatchChange={handleHeroDispatchChange}
                onSelectRoute={setSelectedRouteIndex}
                className="h-full w-full"
              />
            </div>
          )}

          {/* Seamless parchment/espresso fade protecting left editorial typography without washing out the right map */}
          <div
            aria-hidden="true"
            className="hidden md:block pointer-events-none absolute inset-y-0 left-0 z-[1] w-[48%] zw-hero-scrim"
          />

          <div className="pointer-events-none relative z-10 mx-auto grid md:min-h-[620px] lg:min-h-[680px] max-w-[1440px] grid-cols-1 md:grid-cols-12 items-center px-4 pt-12 pb-8 sm:px-6 md:py-16 lg:px-10">
            <div
              onFocusCapture={revealAllImmediately}
              className="pointer-events-auto md:col-span-6 lg:col-span-5 space-y-6"
            >
              <HeroTypedHeadline immediate={prefersReducedMotion || instantHeadline} />

              <p
                className={`max-w-[52ch] text-[17px] leading-[1.62] text-[var(--zw-ink-muted)] transition-[opacity,transform] duration-[500ms] ease-[var(--ease-out)] ${
                  showParagraph ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2.5'
                }`}
              >
                ZeroWaste connects institutional kitchens, hostels, and event caterers with nearby NGOs through time-sensitive pickup coordination, preliminary screening rules, and transparent allocation matching.
              </p>

              <div
                className={`space-y-2.5 pt-2 transition-[opacity,transform] duration-[460ms] ease-[var(--ease-out)] ${
                  showOptions
                    ? 'opacity-100 translate-y-0 pointer-events-auto'
                    : 'opacity-0 translate-y-2 pointer-events-none'
                }`}
              >
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    variant="primary"
                    size="lg"
                    onClick={() => {
                      if (profile?.role === 'donor') {
                        navigate('/donor?new=1');
                      } else {
                        openRoleAuth('signup', 'donor');
                      }
                    }}
                  >
                    Donate food
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  <Button
                    variant="secondary"
                    size="lg"
                    onClick={() => {
                      if (profile?.role === 'ngo') {
                        navigate('/ngo');
                      } else {
                        openRoleAuth('signup', 'ngo');
                      }
                    }}
                  >
                    Find available donations
                  </Button>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[13px] text-[var(--zw-ink-muted)]">
                  <span>Explore immediately without an account:</span>
                  <button
                    type="button"
                    onClick={() => {
                      enterDemoRole('donor');
                      navigate('/donor');
                    }}
                    className="rounded-full border border-[var(--zw-border-strong)] bg-[var(--zw-surface)]/85 px-3 py-1 text-[12.5px] font-medium text-[var(--zw-ink)] transition-colors hover:border-[var(--zw-oxblood)] hover:text-[var(--zw-oxblood)] cursor-pointer"
                  >
                    Try as restaurant
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      enterDemoRole('ngo');
                      navigate('/ngo');
                    }}
                    className="rounded-full border border-[var(--zw-border-strong)] bg-[var(--zw-surface)]/85 px-3 py-1 text-[12.5px] font-medium text-[var(--zw-ink)] transition-colors hover:border-[var(--zw-oxblood)] hover:text-[var(--zw-oxblood)] cursor-pointer"
                  >
                    Try as NGO
                  </button>
                </div>
              </div>
            </div>

            {/* Mobile framed map view (mounted only below md) */}
            {!isDesktop && (
              <div className="pointer-events-auto mt-8">
                <HeroMapRedistribution
                  anchorMode="center"
                  selectedRouteIndex={selectedRouteIndex}
                  replayNonce={replayNonce}
                  onDispatchChange={handleHeroDispatchChange}
                  onSelectRoute={setSelectedRouteIndex}
                  className="h-[320px] w-full rounded-[var(--zw-radius-card)] border border-[var(--zw-border)]"
                />
                <div className="mt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={handleReplayStory}
                    aria-label="Replay 3D to 2D dispatch story"
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--zw-border)]/55 bg-[var(--zw-canvas)]/60 px-2.5 py-1 text-[11px] font-medium text-[var(--zw-ink-muted)]/80 backdrop-blur-[2px] transition-[color,background-color,border-color,opacity,transform] duration-150 ease-[var(--ease-out)] hover:border-[var(--zw-border)] hover:bg-[var(--zw-surface)]/85 hover:text-[var(--zw-ink)] active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--zw-oxblood)] cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3 opacity-75" aria-hidden="true" />
                    Replay
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Subtle bottom-right Replay control on desktop hero */}
          {isDesktop && (
            <button
              type="button"
              onClick={handleReplayStory}
              aria-label="Replay 3D to 2D dispatch story"
              className="absolute bottom-4 right-5 z-20 inline-flex items-center gap-1.5 rounded-full border border-[var(--zw-border)]/55 bg-[var(--zw-canvas)]/60 px-2.5 py-1 text-[11px] font-medium text-[var(--zw-ink-muted)]/80 backdrop-blur-[2px] transition-[color,background-color,border-color,opacity,transform] duration-150 ease-[var(--ease-out)] hover:border-[var(--zw-border)] hover:bg-[var(--zw-surface)]/85 hover:text-[var(--zw-ink)] active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--zw-oxblood)] cursor-pointer"
            >
              <RotateCcw className="h-3 w-3 opacity-75" aria-hidden="true" />
              Replay
            </button>
          )}
        </section>

        {/* SECTION 2 — The coordination & perishability window */}
        <section id="problem" className="border-b border-[var(--zw-border)] bg-[var(--zw-surface)]">
          <div className="mx-auto grid max-w-[1440px] gap-10 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:px-10 lg:py-24">
            <div className="lg:col-span-5 space-y-4">
              <h2 className="font-serif text-[clamp(28px,3.2vw,40px)] font-semibold leading-[1.12] tracking-[-0.02em] text-[var(--zw-ink)]">
                Edible surplus fails in the hours between preparation and dispatch.
              </h2>
              <p className="text-[16px] leading-[1.65] text-[var(--zw-ink-muted)]">
                Institutional kitchens know what went unserved as soon as a meal period ends. Nearby shelters and community kitchens often lack visibility into quantity, storage temperature, allergens, and whether a courier can reach the dock before the holding window closes.
              </p>
              <p className="text-[16px] leading-[1.65] text-[var(--zw-ink-muted)]">
                ZeroWaste turns ad-hoc phone trees into structured coordination: every listing records preparation age, storage mode, and collection deadlines up front.
              </p>
            </div>

            <div className="lg:col-span-7">
              <Panel surface="parchment" padding="lg" className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[14px] font-semibold text-[var(--zw-ink)]">
                    Configured preliminary screening horizons (demo criteria)
                  </span>
                  <Badge tone="neutral" icon={<Clock className="h-3.5 w-3.5" />}>
                    Rule-based thresholds
                  </Badge>
                </div>

                <Tabs
                  value={selectedStorageId}
                  onValueChange={(next) => {
                    playSoundCue('tap');
                    setSelectedStorageId(next as (typeof STORAGE_WINDOWS)[number]['id']);
                  }}
                  options={STORAGE_WINDOWS.map((w) => ({
                    value: w.id,
                    label: w.label,
                  }))}
                >
                  <TabPanel value={activeStorage.id} className="space-y-4 pt-4">
                    {/* Proportional timeline bar */}
                    <div className="space-y-2.5">
                      <div className="h-5 w-full overflow-hidden rounded-full border border-[var(--zw-border)] bg-[var(--zw-surface)] flex">
                        <div
                          style={{ width: `${(activeStorage.eligibleHours / activeStorage.scaleMaxHours) * 100}%` }}
                          className="h-full bg-[var(--zw-oxblood)] transition-[width] duration-220 ease-[var(--ease-out)]"
                          title={`Eligible consideration window: 0–${activeStorage.eligibleHours}h`}
                        />
                        <div
                          style={{
                            width: `${((activeStorage.reviewMaxHours - activeStorage.eligibleHours) / activeStorage.scaleMaxHours) * 100}%`,
                          }}
                          className="h-full bg-[var(--zw-dusty-rose)] transition-[width] duration-220 ease-[var(--ease-out)]"
                          title={`Manual review zone: ${activeStorage.eligibleHours}–${activeStorage.reviewMaxHours}h`}
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-3 text-[12px] tabular-nums text-[var(--zw-ink-muted)]">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-sm bg-[var(--zw-oxblood)]" aria-hidden="true" />
                          Eligible for consideration: 0–{activeStorage.eligibleHours}h
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-sm bg-[var(--zw-dusty-rose)]" aria-hidden="true" />
                          Requires manual review: {activeStorage.eligibleHours}–{activeStorage.reviewMaxHours}h
                        </span>
                        <span>
                          &gt; {activeStorage.reviewMaxHours}h: Ineligible
                        </span>
                      </div>
                    </div>

                    <p className="text-[14px] leading-[1.6] text-[var(--zw-ink-muted)]">
                      {activeStorage.note}
                    </p>
                  </TabPanel>
                </Tabs>

                <p className="border-t border-[var(--zw-border)] pt-3 text-[12px] text-[var(--zw-ink-muted)]">
                  Preliminary software screening checks configured time and storage criteria only; it never substitutes for physical human food-safety inspection at handoff.
                </p>
              </Panel>
            </div>
          </div>
        </section>

        {/* SECTION 3 — Interactive Donation Lifecycle */}
        <section id="lifecycle" className="border-b border-[var(--zw-border)] bg-[var(--zw-canvas)]">
          <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:px-10 lg:py-24 space-y-10">
            <div className="max-w-2xl space-y-3">
              <h2 className="font-serif text-[clamp(28px,3.2vw,40px)] font-semibold leading-[1.12] tracking-[-0.02em] text-[var(--zw-ink)]">
                Every handoff follows an explicit state contract.
              </h2>
              <p className="text-[16px] text-[var(--zw-ink-muted)]">
                Allocations live independently from donation records so one surplus batch can serve multiple NGOs without misreporting partial interest as collected food.
              </p>
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {PRIMARY_LIFECYCLE_STAGES.map((stage, idx) => {
                    const active = selectedExceptionIdx === null && selectedStageIdx === idx;
                    return (
                      <button
                        key={stage.status}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          playSoundCue('tap');
                          setSelectedStageIdx(idx);
                          setSelectedExceptionIdx(null);
                        }}
                        className={`text-left rounded-[var(--zw-radius-control)] border px-3.5 py-3 transition-[background-color,border-color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.98] cursor-pointer ${
                          active
                            ? 'border-[var(--zw-oxblood)] bg-[var(--zw-surface)]'
                            : 'border-[var(--zw-border)] bg-[var(--zw-surface)]/55 hover:bg-[var(--zw-surface)]'
                        }`}
                      >
                        <div className="font-mono text-[11px] tabular-nums text-[var(--zw-ink-muted)]">
                          Stage {idx + 1}
                        </div>
                        <div className={`mt-0.5 text-[14px] font-semibold ${active ? 'text-[var(--zw-oxblood)]' : 'text-[var(--zw-ink)]'}`}>
                          {stage.label}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="pt-2">
                  <div className="mb-2 text-[12px] font-semibold text-[var(--zw-ink-muted)]">
                    Exceptional &amp; guarded states
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {EXCEPTIONAL_LIFECYCLE_STATES.map((exc, idx) => {
                      const active = selectedExceptionIdx === idx;
                      return (
                        <button
                          key={exc.status}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            playSoundCue('tap');
                            setSelectedExceptionIdx(idx);
                          }}
                          className={`rounded-full border px-3 py-1 text-[12px] font-medium transition-[background-color,border-color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.97] cursor-pointer ${
                            active
                              ? 'border-[var(--zw-oxblood)] bg-[var(--zw-rose-wash)] text-[var(--zw-oxblood)]'
                              : 'border-[var(--zw-border)] bg-[var(--zw-surface)] text-[var(--zw-ink-muted)] hover:text-[var(--zw-ink)]'
                          }`}
                        >
                          {exc.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5">
                <Panel surface="paper" padding="lg" className="h-full flex flex-col justify-between gap-5">
                  {activeException ? (
                    <div className="space-y-3">
                      <Badge tone="review">Exceptional state</Badge>
                      <h3 className="font-serif text-[26px] font-semibold text-[var(--zw-ink)]">
                        {activeException.label}
                      </h3>
                      <p className="text-[15px] leading-[1.6] text-[var(--zw-ink-muted)]">
                        {activeException.summary}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <Badge tone="oxblood">{activeStage.actor}</Badge>
                      <h3 className="font-serif text-[26px] font-semibold text-[var(--zw-ink)]">
                        {activeStage.label}
                      </h3>
                      <p className="text-[15px] leading-[1.6] text-[var(--zw-ink-muted)]">
                        {activeStage.summary}
                      </p>
                    </div>
                  )}

                  <div className="border-t border-[var(--zw-border)] pt-4 flex items-center justify-between text-[13px]">
                    <span className="text-[var(--zw-ink-muted)]">Verification check</span>
                    <span className="font-mono text-[12px] text-[var(--zw-ink)]">
                      {activeException ? 'Automated safety guard' : activeStage.backendOwner}
                    </span>
                  </div>
                </Panel>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 4 — Role Workflows: Donor vs NGO */}
        <section id="handoff" className="border-b border-[var(--zw-border)] bg-[var(--zw-surface)]">
          <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:px-10 lg:py-24 space-y-12">
            <div className="max-w-xl">
              <h2 className="font-serif text-[clamp(28px,3.2vw,40px)] font-semibold leading-[1.12] tracking-[-0.02em] text-balance text-[var(--zw-ink)]">
                Built for clarity on both sides of the handoff.
              </h2>
            </div>

            <div className="grid border-t border-[var(--zw-border)] divide-y divide-[var(--zw-border)] lg:grid-cols-2 lg:divide-y-0 lg:divide-x">
              <div className="flex flex-col justify-between gap-8 pt-8 pb-10 lg:pt-10 lg:pb-2 lg:pr-14">
                <div className="space-y-6">
                  <div className="space-y-2.5">
                    <h3 className="font-serif text-[26px] sm:text-[28px] font-semibold leading-[1.18] tracking-[-0.02em] text-[var(--zw-ink)]">
                      For donor kitchens
                    </h3>
                    <p className="max-w-[44ch] text-[15.5px] leading-[1.65] text-[var(--zw-ink-muted)]">
                      Log surplus batches in under a minute. Flagged items pause for manual review before reaching any partner feed.
                    </p>
                  </div>

                  <dl className="divide-y divide-[var(--zw-border)]/70 border-t border-[var(--zw-border)]/70 text-[14px]">
                    <div className="flex items-baseline justify-between gap-4 py-3">
                      <dt className="font-medium text-[var(--zw-ink)]">Multi-NGO splits</dt>
                      <dd className="text-[13.5px] text-[var(--zw-ink-muted)]">Partial servings tracked per claim</dd>
                    </div>
                    <div className="flex items-baseline justify-between gap-4 py-3">
                      <dt className="font-medium text-[var(--zw-ink)]">Urgency alerts</dt>
                      <dd className="text-[13.5px] tabular-nums text-[var(--zw-ink-muted)]">Flagged under 2h remaining</dd>
                    </div>
                    <div className="flex items-baseline justify-between gap-4 py-3">
                      <dt className="font-medium text-[var(--zw-ink)]">Dock verification</dt>
                      <dd className="text-[13.5px] tabular-nums text-[var(--zw-ink-muted)]">3-point handoff sign-off</dd>
                    </div>
                  </dl>
                </div>

                <div>
                  <Button
                    variant="primary"
                    className="group"
                    onClick={() => {
                      enterDemoRole('donor');
                      navigate('/donor');
                    }}
                  >
                    Try as restaurant
                    <ArrowRight
                      className="h-4 w-4 transition-transform duration-150 ease-[var(--ease-out)] group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </Button>
                </div>
              </div>

              <div className="flex flex-col justify-between gap-8 pt-10 lg:pt-10 lg:pb-2 lg:pl-14">
                <div className="space-y-6">
                  <div className="space-y-2.5">
                    <h3 className="font-serif text-[26px] sm:text-[28px] font-semibold leading-[1.18] tracking-[-0.02em] text-[var(--zw-ink)]">
                      For recipient NGOs
                    </h3>
                    <p className="max-w-[44ch] text-[15.5px] leading-[1.65] text-[var(--zw-ink-muted)]">
                      Every nearby match explains why it fits across seven operational factors—never an opaque score.
                    </p>
                  </div>

                  <dl className="divide-y divide-[var(--zw-border)]/70 border-t border-[var(--zw-border)]/70 text-[14px]">
                    <div className="flex items-baseline justify-between gap-4 py-3">
                      <dt className="font-medium text-[var(--zw-ink)]">Distance &amp; transit</dt>
                      <dd className="text-[13.5px] tabular-nums text-[var(--zw-ink-muted)]">22% weight</dd>
                    </div>
                    <div className="flex items-baseline justify-between gap-4 py-3">
                      <dt className="font-medium text-[var(--zw-ink)]">Remaining window</dt>
                      <dd className="text-[13.5px] tabular-nums text-[var(--zw-ink-muted)]">18% weight</dd>
                    </div>
                    <div className="flex items-baseline justify-between gap-4 py-3">
                      <dt className="font-medium text-[var(--zw-ink)]">Capacity, diet &amp; window fit</dt>
                      <dd className="text-[13.5px] tabular-nums text-[var(--zw-ink-muted)]">60% across 5 factors</dd>
                    </div>
                  </dl>
                </div>

                <div>
                  <Button
                    variant="secondary"
                    className="group"
                    onClick={() => {
                      enterDemoRole('ngo');
                      navigate('/ngo');
                    }}
                  >
                    Try as NGO
                    <ArrowRight
                      className="h-4 w-4 transition-transform duration-150 ease-[var(--ease-out)] group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 5 — Transparent Session Totals (no fabricated real-world claims) */}
        <section id="impact" className="border-b border-[var(--zw-border)] bg-[var(--zw-surface)]">
          <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:px-10 space-y-6">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h2 className="font-serif text-[28px] font-semibold text-[var(--zw-ink)]">
                Demonstration session ledger
              </h2>
              <span className="text-[13px] text-[var(--zw-ink-muted)]">
                Live totals from local browser demonstration state (updates as you test workflows)
              </span>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-[var(--zw-radius-card)] border border-[var(--zw-border)] bg-[var(--zw-canvas)] p-5">
                <div className="text-[13px] text-[var(--zw-ink-muted)]">Servings offered</div>
                <div className="mt-1 font-serif text-[36px] font-semibold tabular-nums text-[var(--zw-ink)]">
                  <NumberFlow value={impact.totalServingsOffered} />
                </div>
              </div>
              <div className="rounded-[var(--zw-radius-card)] border border-[var(--zw-border)] bg-[var(--zw-canvas)] p-5">
                <div className="text-[13px] text-[var(--zw-ink-muted)]">Servings allocated</div>
                <div className="mt-1 font-serif text-[36px] font-semibold tabular-nums text-[var(--zw-oxblood)]">
                  <NumberFlow value={impact.totalServingsAllocated} />
                </div>
              </div>
              <div className="rounded-[var(--zw-radius-card)] border border-[var(--zw-border)] bg-[var(--zw-canvas)] p-5">
                <div className="text-[13px] text-[var(--zw-ink-muted)]">Servings distributed</div>
                <div className="mt-1 font-serif text-[36px] font-semibold tabular-nums text-[var(--zw-ink)]">
                  <NumberFlow value={impact.totalServingsDistributed} />
                </div>
              </div>
              <div className="rounded-[var(--zw-radius-card)] border border-[var(--zw-border)] bg-[var(--zw-canvas)] p-5">
                <div className="text-[13px] text-[var(--zw-ink-muted)]">Active allocation routes</div>
                <div className="mt-1 font-serif text-[36px] font-semibold tabular-nums text-[var(--zw-ink)]">
                  <NumberFlow value={impact.activeAllocationRoutes} />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 7 — Closing Invitation */}
        <section className="bg-[var(--zw-canvas)]">
          <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:px-10 lg:py-20 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div className="max-w-xl space-y-2">
              <h2 className="font-serif text-[clamp(28px,3vw,38px)] font-semibold leading-tight text-[var(--zw-ink)]">
                Walk through the full redistribution cycle.
              </h2>
              <p className="text-[16px] text-[var(--zw-ink-muted)]">
                Create a surplus batch as a donor, inspect compatibility and reserve shares as an NGO, and verify collection through completion.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button
                variant="primary"
                size="lg"
                onClick={() => {
                  enterDemoRole('donor');
                  navigate('/donor?new=1');
                }}
              >
                Try as restaurant
              </Button>
              <Button
                variant="secondary"
                size="lg"
                onClick={() => {
                  enterDemoRole('ngo');
                  navigate('/ngo');
                }}
              >
                Try as NGO
              </Button>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter
        variant="landing"
        onOpenRegister={() => openRoleAuth('signup', 'donor')}
        onOpenSignIn={() => openRoleAuth('signin', 'donor')}
      />

      <AuthDialog
        open={authOpen}
        onOpenChange={setAuthOpen}
        defaultMode={authMode}
        defaultRole={authRole}
        onAuthenticated={() => navigate('/app')}
      />
    </div>
  );
}
