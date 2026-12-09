import { useCallback, useEffect, useRef, useState } from 'react';
import { clsx } from 'clsx';
import heroCityMap2400Webp from '@/assets/hero-city-map-2400.webp';
import heroCityMap1280Webp from '@/assets/hero-city-map-1280.webp';
import heroCityMapFallbackJpg from '@/assets/hero-city-map.jpg';
import { useThemeStore } from '@/hooks/useThemeStore';
import {
  type DispatchStateSnapshot,
  type HeroCameraFrame,
  HeroMapEngine,
  MAP_CORRIDORS,
  MAP_NODES,
  type MapAnchorMode,
  projectHeroMapPoint,
} from './heroMapEngine';

export interface HeroMapRedistributionProps {
  paused?: boolean;
  anchorMode?: MapAnchorMode;
  selectedRouteIndex?: number | null;
  replayNonce?: number;
  onDispatchChange?: (snapshot: DispatchStateSnapshot) => void;
  onSelectRoute?: (index: number) => void;
  className?: string;
}

export function HeroMapRedistribution({
  paused = false,
  anchorMode = 'right',
  selectedRouteIndex = null,
  replayNonce = 0,
  onDispatchChange,
  onSelectRoute,
  className,
}: HeroMapRedistributionProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const theme = useThemeStore((s) => s.theme);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const pinsLayerRef = useRef<HTMLDivElement | null>(null);
  const pillRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<HeroMapEngine | null>(null);
  const onDispatchChangeRef = useRef(onDispatchChange);
  onDispatchChangeRef.current = onDispatchChange;
  const lastDisplayKeyRef = useRef<string>('');

  const [size, setSize] = useState({ width: 1200, height: 640 });
  const [activeSnapshot, setActiveSnapshot] = useState<DispatchStateSnapshot | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [isVisible, setIsVisible] = useState(true);
  const [isTabHidden, setIsTabHidden] = useState(
    typeof document !== 'undefined' ? document.hidden : false,
  );

  const handleDispatchUpdate = useCallback((snap: DispatchStateSnapshot) => {
    onDispatchChangeRef.current?.(snap);
    const displayKey = `${snap.routeIndex}:${snap.phase}:${snap.isIntroStory}:${snap.storyStepLabel ?? ''}`;
    if (lastDisplayKeyRef.current !== displayKey) {
      lastDisplayKeyRef.current = displayKey;
      setActiveSnapshot(snap);
    }
  }, []);

  const handleCameraChange = useCallback((frame: HeroCameraFrame) => {
    const stage = stageRef.current;
    if (stage) {
      stage.style.willChange =
        frame.isIdentity && frame.mapOpacity >= 0.999 ? 'auto' : 'transform, opacity';
      stage.style.transform = frame.isIdentity ? '' : frame.cssTransform;
      stage.style.opacity = String(frame.mapOpacity);
    }
    const pinsLayer = pinsLayerRef.current;
    if (pinsLayer) {
      pinsLayer.style.opacity = String(frame.pinsOpacity);
      pinsLayer.style.pointerEvents = frame.pinsOpacity > 0.6 ? '' : 'none';
    }
    const pill = pillRef.current;
    if (pill) {
      pill.style.opacity = String(frame.pillOpacity);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setPrefersReducedMotion(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const onVisibility = () => setIsTabHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setIsVisible(entry.isIntersecting);
      },
      { threshold: 0.05 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const initialW = container.clientWidth || 1200;
    const initialH = container.clientHeight || 640;
    setSize({ width: initialW, height: initialH });

    let engine: HeroMapEngine | null = null;
    try {
      engine = new HeroMapEngine(canvas, {
        anchorMode,
        reducedMotion: prefersReducedMotion,
        theme: useThemeStore.getState().theme,
        onDispatchChange: handleDispatchUpdate,
        onCameraChange: handleCameraChange,
      });
    } catch {
      return;
    }

    engineRef.current = engine;
    engine.resize(initialW, initialH);
    engine.setPaused(paused || prefersReducedMotion || !isVisible || isTabHidden);
    engine.start();

    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setSize({ width: rect.width, height: rect.height });
        engine?.resize(rect.width, rect.height);
      }
    });
    ro.observe(container);

    return () => {
      ro.disconnect();
      engine?.destroy();
      engineRef.current = null;
    };
  }, [handleDispatchUpdate, handleCameraChange]);

  useEffect(() => {
    engineRef.current?.setAnchorMode(anchorMode);
  }, [anchorMode]);

  useEffect(() => {
    engineRef.current?.setTheme(theme);
  }, [theme]);

  useEffect(() => {
    engineRef.current?.setReducedMotion(prefersReducedMotion);
  }, [prefersReducedMotion]);

  useEffect(() => {
    engineRef.current?.setPaused(paused || prefersReducedMotion || !isVisible || isTabHidden);
  }, [paused, prefersReducedMotion, isVisible, isTabHidden]);

  useEffect(() => {
    if (typeof selectedRouteIndex === 'number') {
      engineRef.current?.selectRoute(selectedRouteIndex);
    }
  }, [selectedRouteIndex]);

  useEffect(() => {
    if (typeof replayNonce === 'number' && replayNonce > 0) {
      engineRef.current?.replayIntroStory();
    }
  }, [replayNonce]);

  const activeCorridor = activeSnapshot?.corridor ?? MAP_CORRIDORS[0]!;
  const activePhase = activeSnapshot?.phase ?? 'in_transit';

  const handleNodeClick = (nodeId: string, kind: 'donor' | 'need_zone') => {
    const matchingIdx = MAP_CORRIDORS.findIndex((c) =>
      kind === 'donor' ? c.fromId === nodeId : c.toId === nodeId,
    );
    if (matchingIdx >= 0) {
      engineRef.current?.selectRoute(matchingIdx);
      onSelectRoute?.(matchingIdx);
    }
  };

  return (
    <div
      ref={containerRef}
      style={{
        perspective: '1100px',
        perspectiveOrigin: anchorMode === 'right' ? '72% 46%' : '50% 50%',
      }}
      className={clsx('relative overflow-hidden select-none bg-[var(--zw-canvas)]', className)}
    >
      {/* GPU-composited 3D/2D camera stage transforming ONLY the parchment street map */}
      <div
        ref={stageRef}
        style={{ opacity: prefersReducedMotion ? 1 : 0 }}
        className="pointer-events-none absolute inset-0 origin-top-left"
      >
        {/* Uploaded Parchment Street & Topographic Map (responsive WebP + progressive JPEG fallback) */}
        <picture className="pointer-events-none absolute inset-0 block h-full w-full">
          <source
            type="image/webp"
            srcSet={`${heroCityMap1280Webp} 1280w, ${heroCityMap2400Webp} 2400w`}
            sizes="100vw"
          />
          <img
            src={heroCityMapFallbackJpg}
            width={2400}
            height={1355}
            fetchPriority="high"
            decoding="async"
            alt=""
            aria-hidden="true"
            draggable={false}
            className={clsx(
              'zw-hero-map-img h-full w-full object-cover contrast-[1.03] transition-[filter] duration-300',
              anchorMode === 'right' ? 'object-right' : 'object-center',
            )}
          />
        </picture>
      </div>

      {/* Native-DPR Canvas 2D layer projected directly in perspective so 3D volumes & van stay razor-sharp */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 block h-full w-full"
      />

      {/* Soft top horizon fade so the tilted 3D upper edge blends cleanly */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-[var(--zw-canvas)]/85 to-transparent"
      />

      {/* Top-right live story indicator during 3D intro, switching to cartographic legend in 2D */}
      <div
        ref={pillRef}
        style={{ opacity: prefersReducedMotion ? 1 : 0 }}
        className="pointer-events-none hidden md:flex items-center gap-3 absolute top-4 right-5 rounded-[var(--zw-radius-control)] border border-[var(--zw-border)]/80 bg-[var(--zw-surface)]/90 px-3 py-1.5 text-[11px] text-[var(--zw-ink-muted)] shadow-[var(--zw-shadow-subtle)]"
      >
        {activeSnapshot?.isIntroStory && activeSnapshot.storyStepLabel ? (
          <span
            key={activeSnapshot.storyStepLabel}
            className="zw-pill-swap inline-flex items-center gap-2 font-medium text-[var(--zw-ink)]"
          >
            <span className="h-2 w-2 rounded-full bg-[var(--zw-oxblood)]" aria-hidden="true" />
            {activeSnapshot.storyStepLabel}
          </span>
        ) : (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[var(--zw-oxblood)] border border-[var(--zw-surface)]" aria-hidden="true" />
              Surplus kitchen
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border-2 border-[var(--zw-oxblood)] bg-[var(--zw-surface)]" aria-hidden="true" />
              Need zone
            </span>
          </>
        )}
      </div>

      {/* Interactive Cartographic Node Pins (fade in smoothly as camera flattens to 2D) */}
      <div
        ref={pinsLayerRef}
        style={{ opacity: prefersReducedMotion ? 1 : 0 }}
        className="pointer-events-none absolute inset-0 transition-opacity duration-150"
      >
        {MAP_NODES.map((node) => {
          const pt = projectHeroMapPoint(node.nx, node.ny, size.width, size.height, anchorMode);
          // Skip pins clipped off-edge on narrower aspect ratios
          if (pt.x < 16 || pt.x > size.width - 16 || pt.y < 16 || pt.y > size.height - 16) {
            return null;
          }

          const isActiveSource = node.id === activeCorridor.fromId;
          const isActiveTarget = node.id === activeCorridor.toId;
          const isArrivedTarget = isActiveTarget && activePhase === 'arrived';
          const isHovered = hoveredNodeId === node.id;

          return (
            <div
              key={node.id}
              style={{ left: `${pt.x}px`, top: `${pt.y}px` }}
              className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2"
            >
              <button
                type="button"
                onClick={() => handleNodeClick(node.id, node.kind)}
                onMouseEnter={() => setHoveredNodeId(node.id)}
                onMouseLeave={() => setHoveredNodeId(null)}
                onFocus={() => setHoveredNodeId(node.id)}
                onBlur={() => setHoveredNodeId(null)}
                title={`${node.name} (${node.detailLabel}) — inspect route`}
                aria-label={`${node.name}, ${node.detailLabel}. Activate corridor`}
                className={clsx(
                  'group relative flex items-center justify-center rounded-full cursor-pointer transition-transform duration-150 ease-[var(--ease-out)] zw-pin-hover active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--zw-oxblood)]',
                  node.kind === 'donor'
                    ? clsx(
                        'h-4 w-4 border-2 border-[var(--zw-surface)] shadow-sm',
                        isActiveSource ? 'bg-[var(--zw-oxblood)] scale-115' : 'bg-[var(--zw-oxblood)]/80',
                      )
                    : clsx(
                        'h-4 w-4 border-2 shadow-sm',
                        isArrivedTarget
                          ? 'border-[var(--zw-success-fg)] bg-[var(--zw-success-bg)] scale-115'
                          : isActiveTarget
                            ? 'border-[var(--zw-oxblood)] bg-[var(--zw-surface)] scale-110'
                            : 'border-[var(--zw-oxblood)]/75 bg-[var(--zw-surface)]/90',
                      ),
                )}
              />

              {/* Cartographic pin callout: full detail on active route or hover, quiet tag on other nodes */}
              <div
                className={clsx(
                  'pointer-events-none absolute whitespace-nowrap rounded-[6px] border px-2 py-0.5 text-[11px] font-medium transition-opacity duration-200',
                  node.kind === 'donor'
                    ? 'bottom-full left-1/2 mb-1.5 -translate-x-1/2'
                    : 'top-full right-0 mt-1.5',
                  isActiveSource &&
                    'border-[var(--zw-oxblood)]/50 bg-[var(--zw-surface)]/96 text-[var(--zw-ink)] shadow-[var(--zw-shadow-subtle)] opacity-100',
                  isArrivedTarget &&
                    'border-[var(--zw-success-border)] bg-[var(--zw-success-bg)]/96 text-[var(--zw-success-fg)] shadow-[var(--zw-shadow-subtle)] opacity-100',
                  isActiveTarget &&
                    !isArrivedTarget &&
                    'border-[var(--zw-dusty-rose)] bg-[var(--zw-surface)]/96 text-[var(--zw-oxblood)] shadow-[var(--zw-shadow-subtle)] opacity-100',
                  !isActiveSource &&
                    !isActiveTarget &&
                    (isHovered
                      ? 'border-[var(--zw-oxblood)]/40 bg-[var(--zw-surface)]/96 text-[var(--zw-ink)] shadow-[var(--zw-shadow-subtle)] opacity-100'
                      : 'border-[var(--zw-border)]/80 bg-[var(--zw-surface)]/82 text-[var(--zw-ink-muted)] opacity-80'),
                )}
              >
                <span className="font-semibold">{node.shortLabel}</span>
                {(isActiveSource || isActiveTarget || isHovered) && (
                  <>
                    <span className="mx-1 opacity-60">·</span>
                    <span>
                      {node.kind === 'donor'
                        ? isActiveSource
                          ? activeCorridor.servingsLabel
                          : node.detailLabel
                        : isArrivedTarget
                          ? 'Received'
                          : 'Need zone'}
                    </span>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
