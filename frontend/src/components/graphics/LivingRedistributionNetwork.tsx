import { useEffect, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { useThemeStore } from '@/hooks/useThemeStore';
import {
  LivingNetworkEngine,
  type NetworkLayoutVariant,
  type NetworkTelemetry,
} from './networkEngine';
import { LivingRedistributionStaticSvg } from './LivingRedistributionStaticSvg';

export interface LivingRedistributionNetworkProps {
  seed?: number;
  density?: number;
  paused?: boolean;
  forceStatic?: boolean;
  interactive?: boolean;
  layoutVariant?: NetworkLayoutVariant;
  onTelemetry?: (telemetry: NetworkTelemetry) => void;
  className?: string;
}

export function LivingRedistributionNetwork({
  seed = 4209,
  density = 1,
  paused = false,
  forceStatic = false,
  interactive = true,
  layoutVariant = 'hero',
  onTelemetry,
  className,
}: LivingRedistributionNetworkProps) {
  const theme = useThemeStore((s) => s.theme);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<LivingNetworkEngine | null>(null);

  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [isVisible, setIsVisible] = useState(true);
  const [isTabHidden, setIsTabHidden] = useState(
    typeof document !== 'undefined' ? document.hidden : false,
  );
  const [canvasFailed, setCanvasFailed] = useState(false);

  // Listen to OS reduced-motion preference
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setPrefersReducedMotion(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Pause when browser tab is hidden
  useEffect(() => {
    const onVisibility = () => setIsTabHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Pause when scrolled off-screen
  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setIsVisible(entry.isIntersecting);
        }
      },
      { threshold: 0.05 },
    );
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  const showStaticFallback = forceStatic || prefersReducedMotion || canvasFailed;

  // Mount & govern Canvas 2D engine
  useEffect(() => {
    if (showStaticFallback) {
      engineRef.current?.destroy();
      engineRef.current = null;
      return;
    }
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let engine: LivingNetworkEngine;
    try {
      engine = new LivingNetworkEngine(canvas, {
        seed,
        density,
        layoutVariant,
        interactive,
        theme,
        onTelemetry,
      });
    } catch {
      setCanvasFailed(true);
      return;
    }

    engineRef.current = engine;
    engine.resize(container.clientWidth, container.clientHeight);
    engine.setPaused(paused || !isVisible || isTabHidden);
    engine.start();

    const resizeObserver = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) {
        engine.resize(rect.width, rect.height);
      }
    });
    resizeObserver.observe(container);

    const onPointerMove = (e: PointerEvent) => {
      if (!interactive) return;
      const rect = container.getBoundingClientRect();
      const inside =
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom;
      engine.setPointer(e.clientX - rect.left, e.clientY - rect.top, inside);
    };

    const onPointerLeave = () => {
      engine.setPointer(-9999, -9999, false);
    };

    if (interactive) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      container.addEventListener('pointerleave', onPointerLeave, { passive: true });
    }

    return () => {
      resizeObserver.disconnect();
      if (interactive) {
        window.removeEventListener('pointermove', onPointerMove);
        container.removeEventListener('pointerleave', onPointerLeave);
      }
      engine.destroy();
      engineRef.current = null;
    };
  }, [showStaticFallback]);

  // Sync dynamic options without recreating canvas
  useEffect(() => {
    engineRef.current?.updateOptions({
      seed,
      density,
      layoutVariant,
      interactive,
      theme,
      onTelemetry,
    });
  }, [seed, density, layoutVariant, interactive, theme, onTelemetry]);

  // Sync pause state
  useEffect(() => {
    engineRef.current?.setPaused(paused || !isVisible || isTabHidden);
  }, [paused, isVisible, isTabHidden]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={clsx('pointer-events-none select-none overflow-hidden', className)}
    >
      {showStaticFallback ? (
        <LivingRedistributionStaticSvg
          layoutVariant={layoutVariant}
          className="h-full w-full"
        />
      ) : (
        <canvas
          ref={canvasRef}
          className="block h-full w-full pointer-events-none"
        />
      )}
    </div>
  );
}
