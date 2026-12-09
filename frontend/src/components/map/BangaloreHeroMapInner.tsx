import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AttributionControl,
  Map as MapLibreMap,
  Popup,
  setWorkerUrl,
  type GeoJSONSource,
  type MapLayerMouseEvent,
} from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';

if (typeof window !== 'undefined' && maplibreWorkerUrl) {
  setWorkerUrl(maplibreWorkerUrl);
}
import { clsx } from 'clsx';
import {
  BANGALORE_BOUNDS,
  BANGALORE_CENTER,
  BANGALORE_DONORS,
  BANGALORE_NGOS,
  createBangaloreHeroDonations,
} from '@/data/bangaloreNetwork';
import {
  runAllStrategies,
  type OptimizerDonation,
  type OptimizerNgo,
  type OptimizerStrategy,
} from '@/lib/optimizer';
import { useThemeStore } from '@/hooks/useThemeStore';
import { playSoundCue } from '@/lib/soundEngine';
import type { BangaloreHeroMapProps } from './BangaloreHeroMap';

const TOTAL_STORY_SECONDS = 8.8;

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getMapStyleUrl(isDark: boolean): string {
  return isDark
    ? 'https://tiles.openfreemap.org/styles/dark'
    : 'https://tiles.openfreemap.org/styles/positron';
}

function tuneBasemapForTheme(map: MapLibreMap, dark: boolean): void {
  if (!dark) return;
  const setPaint = (
    layerId: string,
    prop: 'background-color' | 'fill-color' | 'line-color' | 'text-color',
    value: string,
  ) => {
    if (map.getLayer(layerId)) {
      map.setPaintProperty(layerId, prop, value);
    }
  };
  setPaint('background', 'background-color', '#171314');
  setPaint('water', 'fill-color', '#222B33');
  setPaint('landuse_park', 'fill-color', '#1E2722');
  setPaint('highway_minor', 'line-color', '#2E2629');
  setPaint('highway_major_subtle', 'line-color', '#4A3E42');
  setPaint('highway_major_casing', 'line-color', 'rgba(128, 110, 116, 0.72)');
  setPaint('highway_major_inner', 'line-color', '#2A2225');
  setPaint('highway_motorway_casing', 'line-color', 'rgba(156, 126, 134, 0.85)');
  setPaint('highway_motorway_inner', 'line-color', '#35282C');
  setPaint('place_suburb', 'text-color', '#BFB0B3');
  setPaint('place_city', 'text-color', '#BFB0B3');
  setPaint('place_city_large', 'text-color', '#BFB0B3');
  setPaint('place_town', 'text-color', '#BFB0B3');
}

export default function BangaloreHeroMapInner({
  anchorMode = 'right',
  replayNonce = 0,
  className,
}: BangaloreHeroMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const rafRef = useRef<number | null>(null);
  const popupRef = useRef<Popup | null>(null);

  const theme = useThemeStore((s) => s.theme);
  const isDark = theme === 'dark';
  const isDarkRef = useRef(isDark);
  isDarkRef.current = isDark;
  const loadedDarkRef = useRef<boolean>(isDark);
  const styleReadyRef = useRef<boolean>(false);

  const [strategy, setStrategy] = useState<OptimizerStrategy>('min_cost_max_flow');
  const [phaseIdx, setPhaseIdx] = useState<1 | 2 | 3 | 4>(1);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Solve Bangalore 60-donor / 40-NGO allocation across all 3 strategies once cleanly
  const networkSolution = useMemo(() => {
    const donorLookup = new Map(BANGALORE_DONORS.map((d) => [d.id, d]));
    const ngoLookup = new Map(BANGALORE_NGOS.map((n) => [n.id, n]));
    const heroDonations = createBangaloreHeroDonations();

    const optDonations: OptimizerDonation[] = heroDonations.map((d) => {
      const donor = donorLookup.get(d.donorId)!;
      return {
        id: d.id,
        donorId: d.donorId,
        lat: donor.lat,
        lng: donor.lng,
        category: d.category,
        remainingServings: d.remainingServings,
        expiresInMinutes: d.expiresInMinutes,
        requiresColdChain: d.requiresColdChain,
        allergens: d.allergens,
        dietaryTags: d.dietaryTags,
      };
    });

    const optNgos: OptimizerNgo[] = BANGALORE_NGOS.map((n) => ({
      id: n.id,
      name: n.name,
      lat: n.lat,
      lng: n.lng,
      remainingCapacity: n.dailyCapacityServings ?? 150,
      hasColdChain: n.hasColdChainTransport,
      acceptedCategories: n.acceptedCategories,
      dietaryCapabilities: n.dietaryCapabilities,
      avoidedAllergens: n.avoidedAllergens,
    }));

    const solved = runAllStrategies(optDonations, optNgos, {
      kNearest: 6,
      includeAllocations: true,
      includePrunedPreview: true,
    });

    const knnFeatures: GeoJSON.Feature<GeoJSON.LineString>[] = [];
    for (const edge of solved.greedy.prunedCandidates) {
      const don = optDonations.find((d) => d.id === edge.donationId);
      const ngo = ngoLookup.get(edge.ngoId);
      if (!don || !ngo) continue;
      knnFeatures.push({
        type: 'Feature',
        properties: { distanceKm: edge.distanceKm },
        geometry: {
          type: 'LineString',
          coordinates: [
            [don.lng, don.lat],
            [ngo.lng, ngo.lat],
          ],
        },
      });
    }

    const donorFeatures: GeoJSON.Feature<GeoJSON.Point>[] = BANGALORE_DONORS.map((donor) => ({
      type: 'Feature',
      properties: {
        id: donor.id,
        name: donor.name,
        neighborhood: donor.neighborhood,
        institutionType: donor.institutionType,
        hasColdChain: donor.hasColdChainTransport,
      },
      geometry: { type: 'Point', coordinates: [donor.lng, donor.lat] },
    }));

    const ngoFeatures: GeoJSON.Feature<GeoJSON.Point>[] = BANGALORE_NGOS.map((ngo) => ({
      type: 'Feature',
      properties: {
        id: ngo.id,
        name: ngo.name,
        neighborhood: ngo.neighborhood,
        capacity: ngo.dailyCapacityServings ?? 150,
        hasColdChain: ngo.hasColdChainTransport,
      },
      geometry: { type: 'Point', coordinates: [ngo.lng, ngo.lat] },
    }));

    return {
      donorLookup,
      ngoLookup,
      solved,
      knnGeoJson: { type: 'FeatureCollection', features: knnFeatures } as GeoJSON.FeatureCollection,
      donorGeoJson: { type: 'FeatureCollection', features: donorFeatures } as GeoJSON.FeatureCollection,
      ngoGeoJson: { type: 'FeatureCollection', features: ngoFeatures } as GeoJSON.FeatureCollection,
    };
  }, []);

  const activeResult = networkSolution.solved[strategy];

  const routePairs = useMemo(() => {
    return activeResult.allocations
      .map((edge) => {
        const donor = networkSolution.donorLookup.get(edge.donorId);
        const ngo = networkSolution.ngoLookup.get(edge.ngoId);
        if (!donor || !ngo) return null;
        return {
          edge,
          from: [donor.lng, donor.lat] as [number, number],
          to: [ngo.lng, ngo.lat] as [number, number],
        };
      })
      .filter((r): r is NonNullable<typeof r> => Boolean(r));
  }, [activeResult, networkSolution]);

  const routePairsRef = useRef(routePairs);
  routePairsRef.current = routePairs;

  // Helper to attach/refresh GeoJSON sources & styled layers cleanly
  const syncMapLayers = (map: MapLibreMap, dark: boolean, pairs = routePairsRef.current) => {
    if (!styleReadyRef.current) return;

    const oxblood = dark ? '#D9798C' : '#702D3D';
    const rose = dark ? '#9E6873' : '#C4A4AA';
    const forest = dark ? '#7AD39B' : '#205638';
    const strokeCol = dark ? '#1F1819' : '#FAF7F2';

    const routeGeoJson: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: pairs.map((rp) => ({
        type: 'Feature',
        properties: {
          servings: rp.edge.servings,
          distanceKm: rp.edge.distanceKm,
        },
        geometry: {
          type: 'LineString',
          coordinates: [rp.from, rp.to],
        },
      })),
    };

    const ensureSource = (id: string, data: GeoJSON.FeatureCollection) => {
      const existing = map.getSource(id) as GeoJSONSource | undefined;
      if (existing) {
        existing.setData(data);
      } else {
        map.addSource(id, { type: 'geojson', data });
      }
    };

    ensureSource('knn-edges', networkSolution.knnGeoJson);
    ensureSource('active-routes', routeGeoJson);
    ensureSource('donors', networkSolution.donorGeoJson);
    ensureSource('ngos', networkSolution.ngoGeoJson);
    ensureSource('couriers', { type: 'FeatureCollection', features: [] });

    if (!map.getLayer('knn-lines')) {
      map.addLayer({
        id: 'knn-lines',
        type: 'line',
        source: 'knn-edges',
        paint: {
          'line-color': rose,
          'line-width': 1.1,
          'line-opacity': 0.35,
          'line-dasharray': [2, 2],
        },
      });
    } else {
      map.setPaintProperty('knn-lines', 'line-color', rose);
    }

    if (!map.getLayer('route-lines')) {
      map.addLayer({
        id: 'route-lines',
        type: 'line',
        source: 'active-routes',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': oxblood,
          'line-width': ['interpolate', ['linear'], ['get', 'servings'], 25, 1.8, 120, 3.4],
          'line-opacity': 0.0,
        },
      });
    }

    if (!map.getLayer('ngo-halo')) {
      map.addLayer({
        id: 'ngo-halo',
        type: 'circle',
        source: 'ngos',
        paint: {
          'circle-radius': 11,
          'circle-color': forest,
          'circle-opacity': 0.14,
        },
      });
    } else {
      map.setPaintProperty('ngo-halo', 'circle-color', forest);
    }

    if (!map.getLayer('ngo-circles')) {
      map.addLayer({
        id: 'ngo-circles',
        type: 'circle',
        source: 'ngos',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['get', 'capacity'], 90, 5.2, 265, 7.6],
          'circle-color': forest,
          'circle-stroke-color': strokeCol,
          'circle-stroke-width': 1.6,
        },
      });
    } else {
      map.setPaintProperty('ngo-circles', 'circle-color', forest);
      map.setPaintProperty('ngo-circles', 'circle-stroke-color', strokeCol);
    }

    if (!map.getLayer('donor-circles')) {
      map.addLayer({
        id: 'donor-circles',
        type: 'circle',
        source: 'donors',
        paint: {
          'circle-radius': 4.8,
          'circle-color': oxblood,
          'circle-stroke-color': strokeCol,
          'circle-stroke-width': 1.4,
        },
      });
    } else {
      map.setPaintProperty('donor-circles', 'circle-color', oxblood);
      map.setPaintProperty('donor-circles', 'circle-stroke-color', strokeCol);
    }

    if (!map.getLayer('courier-dots')) {
      map.addLayer({
        id: 'courier-dots',
        type: 'circle',
        source: 'couriers',
        paint: {
          'circle-radius': 4.5,
          'circle-color': strokeCol,
          'circle-stroke-color': oxblood,
          'circle-stroke-width': 2.2,
          'circle-opacity': 1,
        },
      });
    } else {
      map.setPaintProperty('courier-dots', 'circle-color', strokeCol);
      map.setPaintProperty('courier-dots', 'circle-stroke-color', oxblood);
    }
  };

  // Initialize MapLibre map
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const initialCenter: [number, number] =
      anchorMode === 'right'
        ? [BANGALORE_CENTER.lng - 0.055, BANGALORE_CENTER.lat]
        : [BANGALORE_CENTER.lng, BANGALORE_CENTER.lat];

    const initialDark = isDarkRef.current;
    loadedDarkRef.current = initialDark;
    styleReadyRef.current = false;

    const map = new MapLibreMap({
      container,
      style: getMapStyleUrl(initialDark),
      center: initialCenter,
      zoom: anchorMode === 'right' ? 11.15 : 11.05,
      minZoom: 10.4,
      maxZoom: 15,
      maxBounds: BANGALORE_BOUNDS,
      pitch: 24,
      bearing: -6,
      dragRotate: false,
      pitchWithRotate: false,
      scrollZoom: false,
      attributionControl: false,
    });

    map.addControl(new AttributionControl({ compact: true }), 'bottom-left');
    mapRef.current = map;

    const popup = new Popup({
      closeButton: true,
      closeOnClick: true,
      maxWidth: '240px',
    });
    popupRef.current = popup;

    const handleDonorClick = (e: MapLayerMouseEvent) => {
      const feature = e.features?.[0];
      if (!feature || feature.geometry.type !== 'Point') return;
      const coords = feature.geometry.coordinates.slice() as [number, number];
      const p = feature.properties ?? {};
      playSoundCue('tap');
      popup
        .setLngLat(coords)
        .setHTML(
          `<div style="font-family:var(--zw-font-sans);font-size:12px;line-height:1.4;">
            <div style="font-weight:700;color:var(--zw-oxblood);text-transform:uppercase;font-size:10px;letter-spacing:0.04em;">Surplus Donor</div>
            <div style="font-weight:600;color:var(--zw-ink);margin-top:2px;">${escapeHtml(String(p.name ?? ''))}</div>
            <div style="color:var(--zw-ink-muted);">${escapeHtml(String(p.institutionType ?? ''))} · ${escapeHtml(String(p.neighborhood ?? ''))}</div>
          </div>`,
        )
        .addTo(map);
    };

    const handleNgoClick = (e: MapLayerMouseEvent) => {
      const feature = e.features?.[0];
      if (!feature || feature.geometry.type !== 'Point') return;
      const coords = feature.geometry.coordinates.slice() as [number, number];
      const p = feature.properties ?? {};
      playSoundCue('tap');
      popup
        .setLngLat(coords)
        .setHTML(
          `<div style="font-family:var(--zw-font-sans);font-size:12px;line-height:1.4;">
            <div style="font-weight:700;color:var(--zw-success-fg);text-transform:uppercase;font-size:10px;letter-spacing:0.04em;">Partner NGO</div>
            <div style="font-weight:600;color:var(--zw-ink);margin-top:2px;">${escapeHtml(String(p.name ?? ''))}</div>
            <div style="color:var(--zw-ink-muted);">${escapeHtml(String(p.neighborhood ?? ''))} · ${escapeHtml(String(p.capacity ?? ''))} daily servings</div>
          </div>`,
        )
        .addTo(map);
    };

    const handleStyleLoad = () => {
      styleReadyRef.current = true;
      tuneBasemapForTheme(map, isDarkRef.current);
      syncMapLayers(map, isDarkRef.current, routePairsRef.current);
    };

    const handleDonorEnter = () => {
      map.getCanvas().style.cursor = 'pointer';
    };
    const handleDonorLeave = () => {
      map.getCanvas().style.cursor = '';
    };
    const handleNgoEnter = () => {
      map.getCanvas().style.cursor = 'pointer';
    };
    const handleNgoLeave = () => {
      map.getCanvas().style.cursor = '';
    };

    map.on('style.load', handleStyleLoad);
    map.on('click', 'donor-circles', handleDonorClick);
    map.on('click', 'ngo-circles', handleNgoClick);
    map.on('mouseenter', 'donor-circles', handleDonorEnter);
    map.on('mouseleave', 'donor-circles', handleDonorLeave);
    map.on('mouseenter', 'ngo-circles', handleNgoEnter);
    map.on('mouseleave', 'ngo-circles', handleNgoLeave);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      styleReadyRef.current = false;
      map.off('style.load', handleStyleLoad);
      map.off('click', 'donor-circles', handleDonorClick);
      map.off('click', 'ngo-circles', handleNgoClick);
      map.off('mouseenter', 'donor-circles', handleDonorEnter);
      map.off('mouseleave', 'donor-circles', handleDonorLeave);
      map.off('mouseenter', 'ngo-circles', handleNgoEnter);
      map.off('mouseleave', 'ngo-circles', handleNgoLeave);
      popup.remove();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Recenter smoothly when switching mobile <-> desktop anchor
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const target: [number, number] =
      anchorMode === 'right'
        ? [BANGALORE_CENTER.lng - 0.055, BANGALORE_CENTER.lat]
        : [BANGALORE_CENTER.lng, BANGALORE_CENTER.lat];
    map.jumpTo({
      center: target,
      zoom: anchorMode === 'right' ? 11.15 : 11.05,
    });
  }, [anchorMode]);

  // Swap basemap style cleanly only when dark/light mode changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || loadedDarkRef.current === isDark) return;
    loadedDarkRef.current = isDark;
    styleReadyRef.current = false;
    map.setStyle(getMapStyleUrl(isDark));
  }, [isDark]);

  // Run smooth one-shot animation across Bengaluru routes when loaded, replayed, or strategy changed
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const applySettledState = () => {
      if (!styleReadyRef.current) return;
      syncMapLayers(map, isDark, routePairs);
      const forest = isDark ? '#7AD39B' : '#205638';
      if (map.getLayer('knn-lines')) {
        map.setPaintProperty('knn-lines', 'line-opacity', 0.14);
      }
      if (map.getLayer('route-lines')) {
        map.setPaintProperty('route-lines', 'line-opacity', 0.85);
        map.setPaintProperty('route-lines', 'line-color', forest);
      }
      const courierSrc = map.getSource('couriers') as GeoJSONSource | undefined;
      courierSrc?.setData({ type: 'FeatureCollection', features: [] });
      setPhaseIdx(4);
    };

    if (prefersReducedMotion) {
      if (styleReadyRef.current) {
        applySettledState();
        return;
      }
      map.once('style.load', applySettledState);
      return () => {
        map.off('style.load', applySettledState);
      };
    }

    let cancelled = false;
    const startTime = performance.now();

    const frame = (now: number) => {
      if (cancelled) return;
      const elapsedSec = (now - startTime) / 1000;

      if (!styleReadyRef.current || !map.getSource('couriers')) {
        rafRef.current = requestAnimationFrame(frame);
        return;
      }

      const oxblood = isDark ? '#D9798C' : '#702D3D';
      const forest = isDark ? '#7AD39B' : '#205638';

      if (elapsedSec < 2.2) {
        // Phase 1: Spatial k-NN candidate pruning wave
        const f = Math.min(1, elapsedSec / 2.2);
        setPhaseIdx(1);
        if (map.getLayer('knn-lines')) {
          map.setPaintProperty('knn-lines', 'line-opacity', 0.15 + f * 0.4);
        }
        if (map.getLayer('route-lines')) {
          map.setPaintProperty('route-lines', 'line-opacity', 0);
        }
        const courierSrc = map.getSource('couriers') as GeoJSONSource | undefined;
        courierSrc?.setData({ type: 'FeatureCollection', features: [] });
      } else if (elapsedSec < 4.5) {
        // Phase 2: Solver picks winning allocation routes; non-selected k-NN fades
        const f = easeInOutCubic((elapsedSec - 2.2) / 2.3);
        setPhaseIdx(2);
        if (map.getLayer('knn-lines')) {
          map.setPaintProperty('knn-lines', 'line-opacity', 0.55 - f * 0.4);
        }
        if (map.getLayer('route-lines')) {
          map.setPaintProperty('route-lines', 'line-opacity', f * 0.88);
          map.setPaintProperty('route-lines', 'line-color', oxblood);
        }
        const courierSrc = map.getSource('couriers') as GeoJSONSource | undefined;
        courierSrc?.setData({ type: 'FeatureCollection', features: [] });
      } else if (elapsedSec < TOTAL_STORY_SECONDS) {
        // Phase 3: Coordinated fleet wave moves along all solved routes smoothly
        const f = easeInOutCubic((elapsedSec - 4.5) / (TOTAL_STORY_SECONDS - 4.5));
        setPhaseIdx(3);
        if (map.getLayer('knn-lines')) {
          map.setPaintProperty('knn-lines', 'line-opacity', 0.14);
        }
        if (map.getLayer('route-lines')) {
          map.setPaintProperty('route-lines', 'line-opacity', 0.88);
          map.setPaintProperty('route-lines', 'line-color', f > 0.92 ? forest : oxblood);
        }

        const courierFeatures: GeoJSON.Feature<GeoJSON.Point>[] = routePairs.map((rp) => {
          const lng = rp.from[0] + (rp.to[0] - rp.from[0]) * f;
          const lat = rp.from[1] + (rp.to[1] - rp.from[1]) * f;
          return {
            type: 'Feature',
            properties: {},
            geometry: { type: 'Point', coordinates: [lng, lat] },
          };
        });
        const courierSrc = map.getSource('couriers') as GeoJSONSource | undefined;
        courierSrc?.setData({ type: 'FeatureCollection', features: courierFeatures });
      } else {
        // Settled cleanly after one run (stops RAF loop completely)
        applySettledState();
        rafRef.current = null;
        return;
      }

      rafRef.current = requestAnimationFrame(frame);
    };

    const kick = () => {
      if (cancelled || !styleReadyRef.current) return;
      syncMapLayers(map, isDark, routePairs);
      rafRef.current = requestAnimationFrame(frame);
    };

    if (styleReadyRef.current) kick();
    else map.once('style.load', kick);

    return () => {
      cancelled = true;
      map.off('style.load', kick);
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [routePairs, replayNonce, prefersReducedMotion, isDark]);

  const phaseText =
    phaseIdx === 1
      ? '1/3 · Spatial k-NN pruning (k = 6)'
      : phaseIdx === 2
        ? `2/3 · Solving ${activeResult.metrics.strategyLabel}`
        : phaseIdx === 3
          ? '3/3 · Delivering across Bengaluru'
          : `Delivered · ${activeResult.metrics.servingsRescued.toLocaleString()} servings · ${activeResult.metrics.avgDistanceKm.toFixed(1)} km avg`;

  return (
    <div className={clsx('zw-maplibre-map relative overflow-hidden bg-[var(--zw-canvas)]', className)}>
      <div ref={containerRef} className="h-full w-full" />

      {/* Top-right compact optimizer status & algorithm toggle pill */}
      <div className="pointer-events-auto absolute top-4 right-4 z-10 flex flex-col items-end gap-2 max-w-[calc(100%-2rem)]">
        <div className="inline-flex items-center gap-2 rounded-full border border-[var(--zw-border)] bg-[var(--zw-surface)]/92 px-3 py-1.5 text-[12px] font-medium text-[var(--zw-ink)] shadow-[var(--zw-shadow-subtle)] backdrop-blur-[4px]">
          <span
            className={clsx(
              'h-2 w-2 rounded-full shrink-0',
              phaseIdx === 4 ? 'bg-[var(--zw-success-fg)]' : 'bg-[var(--zw-oxblood)]',
            )}
            aria-hidden="true"
          />
          <span className="tabular-nums truncate">{phaseText}</span>
        </div>

        <div
          role="group"
          aria-label="Compare hero routing algorithms"
          className="inline-flex flex-wrap items-center gap-1 rounded-full border border-[var(--zw-border)] bg-[var(--zw-surface)]/92 p-1 shadow-[var(--zw-shadow-subtle)] backdrop-blur-[4px]"
        >
          {(
            [
              { id: 'greedy', label: 'Greedy' },
              { id: 'gale_shapley', label: 'Stable' },
              { id: 'min_cost_max_flow', label: 'Min-Cost Flow' },
            ] as const
          ).map((item) => {
            const active = strategy === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  playSoundCue('tap');
                  setStrategy(item.id);
                }}
                className={clsx(
                  'rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                  active
                    ? 'bg-[var(--zw-oxblood)] text-[var(--zw-surface)] font-semibold'
                    : 'text-[var(--zw-ink-muted)] hover:text-[var(--zw-ink)]',
                )}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
