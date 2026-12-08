export const MAP_IMAGE_WIDTH = 2400;
export const MAP_IMAGE_HEIGHT = 1355;

export type MapAnchorMode = 'right' | 'center';
export type DispatchPhase = 'surplus_logged' | 'in_transit' | 'arrived';

export interface MapNode {
  id: string;
  kind: 'donor' | 'need_zone';
  name: string;
  shortLabel: string;
  detailLabel: string;
  nx: number;
  ny: number;
  surplusServings?: number;
  zoneNeedServings?: number;
}

export interface MapCorridor {
  id: string;
  fromId: string;
  toId: string;
  servingsLabel: string;
  itemLabel: string;
  totalKm: number;
  etaLabel: string;
  /** Ordered intersection IDs forming a turn-by-turn street route */
  junctionIds: string[];
}

export interface DispatchStateSnapshot {
  routeIndex: number;
  corridor: MapCorridor;
  donor: MapNode;
  needZone: MapNode;
  phase: DispatchPhase;
  phaseLabel: string;
  remainingKmLabel: string;
  progress: number; // 0..1
}

/**
 * Calibrated street intersections & arterial bends aligned to hero-city-map-2400.webp (2400x1355).
 * Coordinates are normalized (0..1) relative to the map image dimensions.
 */
export const ROAD_JUNCTIONS: Record<string, [number, number]> = {
  // Route 1: Central Bistro -> East Arterial -> East Ridge Zone
  bistro_corner: [0.579, 0.296],
  bistro_ne_1: [0.610, 0.260],
  bistro_ne_2: [0.654, 0.210],
  bistro_e_join: [0.692, 0.210],
  arterial_n_1: [0.692, 0.232],
  arterial_n_2: [0.705, 0.275],
  arterial_bend: [0.731, 0.335],
  east_art_1: [0.752, 0.332],
  east_art_2: [0.782, 0.302],
  east_art_3: [0.818, 0.278],
  east_art_4: [0.865, 0.278],
  east_art_5: [0.902, 0.300],
  east_art_6: [0.936, 0.314],
  east_art_7: [0.951, 0.311],
  east_ridge_zone: [0.951, 0.266],

  // Main downtown NW-to-SE boulevard (Route 3 & trunk for Route 2)
  northgate_hall: [0.635, 0.398],
  blvd_1: [0.660, 0.442],
  blvd_2: [0.684, 0.484],
  blvd_3: [0.708, 0.526],
  blvd_4: [0.732, 0.568],
  blvd_5: [0.756, 0.618],
  blvd_6: [0.780, 0.668],
  blvd_7: [0.804, 0.718],
  blvd_8: [0.828, 0.768],
  south_canal_zone: [0.850, 0.816],

  // Route 2: East-bound Harborview grid avenue & Harborview arterial
  harbor_w_1: [0.777, 0.596],
  harbor_w_2: [0.805, 0.614],
  harbor_w_3: [0.833, 0.632],
  harbor_corner: [0.861, 0.650],
  harbor_n_1: [0.874, 0.602],
  harborview_zone: [0.892, 0.558],

  // Route 4: Foundry Bakery -> SW-NE cross-street -> parallel SE avenue -> South Canal
  foundry_bakery: [0.530, 0.588],
  foundry_ne_1: [0.558, 0.557],
  foundry_ne_2: [0.586, 0.526],
  foundry_ne_3: [0.625, 0.486],
  se_par_1: [0.652, 0.538],
  se_par_2: [0.680, 0.590],
  se_par_3: [0.708, 0.642],
  se_par_4: [0.735, 0.694],
  se_par_5: [0.763, 0.746],
  se_par_6: [0.790, 0.798],
};

export const MAP_NODES: MapNode[] = [
  {
    id: 'donor-bistro',
    kind: 'donor',
    name: 'Central Bistro Kitchen',
    shortLabel: 'Central Bistro',
    detailLabel: '+45 surplus',
    nx: ROAD_JUNCTIONS.bistro_corner![0],
    ny: ROAD_JUNCTIONS.bistro_corner![1],
    surplusServings: 45,
  },
  {
    id: 'donor-northgate',
    kind: 'donor',
    name: 'Northgate Dining Hall',
    shortLabel: 'Northgate Hall',
    detailLabel: '+80 surplus',
    nx: ROAD_JUNCTIONS.northgate_hall![0],
    ny: ROAD_JUNCTIONS.northgate_hall![1],
    surplusServings: 80,
  },
  {
    id: 'donor-bakery',
    kind: 'donor',
    name: 'Foundry Bakery & Cafe',
    shortLabel: 'Foundry Bakery',
    detailLabel: '+55 surplus',
    nx: ROAD_JUNCTIONS.foundry_bakery![0],
    ny: ROAD_JUNCTIONS.foundry_bakery![1],
    surplusServings: 55,
  },
  {
    id: 'zone-east-ridge',
    kind: 'need_zone',
    name: 'East Ridge Community Kitchen',
    shortLabel: 'East Ridge Zone',
    detailLabel: 'Receiving meal batch',
    nx: ROAD_JUNCTIONS.east_ridge_zone![0],
    ny: ROAD_JUNCTIONS.east_ridge_zone![1],
    zoneNeedServings: 60,
  },
  {
    id: 'zone-harborview',
    kind: 'need_zone',
    name: 'Harborview Shelter Zone',
    shortLabel: 'Harborview Zone',
    detailLabel: 'Receiving meal batch',
    nx: ROAD_JUNCTIONS.harborview_zone![0],
    ny: ROAD_JUNCTIONS.harborview_zone![1],
    zoneNeedServings: 90,
  },
  {
    id: 'zone-south-canal',
    kind: 'need_zone',
    name: 'South Canal Outreach Zone',
    shortLabel: 'South Canal Zone',
    detailLabel: 'Receiving meal batch',
    nx: ROAD_JUNCTIONS.south_canal_zone![0],
    ny: ROAD_JUNCTIONS.south_canal_zone![1],
    zoneNeedServings: 75,
  },
];

export const MAP_CORRIDORS: MapCorridor[] = [
  {
    id: 'route-bistro-east',
    fromId: 'donor-bistro',
    toId: 'zone-east-ridge',
    servingsLabel: '45 servings',
    itemLabel: 'Hot-held vegetable stew & rice',
    totalKm: 2.1,
    etaLabel: '~12 min',
    junctionIds: [
      'bistro_corner',
      'bistro_ne_1',
      'bistro_ne_2',
      'bistro_e_join',
      'arterial_n_1',
      'arterial_n_2',
      'arterial_bend',
      'east_art_1',
      'east_art_2',
      'east_art_3',
      'east_art_4',
      'east_art_5',
      'east_art_6',
      'east_art_7',
      'east_ridge_zone',
    ],
  },
  {
    id: 'route-northgate-harbor',
    fromId: 'donor-northgate',
    toId: 'zone-harborview',
    servingsLabel: '50 servings',
    itemLabel: 'Chilled millet khichdi trays',
    totalKm: 1.8,
    etaLabel: '~10 min',
    junctionIds: [
      'northgate_hall',
      'blvd_1',
      'blvd_2',
      'blvd_3',
      'blvd_4',
      'harbor_w_1',
      'harbor_w_2',
      'harbor_w_3',
      'harbor_corner',
      'harbor_n_1',
      'harborview_zone',
    ],
  },
  {
    id: 'route-northgate-canal',
    fromId: 'donor-northgate',
    toId: 'zone-south-canal',
    servingsLabel: '30 servings',
    itemLabel: 'Cooked lentil & grain bowls',
    totalKm: 2.4,
    etaLabel: '~14 min',
    junctionIds: [
      'northgate_hall',
      'blvd_1',
      'blvd_2',
      'blvd_3',
      'blvd_4',
      'blvd_5',
      'blvd_6',
      'blvd_7',
      'blvd_8',
      'south_canal_zone',
    ],
  },
  {
    id: 'route-bakery-canal',
    fromId: 'donor-bakery',
    toId: 'zone-south-canal',
    servingsLabel: '55 servings',
    itemLabel: 'Fresh sourdough & grain loaves',
    totalKm: 2.6,
    etaLabel: '~15 min',
    junctionIds: [
      'foundry_bakery',
      'foundry_ne_1',
      'foundry_ne_2',
      'foundry_ne_3',
      'se_par_1',
      'se_par_2',
      'se_par_3',
      'se_par_4',
      'se_par_5',
      'se_par_6',
      'blvd_8',
      'south_canal_zone',
    ],
  },
];

export function projectHeroMapPoint(
  nx: number,
  ny: number,
  width: number,
  height: number,
  anchorMode: MapAnchorMode,
): { x: number; y: number } {
  const scale = Math.max(width / MAP_IMAGE_WIDTH, height / MAP_IMAGE_HEIGHT);
  const renderedW = MAP_IMAGE_WIDTH * scale;
  const renderedH = MAP_IMAGE_HEIGHT * scale;
  const offsetX = anchorMode === 'right' ? width - renderedW : (width - renderedW) * 0.5;
  const offsetY = (height - renderedH) * 0.5;

  return {
    x: offsetX + nx * renderedW,
    y: offsetY + ny * renderedH,
  };
}

interface Vec2 {
  x: number;
  y: number;
}

interface RoadSample {
  x: number;
  y: number;
  headingRad: number;
  cumLen: number;
  /** 0 for straight blocks, up to 1 for sharp intersection turns */
  turnIntensity: number;
}

interface BuiltRoadPath {
  samples: RoadSample[];
  totalLength: number;
  turnPoints: Vec2[];
}

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/**
 * Builds an arc-length-parameterized road path with subtle corner fillets at street intersections
 * so couriers follow streets cleanly and round corners naturally rather than cutting across blocks.
 */
function buildRoundedRoadPath(vertices: Vec2[]): BuiltRoadPath {
  if (vertices.length < 2) {
    return {
      samples: [{ x: vertices[0]?.x ?? 0, y: vertices[0]?.y ?? 0, headingRad: 0, cumLen: 0, turnIntensity: 0 }],
      totalLength: 0,
      turnPoints: [],
    };
  }

  const rawPoints: Array<{ pt: Vec2; turnIntensity: number }> = [];
  const turnPoints: Vec2[] = [];

  rawPoints.push({ pt: vertices[0]!, turnIntensity: 0 });

  for (let i = 1; i < vertices.length - 1; i++) {
    const prev = vertices[i - 1]!;
    const curr = vertices[i]!;
    const next = vertices[i + 1]!;

    const dIn = dist(prev, curr);
    const dOut = dist(curr, next);
    if (dIn < 1 || dOut < 1) continue;

    const ux1 = (curr.x - prev.x) / dIn;
    const uy1 = (curr.y - prev.y) / dIn;
    const ux2 = (next.x - curr.x) / dOut;
    const uy2 = (next.y - curr.y) / dOut;
    const dot = Math.max(-1, Math.min(1, ux1 * ux2 + uy1 * uy2));
    const turnAngle = Math.acos(dot);
    const turnIntensity = Math.min(1, turnAngle / (Math.PI * 0.6));

    if (turnAngle < 0.14) {
      rawPoints.push({ pt: curr, turnIntensity: 0 });
      continue;
    }

    turnPoints.push(curr);
    const filletRadius = Math.min(9, dIn * 0.28, dOut * 0.28);
    const entryPt: Vec2 = {
      x: curr.x - ux1 * filletRadius,
      y: curr.y - uy1 * filletRadius,
    };
    const exitPt: Vec2 = {
      x: curr.x + ux2 * filletRadius,
      y: curr.y + uy2 * filletRadius,
    };

    const filletSteps = 6;
    for (let s = 0; s <= filletSteps; s++) {
      const t = s / filletSteps;
      const omt = 1 - t;
      rawPoints.push({
        pt: {
          x: omt * omt * entryPt.x + 2 * omt * t * curr.x + t * t * exitPt.x,
          y: omt * omt * entryPt.y + 2 * omt * t * curr.y + t * t * exitPt.y,
        },
        turnIntensity,
      });
    }
  }

  rawPoints.push({ pt: vertices[vertices.length - 1]!, turnIntensity: 0 });

  const dense: Array<{ pt: Vec2; cumLen: number; turnIntensity: number }> = [];
  let cumLen = 0;
  dense.push({ pt: rawPoints[0]!.pt, cumLen: 0, turnIntensity: rawPoints[0]!.turnIntensity });

  for (let i = 1; i < rawPoints.length; i++) {
    const a = rawPoints[i - 1]!;
    const b = rawPoints[i]!;
    const segLen = dist(a.pt, b.pt);
    if (segLen < 0.5) continue;

    const subSteps = Math.max(1, Math.ceil(segLen / 5));
    for (let s = 1; s <= subSteps; s++) {
      const frac = s / subSteps;
      const pt = {
        x: a.pt.x + (b.pt.x - a.pt.x) * frac,
        y: a.pt.y + (b.pt.y - a.pt.y) * frac,
      };
      const prevPt = dense[dense.length - 1]!.pt;
      cumLen += dist(prevPt, pt);
      dense.push({
        pt,
        cumLen,
        turnIntensity: Math.max(a.turnIntensity, b.turnIntensity) * (1 - Math.abs(frac - 0.5)),
      });
    }
  }

  const samples: RoadSample[] = dense.map((d, idx) => {
    const prev = dense[Math.max(0, idx - 1)]!.pt;
    const next = dense[Math.min(dense.length - 1, idx + 1)]!.pt;
    const headingRad = Math.atan2(next.y - prev.y, next.x - prev.x);
    return {
      x: d.pt.x,
      y: d.pt.y,
      headingRad,
      cumLen: d.cumLen,
      turnIntensity: d.turnIntensity,
    };
  });

  return {
    samples,
    totalLength: cumLen,
    turnPoints,
  };
}

function sampleRoadAtFraction(path: BuiltRoadPath, fraction: number): {
  sample: RoadSample;
  index: number;
} {
  const clamped = Math.max(0, Math.min(1, fraction));
  const targetDist = clamped * path.totalLength;
  const samples = path.samples;
  if (samples.length <= 1) {
    return { sample: samples[0]!, index: 0 };
  }

  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid]!.cumLen < targetDist) lo = mid + 1;
    else hi = mid;
  }

  const idx = Math.max(1, lo);
  const s0 = samples[idx - 1]!;
  const s1 = samples[idx]!;
  const span = Math.max(0.001, s1.cumLen - s0.cumLen);
  const t = Math.max(0, Math.min(1, (targetDist - s0.cumLen) / span));

  let dAng = s1.headingRad - s0.headingRad;
  while (dAng > Math.PI) dAng -= Math.PI * 2;
  while (dAng < -Math.PI) dAng += Math.PI * 2;

  return {
    index: idx,
    sample: {
      x: s0.x + (s1.x - s0.x) * t,
      y: s0.y + (s1.y - s0.y) * t,
      headingRad: s0.headingRad + dAng * t,
      cumLen: targetDist,
      turnIntensity: s0.turnIntensity + (s1.turnIntensity - s0.turnIntensity) * t,
    },
  };
}

function phaseFromProgress(progress: number): { phase: DispatchPhase; label: string } {
  if (progress < 0.12) {
    return { phase: 'surplus_logged', label: 'Route calculated at kitchen' };
  }
  if (progress < 0.86) {
    return { phase: 'in_transit', label: 'Courier navigating streets' };
  }
  return { phase: 'arrived', label: 'Arrived at need zone' };
}

const CYCLE_DURATION_SECONDS = 10.5;

export interface HeroMapEngineOptions {
  anchorMode?: MapAnchorMode;
  onDispatchChange?: (snapshot: DispatchStateSnapshot) => void;
}

export class HeroMapEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private anchorMode: MapAnchorMode;
  private onDispatchChange?: (snapshot: DispatchStateSnapshot) => void;

  private builtPaths: BuiltRoadPath[] = [];
  private rafId: number | null = null;
  private lastTs = 0;
  private elapsed = 0;
  private paused = false;

  private activeRouteIndex = 0;
  private routeTimer = 2.4;
  private roadProgress = 0.22;
  private ambientFractions = [0.22, 0.58, 0.14, 0.72];
  private lastEmitTs = 0;
  private lastEmittedPhase = '';

  constructor(canvas: HTMLCanvasElement, options: HeroMapEngineOptions = {}) {
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) {
      throw new Error('Canvas 2D unavailable.');
    }
    this.canvas = canvas;
    this.ctx = ctx;
    this.anchorMode = options.anchorMode ?? 'right';
    this.onDispatchChange = options.onDispatchChange;

    this.resize(canvas.clientWidth || 1024, canvas.clientHeight || 576);
  }

  private rebuildPaths(): void {
    this.builtPaths = MAP_CORRIDORS.map((corridor) => {
      const vertices = corridor.junctionIds.map((jId) => {
        const coords = ROAD_JUNCTIONS[jId] ?? [0.5, 0.5];
        return projectHeroMapPoint(coords[0], coords[1], this.width, this.height, this.anchorMode);
      });
      return buildRoundedRoadPath(vertices);
    });
  }

  public setAnchorMode(mode: MapAnchorMode): void {
    if (this.anchorMode === mode) return;
    this.anchorMode = mode;
    this.rebuildPaths();
    this.render();
  }

  public setOnDispatchChange(cb?: (snapshot: DispatchStateSnapshot) => void): void {
    this.onDispatchChange = cb;
  }

  public selectRoute(index: number): void {
    const safeIdx = ((index % MAP_CORRIDORS.length) + MAP_CORRIDORS.length) % MAP_CORRIDORS.length;
    this.activeRouteIndex = safeIdx;
    this.routeTimer = 0.25;
    this.roadProgress = 0;
    this.emitDispatchState(true);
    this.render();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused && this.rafId === null) {
      this.lastTs = performance.now();
      this.loop(this.lastTs);
    }
  }

  public resize(width: number, height: number): void {
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    this.rebuildPaths();
    this.render();
  }

  public start(): void {
    this.emitDispatchState(true);
    this.render();
    if (!this.paused && this.rafId === null) {
      this.lastTs = performance.now();
      this.loop(this.lastTs);
    }
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private emitDispatchState(force = false): void {
    if (!this.onDispatchChange) return;
    const now = performance.now();
    const corridor = MAP_CORRIDORS[this.activeRouteIndex]!;
    const donor = MAP_NODES.find((n) => n.id === corridor.fromId)!;
    const needZone = MAP_NODES.find((n) => n.id === corridor.toId)!;
    const cycleFrac = Math.min(1, Math.max(0, this.routeTimer / CYCLE_DURATION_SECONDS));
    const { phase, label } = phaseFromProgress(cycleFrac);
    const phaseKey = `${this.activeRouteIndex}:${phase}`;

    if (!force && phaseKey === this.lastEmittedPhase && now - this.lastEmitTs < 180) {
      return;
    }
    this.lastEmittedPhase = phaseKey;
    this.lastEmitTs = now;

    const remKm = Math.max(0, corridor.totalKm * (1 - this.roadProgress));
    const remainingKmLabel =
      phase === 'arrived'
        ? '0.0 km · Delivered'
        : `${remKm.toFixed(1)} km left`;

    this.onDispatchChange({
      routeIndex: this.activeRouteIndex,
      corridor,
      donor,
      needZone,
      phase,
      phaseLabel: label,
      remainingKmLabel,
      progress: this.roadProgress,
    });
  }

  private loop = (now: number): void => {
    if (this.paused) {
      this.rafId = null;
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
    this.lastTs = now;

    this.elapsed += dt;
    this.routeTimer += dt;

    for (let i = 0; i < this.ambientFractions.length; i++) {
      this.ambientFractions[i] = (this.ambientFractions[i]! + dt * 0.085) % 1;
    }

    if (this.routeTimer >= CYCLE_DURATION_SECONDS) {
      this.routeTimer -= CYCLE_DURATION_SECONDS;
      this.activeRouteIndex = (this.activeRouteIndex + 1) % MAP_CORRIDORS.length;
      this.roadProgress = 0;
    }

    const cycleFrac = this.routeTimer / CYCLE_DURATION_SECONDS;
    if (cycleFrac < 0.12) {
      this.roadProgress = 0;
    } else if (cycleFrac < 0.86) {
      const activePath = this.builtPaths[this.activeRouteIndex];
      const currentSample = activePath
        ? sampleRoadAtFraction(activePath, this.roadProgress).sample
        : null;
      const cornerSlowdown = currentSample ? 1 - currentSample.turnIntensity * 0.28 : 1;
      const baseRate = 1 / (CYCLE_DURATION_SECONDS * 0.72);
      this.roadProgress = Math.min(1, this.roadProgress + dt * baseRate * cornerSlowdown);
    } else {
      this.roadProgress = 1;
    }

    this.emitDispatchState(false);
    this.render();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private drawCourierMarker(
    x: number,
    y: number,
    headingRad: number,
    scale: number,
    primary: boolean,
  ): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);

    if (primary) {
      const haloR = (13 + Math.sin(this.elapsed * 4.5) * 2) * scale;
      ctx.beginPath();
      ctx.arc(0, 0, haloR, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(112, 45, 61, 0.14)';
      ctx.fill();
    }

    ctx.rotate(headingRad);

    ctx.beginPath();
    ctx.arc(0, 0, (primary ? 8.5 : 5.5) * scale, 0, Math.PI * 2);
    ctx.fillStyle = '#FAF7F2';
    ctx.fill();
    ctx.lineWidth = primary ? 1.8 : 1.3;
    ctx.strokeStyle = primary ? '#702D3D' : 'rgba(112, 45, 61, 0.7)';
    ctx.stroke();

    const s = (primary ? 4.6 : 3.0) * scale;
    ctx.beginPath();
    ctx.moveTo(s, 0);
    ctx.lineTo(-s * 0.72, -s * 0.72);
    ctx.lineTo(-s * 0.34, 0);
    ctx.lineTo(-s * 0.72, s * 0.72);
    ctx.closePath();
    ctx.fillStyle = primary ? '#702D3D' : 'rgba(112, 45, 61, 0.8)';
    ctx.fill();

    ctx.restore();
  }

  public render(): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);
    if (this.builtPaths.length === 0) return;

    const cycleFrac = Math.min(1, Math.max(0, this.routeTimer / CYCLE_DURATION_SECONDS));
    const { phase } = phaseFromProgress(cycleFrac);
    const activeCorridor = MAP_CORRIDORS[this.activeRouteIndex]!;
    const activePath = this.builtPaths[this.activeRouteIndex]!;

    // 1. Soft Need Zone territorial halos
    for (const node of MAP_NODES) {
      if (node.kind !== 'need_zone') continue;
      const pt = projectHeroMapPoint(node.nx, node.ny, this.width, this.height, this.anchorMode);
      const isTarget = node.id === activeCorridor.toId;
      const radius = isTarget ? 66 : 44;
      const grad = ctx.createRadialGradient(pt.x, pt.y, 4, pt.x, pt.y, radius);
      grad.addColorStop(
        0,
        isTarget && phase === 'arrived'
          ? 'rgba(32, 86, 56, 0.24)'
          : 'rgba(196, 164, 170, 0.36)',
      );
      grad.addColorStop(0.65, 'rgba(232, 217, 220, 0.16)');
      grad.addColorStop(1, 'rgba(232, 217, 220, 0)');
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.beginPath();
      ctx.setLineDash([4, 4]);
      ctx.arc(pt.x, pt.y, isTarget ? 28 : 20, 0, Math.PI * 2);
      ctx.strokeStyle =
        isTarget && phase === 'arrived'
          ? 'rgba(32, 86, 56, 0.48)'
          : 'rgba(112, 45, 61, 0.26)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 2. Secondary background street routes + ambient navigating couriers
    this.builtPaths.forEach((path, idx) => {
      if (idx === this.activeRouteIndex) return;
      if (path.samples.length < 2) return;

      ctx.beginPath();
      path.samples.forEach((pt, i) => {
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = 'rgba(196, 164, 170, 0.48)';
      ctx.lineWidth = 1.25;
      ctx.stroke();
      ctx.setLineDash([]);

      const bgFrac = this.ambientFractions[idx] ?? 0.3;
      const bgSample = sampleRoadAtFraction(path, bgFrac).sample;
      this.drawCourierMarker(bgSample.x, bgSample.y, bgSample.headingRad, 0.85, false);
    });

    // 3. Active Street Navigation Route
    const activeSamples = activePath.samples;
    if (activeSamples.length >= 2) {
      if (phase === 'surplus_logged') {
        const traceFrac = Math.min(1, cycleFrac / 0.12);
        const endIdx = Math.max(1, Math.floor(traceFrac * (activeSamples.length - 1)));
        ctx.beginPath();
        for (let i = 0; i <= endIdx; i++) {
          const s = activeSamples[i]!;
          if (i === 0) ctx.moveTo(s.x, s.y);
          else ctx.lineTo(s.x, s.y);
        }
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle = 'rgba(112, 45, 61, 0.72)';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.setLineDash([]);

        const src = activeSamples[0]!;
        const pFrac = cycleFrac / 0.12;
        ctx.beginPath();
        ctx.arc(src.x, src.y, 10 + pFrac * 24, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(112, 45, 61, ${(1 - pFrac) * 0.78})`;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      } else {
        const courierLookup = sampleRoadAtFraction(activePath, this.roadProgress);
        const splitIdx = courierLookup.index;

        if (splitIdx < activeSamples.length - 1) {
          ctx.beginPath();
          ctx.moveTo(courierLookup.sample.x, courierLookup.sample.y);
          for (let i = splitIdx; i < activeSamples.length; i++) {
            const s = activeSamples[i]!;
            ctx.lineTo(s.x, s.y);
          }
          ctx.setLineDash([6, 5]);
          ctx.strokeStyle = 'rgba(112, 45, 61, 0.45)';
          ctx.lineWidth = 2.0;
          ctx.stroke();
          ctx.setLineDash([]);

          for (const tp of activePath.turnPoints) {
            ctx.beginPath();
            ctx.arc(tp.x, tp.y, 2.2, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(112, 45, 61, 0.35)';
            ctx.fill();
          }
        }

        ctx.beginPath();
        ctx.moveTo(activeSamples[0]!.x, activeSamples[0]!.y);
        for (let i = 1; i <= splitIdx; i++) {
          const s = activeSamples[i]!;
          ctx.lineTo(s.x, s.y);
        }
        ctx.lineTo(courierLookup.sample.x, courierLookup.sample.y);
        ctx.strokeStyle =
          phase === 'arrived'
            ? 'rgba(32, 86, 56, 0.82)'
            : 'rgba(112, 45, 61, 0.90)';
        ctx.lineWidth = 3.0;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();

        if (phase === 'in_transit') {
          for (let w = 1; w <= 4; w++) {
            const wakeFrac = Math.max(0, this.roadProgress - w * 0.025);
            const wakePt = sampleRoadAtFraction(activePath, wakeFrac).sample;
            ctx.beginPath();
            ctx.arc(wakePt.x, wakePt.y, 2.6 - w * 0.4, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(196, 164, 170, ${0.75 - w * 0.15})`;
            ctx.fill();
          }

          this.drawCourierMarker(
            courierLookup.sample.x,
            courierLookup.sample.y,
            courierLookup.sample.headingRad,
            1,
            true,
          );
        }

        if (phase === 'arrived') {
          const dst = activeSamples[activeSamples.length - 1]!;
          const aFrac = Math.min(1, (cycleFrac - 0.86) / 0.14);
          ctx.beginPath();
          ctx.arc(dst.x, dst.y, 12 + aFrac * 34, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(32, 86, 56, ${(1 - aFrac) * 0.78})`;
          ctx.lineWidth = 2.0;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(dst.x, dst.y, 8 + Math.max(0, aFrac - 0.2) * 26, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(196, 164, 170, ${(1 - aFrac) * 0.65})`;
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
      }
    }
  }
}
