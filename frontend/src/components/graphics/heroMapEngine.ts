export const MAP_IMAGE_WIDTH = 2400;
export const MAP_IMAGE_HEIGHT = 1355;

export type MapAnchorMode = 'right' | 'center';
export type DispatchPhase = 'surplus_logged' | 'in_transit' | 'arrived';
export type HeroStoryAct =
  | 'surplus_kitchen'
  | 'van_pickup'
  | 'van_departure'
  | 'zoom_out'
  | 'arrived_2d'
  | 'network_2d';

export interface HeroCameraFrame {
  cssTransform: string;
  tiltFactor: number;
  pinsOpacity: number;
  isIdentity: boolean;
}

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
  isIntroStory: boolean;
  storyAct: HeroStoryAct;
  storyStepLabel?: string;
}

/**
 * Calibrated street intersections & arterial bends aligned to hero-city-map-2400.webp (2400x1355).
 * Coordinates are normalized (0..1) relative to the map image dimensions.
 */
export const ROAD_JUNCTIONS: Record<string, [number, number]> = {
  // Approach junction 1 block SW of Central Bistro for the 3D van arrival sequence
  bistro_approach: [0.548, 0.332],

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
const INTRO_DURATION_SECONDS = 12.2;

interface BuildingSpec {
  uCenter: number;
  vCenter: number;
  uSize: number;
  vSize: number;
  height: number;
  isHeroBistro?: boolean;
}

interface MaquetteBuilding {
  corners: [Vec2, Vec2, Vec2, Vec2];
  height: number;
  isHeroBistro: boolean;
}

const BISTRO_GRID_SPECS: BuildingSpec[] = [
  // Central Bistro Kitchen on the NW corner of bistro_corner
  { uCenter: -30, vCenter: -28, uSize: 34, vSize: 24, height: 26, isHeroBistro: true },
  // Surrounding NW block buildings
  { uCenter: -74, vCenter: -28, uSize: 38, vSize: 24, height: 17 },
  { uCenter: -34, vCenter: -64, uSize: 30, vSize: 26, height: 21 },
  { uCenter: -76, vCenter: -64, uSize: 36, vSize: 24, height: 15 },
  // NE block across cross-street
  { uCenter: 32, vCenter: -28, uSize: 36, vSize: 22, height: 19 },
  { uCenter: 78, vCenter: -29, uSize: 38, vSize: 24, height: 23 },
  { uCenter: 36, vCenter: -64, uSize: 32, vSize: 26, height: 14 },
  { uCenter: 80, vCenter: -65, uSize: 34, vSize: 24, height: 18 },
  // SW block south of approach road
  { uCenter: -32, vCenter: 30, uSize: 34, vSize: 24, height: 16 },
  { uCenter: -76, vCenter: 30, uSize: 36, vSize: 22, height: 20 },
  { uCenter: -34, vCenter: 66, uSize: 32, vSize: 26, height: 13 },
  // SE block across main street from Central Bistro
  { uCenter: 32, vCenter: 30, uSize: 38, vSize: 24, height: 24 },
  { uCenter: 80, vCenter: 31, uSize: 36, vSize: 24, height: 16 },
  { uCenter: 36, vCenter: 66, uSize: 34, vSize: 24, height: 15 },
];

function buildMaquetteBuildings(
  width: number,
  height: number,
  anchorMode: MapAnchorMode,
): MaquetteBuilding[] {
  const originX = ROAD_JUNCTIONS.bistro_corner![0] * MAP_IMAGE_WIDTH;
  const originY = ROAD_JUNCTIONS.bistro_corner![1] * MAP_IMAGE_HEIGHT;
  // Downtown street unit vectors in 2400x1355 image space (SW->NE u, NW->SE v)
  const ux = 0.836;
  const uy = -0.548;
  const vx = 0.548;
  const vy = 0.836;

  return BISTRO_GRID_SPECS.map((spec) => {
    const hu = spec.uSize * 0.5;
    const hv = spec.vSize * 0.5;
    const localOffsets: Array<[number, number]> = [
      [spec.uCenter - hu, spec.vCenter - hv],
      [spec.uCenter + hu, spec.vCenter - hv],
      [spec.uCenter + hu, spec.vCenter + hv],
      [spec.uCenter - hu, spec.vCenter + hv],
    ];
    const corners = localOffsets.map(([du, dv]) => {
      const px = originX + du * ux + dv * vx;
      const py = originY + du * uy + dv * vy;
      return projectHeroMapPoint(
        px / MAP_IMAGE_WIDTH,
        py / MAP_IMAGE_HEIGHT,
        width,
        height,
        anchorMode,
      );
    }) as [Vec2, Vec2, Vec2, Vec2];

    return {
      corners,
      height: spec.height,
      isHeroBistro: Boolean(spec.isHeroBistro),
    };
  });
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(0.0001, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

interface IntroStateSample {
  act: HeroStoryAct;
  stepLabel?: string;
  phase: DispatchPhase;
  phaseLabel: string;
  remainingKmLabel: string;
  camWeight: number;
  vanPos: Vec2;
  vanHeadingRad: number;
  vanVisible: boolean;
  loadFlash: number;
  surplusRingActive: boolean;
  roadProgress: number;
  focusPt: Vec2;
  arrivalFrac: number;
}

export interface HeroMapEngineOptions {
  anchorMode?: MapAnchorMode;
  reducedMotion?: boolean;
  onDispatchChange?: (snapshot: DispatchStateSnapshot) => void;
  onCameraChange?: (frame: HeroCameraFrame) => void;
}

export class HeroMapEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private anchorMode: MapAnchorMode;
  private reducedMotion: boolean;
  private onDispatchChange?: (snapshot: DispatchStateSnapshot) => void;
  private onCameraChange?: (frame: HeroCameraFrame) => void;

  private builtPaths: BuiltRoadPath[] = [];
  private introApproachPath: BuiltRoadPath = buildRoundedRoadPath([]);
  private maquetteBuildings: MaquetteBuilding[] = [];
  private rafId: number | null = null;
  private lastTs = 0;
  private elapsed = 0;
  private paused = false;

  private storyMode: 'intro_3d' | 'network_2d';
  private introTimer = 0;
  private activeRouteIndex = 0;
  private routeTimer = 2.4;
  private roadProgress = 0.22;
  private ambientFractions = [0.22, 0.58, 0.14, 0.72];
  private lastEmitTs = 0;
  private lastEmittedKey = '';
  private lastCameraIdentity = false;

  constructor(canvas: HTMLCanvasElement, options: HeroMapEngineOptions = {}) {
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) {
      throw new Error('Canvas 2D unavailable.');
    }
    this.canvas = canvas;
    this.ctx = ctx;
    this.anchorMode = options.anchorMode ?? 'right';
    this.reducedMotion = Boolean(options.reducedMotion);
    this.storyMode = this.reducedMotion ? 'network_2d' : 'intro_3d';
    this.onDispatchChange = options.onDispatchChange;
    this.onCameraChange = options.onCameraChange;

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

    const approachCoords = ['bistro_approach', 'bistro_corner'].map((jId) => {
      const coords = ROAD_JUNCTIONS[jId] ?? [0.5, 0.5];
      return projectHeroMapPoint(coords[0], coords[1], this.width, this.height, this.anchorMode);
    });
    this.introApproachPath = buildRoundedRoadPath(approachCoords);
    this.maquetteBuildings = buildMaquetteBuildings(this.width, this.height, this.anchorMode);
  }

  public setAnchorMode(mode: MapAnchorMode): void {
    if (this.anchorMode === mode) return;
    this.anchorMode = mode;
    this.rebuildPaths();
    this.emitCameraFrame();
    this.render();
  }

  public setReducedMotion(reduced: boolean): void {
    if (this.reducedMotion === reduced) return;
    this.reducedMotion = reduced;
    if (reduced && this.storyMode === 'intro_3d') {
      this.storyMode = 'network_2d';
      this.roadProgress = 0.28;
      this.emitCameraFrame();
      this.emitDispatchState(true);
      this.render();
    }
  }

  public setOnDispatchChange(cb?: (snapshot: DispatchStateSnapshot) => void): void {
    this.onDispatchChange = cb;
  }

  public setOnCameraChange(cb?: (frame: HeroCameraFrame) => void): void {
    this.onCameraChange = cb;
  }

  public replayIntroStory(): void {
    if (this.reducedMotion) return;
    this.storyMode = 'intro_3d';
    this.introTimer = 0;
    this.activeRouteIndex = 0;
    this.roadProgress = 0;
    this.paused = false;
    this.lastCameraIdentity = false;
    this.emitCameraFrame();
    this.emitDispatchState(true);
    this.render();
    if (this.rafId === null) {
      this.lastTs = performance.now();
      this.loop(this.lastTs);
    }
  }

  public selectRoute(index: number): void {
    const safeIdx = ((index % MAP_CORRIDORS.length) + MAP_CORRIDORS.length) % MAP_CORRIDORS.length;
    this.storyMode = 'network_2d';
    this.activeRouteIndex = safeIdx;
    this.routeTimer = 0.25;
    this.roadProgress = 0;
    this.emitCameraFrame();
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
    this.emitCameraFrame();
    this.render();
  }

  public start(): void {
    this.emitCameraFrame();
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

  private getIntroSample(): IntroStateSample {
    const t = Math.max(0, Math.min(INTRO_DURATION_SECONDS, this.introTimer));
    const bistroPt = projectHeroMapPoint(
      ROAD_JUNCTIONS.bistro_corner![0],
      ROAD_JUNCTIONS.bistro_corner![1],
      this.width,
      this.height,
      this.anchorMode,
    );
    const activePath = this.builtPaths[0]!;
    const routeStartSample = sampleRoadAtFraction(activePath, 0).sample;
    const corridor = MAP_CORRIDORS[0]!;

    if (t < 2.6) {
      // Act I: Zoomed on restaurant surplus, van pulls up from 1 block SW
      const approachFrac = t < 1.1 ? 0 : easeOutCubic((t - 1.1) / 1.5);
      const vanSample = sampleRoadAtFraction(this.introApproachPath, approachFrac).sample;
      return {
        act: 'surplus_kitchen',
        stepLabel: '1/3 · Restaurant surplus',
        phase: 'surplus_logged',
        phaseLabel: 'Central Bistro · 45 unserved meals logged',
        remainingKmLabel: `${corridor.totalKm.toFixed(1)} km route`,
        camWeight: 1,
        vanPos: { x: vanSample.x, y: vanSample.y },
        vanHeadingRad: vanSample.headingRad,
        vanVisible: t >= 0.85,
        loadFlash: 0,
        surplusRingActive: true,
        roadProgress: 0,
        focusPt: bistroPt,
        arrivalFrac: 0,
      };
    }

    if (t < 3.7) {
      // Act II-A: ZeroWaste van loads surplus at Central Bistro corner
      const pickupFrac = clamp01((t - 2.6) / 1.1);
      return {
        act: 'van_pickup',
        stepLabel: '2/3 · ZeroWaste pickup',
        phase: 'surplus_logged',
        phaseLabel: 'ZeroWaste van collecting surplus batch',
        remainingKmLabel: `${corridor.totalKm.toFixed(1)} km route`,
        camWeight: 1,
        vanPos: bistroPt,
        vanHeadingRad: routeStartSample.headingRad,
        vanVisible: true,
        loadFlash: smoothstep(0.25, 0.85, pickupFrac),
        surplusRingActive: false,
        roadProgress: 0,
        focusPt: bistroPt,
        arrivalFrac: 0,
      };
    }

    if (t < 5.8) {
      // Act II-B: Van departs along downtown street while 3D camera follows
      const depFrac = clamp01((t - 3.7) / 2.1);
      const easedDep = lerp(depFrac * depFrac, depFrac, 0.35);
      const roadProg = easedDep * 0.24;
      const vanSample = sampleRoadAtFraction(activePath, roadProg).sample;
      const remKm = Math.max(0, corridor.totalKm * (1 - roadProg));
      return {
        act: 'van_departure',
        stepLabel: '2/3 · ZeroWaste pickup',
        phase: 'in_transit',
        phaseLabel: 'ZeroWaste van heading to East Ridge Zone',
        remainingKmLabel: `${remKm.toFixed(1)} km left`,
        camWeight: 1,
        vanPos: { x: vanSample.x, y: vanSample.y },
        vanHeadingRad: vanSample.headingRad,
        vanVisible: true,
        loadFlash: 1,
        surplusRingActive: false,
        roadProgress: roadProg,
        focusPt: { x: vanSample.x, y: vanSample.y },
        arrivalFrac: 0,
      };
    }

    if (t < 9.6) {
      // Act III: Camera pulls back & flattens 3D maquette -> 2D city network
      const pullFrac = clamp01((t - 5.8) / 3.8);
      const camWeight = 1 - easeInOutCubic(pullFrac);
      const roadProg = 0.24 + easeInOutCubic(pullFrac) * 0.54;
      const vanSample = sampleRoadAtFraction(activePath, roadProg).sample;
      const remKm = Math.max(0, corridor.totalKm * (1 - roadProg));
      return {
        act: 'zoom_out',
        stepLabel: '3/3 · City network view',
        phase: 'in_transit',
        phaseLabel: 'Zooming out to city redistribution network',
        remainingKmLabel: `${remKm.toFixed(1)} km left`,
        camWeight,
        vanPos: { x: vanSample.x, y: vanSample.y },
        vanHeadingRad: vanSample.headingRad,
        vanVisible: true,
        loadFlash: 1,
        surplusRingActive: false,
        roadProgress: roadProg,
        focusPt: { x: vanSample.x, y: vanSample.y },
        arrivalFrac: 0,
      };
    }

    // Act IV: Final approach & arrival in flat 2D network
    const finalFrac = clamp01((t - 9.6) / 1.2);
    const roadProg = t < 10.8 ? 0.78 + finalFrac * 0.22 : 1;
    const arriveSample = sampleRoadAtFraction(activePath, roadProg).sample;
    const isArrived = t >= 10.8;
    const remKm = Math.max(0, corridor.totalKm * (1 - roadProg));
    return {
      act: 'arrived_2d',
      stepLabel: '3/3 · City network view',
      phase: isArrived ? 'arrived' : 'in_transit',
      phaseLabel: isArrived
        ? 'Delivered to East Ridge Community Kitchen'
        : 'Reaching East Ridge need zone',
      remainingKmLabel: isArrived ? '0.0 km · Delivered' : `${remKm.toFixed(1)} km left`,
      camWeight: 0,
      vanPos: { x: arriveSample.x, y: arriveSample.y },
      vanHeadingRad: arriveSample.headingRad,
      vanVisible: false,
      loadFlash: 1,
      surplusRingActive: false,
      roadProgress: roadProg,
      focusPt: { x: arriveSample.x, y: arriveSample.y },
      arrivalFrac: isArrived ? clamp01((t - 10.8) / 1.4) : 0,
    };
  }

  private emitCameraFrame(): void {
    if (!this.onCameraChange) return;

    if (this.storyMode === 'network_2d' || this.builtPaths.length === 0) {
      if (!this.lastCameraIdentity) {
        this.lastCameraIdentity = true;
        this.onCameraChange({
          cssTransform: '',
          tiltFactor: 0,
          pinsOpacity: 1,
          isIdentity: true,
        });
      }
      return;
    }

    const intro = this.getIntroSample();
    const w = intro.camWeight;
    if (w < 0.002) {
      if (!this.lastCameraIdentity) {
        this.lastCameraIdentity = true;
        this.onCameraChange({
          cssTransform: '',
          tiltFactor: 0,
          pinsOpacity: 1,
          isIdentity: true,
        });
      }
      return;
    }

    this.lastCameraIdentity = false;
    const maxZoom = this.anchorMode === 'right' ? 2.75 : 2.25;
    const zoom = lerp(1, maxZoom, w);
    const rotX = 44 * w;
    const rotZ = -16 * w;

    const desiredScreenX = this.anchorMode === 'right' ? this.width * 0.72 : this.width * 0.5;
    const desiredScreenY = this.anchorMode === 'right' ? this.height * 0.46 : this.height * 0.5;
    const targetX = lerp(intro.focusPt.x, desiredScreenX, w);
    const targetY = lerp(intro.focusPt.y, desiredScreenY, w);

    const cssTransform = `translate3d(${targetX.toFixed(2)}px, ${targetY.toFixed(2)}px, 0) rotateX(${rotX.toFixed(2)}deg) rotateZ(${rotZ.toFixed(2)}deg) scale(${zoom.toFixed(4)}) translate3d(${(-intro.focusPt.x).toFixed(2)}px, ${(-intro.focusPt.y).toFixed(2)}px, 0)`;

    this.onCameraChange({
      cssTransform,
      tiltFactor: w,
      pinsOpacity: clamp01((0.35 - w) / 0.35),
      isIdentity: false,
    });
  }

  private emitDispatchState(force = false): void {
    if (!this.onDispatchChange) return;
    const now = performance.now();

    if (this.storyMode === 'intro_3d' && this.builtPaths.length > 0) {
      const intro = this.getIntroSample();
      const corridor = MAP_CORRIDORS[0]!;
      const donor = MAP_NODES.find((n) => n.id === corridor.fromId)!;
      const needZone = MAP_NODES.find((n) => n.id === corridor.toId)!;
      const key = `intro:${intro.act}:${intro.phase}`;

      if (!force && key === this.lastEmittedKey && now - this.lastEmitTs < 140) {
        return;
      }
      this.lastEmittedKey = key;
      this.lastEmitTs = now;

      this.onDispatchChange({
        routeIndex: 0,
        corridor,
        donor,
        needZone,
        phase: intro.phase,
        phaseLabel: intro.phaseLabel,
        remainingKmLabel: intro.remainingKmLabel,
        progress: intro.roadProgress,
        isIntroStory: true,
        storyAct: intro.act,
        storyStepLabel: intro.stepLabel,
      });
      return;
    }

    const corridor = MAP_CORRIDORS[this.activeRouteIndex]!;
    const donor = MAP_NODES.find((n) => n.id === corridor.fromId)!;
    const needZone = MAP_NODES.find((n) => n.id === corridor.toId)!;
    const cycleFrac = Math.min(1, Math.max(0, this.routeTimer / CYCLE_DURATION_SECONDS));
    const { phase, label } = phaseFromProgress(cycleFrac);
    const phaseKey = `${this.activeRouteIndex}:${phase}`;

    if (!force && phaseKey === this.lastEmittedKey && now - this.lastEmitTs < 180) {
      return;
    }
    this.lastEmittedKey = phaseKey;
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
      isIntroStory: false,
      storyAct: 'network_2d',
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

    for (let i = 0; i < this.ambientFractions.length; i++) {
      this.ambientFractions[i] = (this.ambientFractions[i]! + dt * 0.085) % 1;
    }

    if (this.storyMode === 'intro_3d') {
      this.introTimer += dt;
      if (this.introTimer >= INTRO_DURATION_SECONDS) {
        this.storyMode = 'network_2d';
        this.activeRouteIndex = 1;
        this.routeTimer = 0;
        this.roadProgress = 0;
      } else {
        this.roadProgress = this.getIntroSample().roadProgress;
      }
      this.emitCameraFrame();
      this.emitDispatchState(false);
      this.render();
      this.rafId = requestAnimationFrame(this.loop);
      return;
    }

    this.routeTimer += dt;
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

  private drawExtrudedPolygon(
    footprint: Vec2[],
    upX: number,
    upY: number,
    fillRoof: string,
    fillSideLight: string,
    fillSideDark: string,
    strokeColor: string,
    shadowOffset: Vec2,
    alpha: number,
  ): void {
    const ctx = this.ctx;
    if (footprint.length < 3 || alpha <= 0.01) return;

    ctx.save();
    ctx.globalAlpha *= alpha;

    // Ground cast shadow
    ctx.beginPath();
    footprint.forEach((p, i) => {
      const sx = p.x + shadowOffset.x;
      const sy = p.y + shadowOffset.y;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.closePath();
    ctx.fillStyle = 'rgba(44, 36, 37, 0.12)';
    ctx.fill();

    // Extruded vertical wall quads
    const roof = footprint.map((p) => ({ x: p.x + upX, y: p.y + upY }));
    for (let i = 0; i < footprint.length; i++) {
      const b0 = footprint[i]!;
      const b1 = footprint[(i + 1) % footprint.length]!;
      const r1 = roof[(i + 1) % footprint.length]!;
      const r0 = roof[i]!;

      // Shade walls facing downward/right slightly darker than walls facing NW
      const edgeDx = b1.x - b0.x;
      const edgeDy = b1.y - b0.y;
      const isDarkFace = edgeDx + edgeDy > 0;

      ctx.beginPath();
      ctx.moveTo(b0.x, b0.y);
      ctx.lineTo(b1.x, b1.y);
      ctx.lineTo(r1.x, r1.y);
      ctx.lineTo(r0.x, r0.y);
      ctx.closePath();
      ctx.fillStyle = isDarkFace ? fillSideDark : fillSideLight;
      ctx.fill();
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 0.65;
      ctx.stroke();
    }

    // Roof cap
    ctx.beginPath();
    roof.forEach((r, i) => {
      if (i === 0) ctx.moveTo(r.x, r.y);
      else ctx.lineTo(r.x, r.y);
    });
    ctx.closePath();
    ctx.fillStyle = fillRoof;
    ctx.fill();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 0.85;
    ctx.stroke();

    ctx.restore();
  }

  private drawMaquetteLayer(
    camWeight: number,
    surplusActive: boolean,
    loadFlash: number,
  ): void {
    const buildingAlpha = smoothstep(0.05, 0.55, camWeight);
    if (buildingAlpha <= 0.01) return;

    const ctx = this.ctx;
    const baseScale = Math.max(this.width / MAP_IMAGE_WIDTH, this.height / MAP_IMAGE_HEIGHT);
    const rotZRad = ((-16 * camWeight) * Math.PI) / 180;
    const sinZ = Math.sin(rotZRad);
    const cosZ = Math.cos(rotZRad);

    // Painter-sort back-to-front in rotated camera coordinates
    const sorted = [...this.maquetteBuildings].sort((a, b) => {
      const ca = a.corners.reduce(
        (acc, c) => ({ x: acc.x + c.x * 0.25, y: acc.y + c.y * 0.25 }),
        { x: 0, y: 0 },
      );
      const cb = b.corners.reduce(
        (acc, c) => ({ x: acc.x + c.x * 0.25, y: acc.y + c.y * 0.25 }),
        { x: 0, y: 0 },
      );
      const depthA = ca.x * sinZ + ca.y * cosZ;
      const depthB = cb.x * sinZ + cb.y * cosZ;
      return depthA - depthB;
    });

    for (const b of sorted) {
      const extrudePx = b.height * baseScale * 1.38 * camWeight;
      const upX = -sinZ * extrudePx;
      const upY = -cosZ * extrudePx;
      const shadowOffset = {
        x: extrudePx * 0.34,
        y: extrudePx * 0.24,
      };

      if (b.isHeroBistro) {
        this.drawExtrudedPolygon(
          b.corners,
          upX,
          upY,
          '#FAF7F2',
          '#E3D9D0',
          '#D3C6BC',
          '#702D3D',
          shadowOffset,
          buildingAlpha,
        );

        // Central Bistro skylight & Oxblood kitchen roof accent
        const cx = b.corners.reduce((s, c) => s + c.x, 0) * 0.25 + upX;
        const cy = b.corners.reduce((s, c) => s + c.y, 0) * 0.25 + upY;
        const inset = b.corners.map((c) => ({
          x: lerp(cx, c.x + upX, 0.56),
          y: lerp(cy, c.y + upY, 0.56),
        }));

        ctx.save();
        ctx.globalAlpha *= buildingAlpha;
        ctx.beginPath();
        inset.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.closePath();
        ctx.fillStyle = '#E8D9DC';
        ctx.fill();
        ctx.strokeStyle = 'rgba(112, 45, 61, 0.72)';
        ctx.lineWidth = 0.85;
        ctx.stroke();

        // Warm Oxblood awning badge along the street-facing SE edge (edge 2 -> 3)
        const c2 = b.corners[2]!;
        const c3 = b.corners[3]!;
        const awScale = 0.34 * camWeight * baseScale;
        ctx.beginPath();
        ctx.moveTo(c3.x + upX * 0.45, c3.y + upY * 0.45);
        ctx.lineTo(c2.x + upX * 0.45, c2.y + upY * 0.45);
        ctx.lineTo(c2.x + awScale * 5.2, c2.y + awScale * 7.8);
        ctx.lineTo(c3.x + awScale * 5.2, c3.y + awScale * 7.8);
        ctx.closePath();
        ctx.fillStyle = '#702D3D';
        ctx.fill();

        // Surplus batch beacon pulsing above Central Bistro during Act I
        if (surplusActive) {
          const pulse = (this.elapsed * 0.9) % 1;
          ctx.beginPath();
          ctx.arc(cx, cy, 4 + pulse * 14, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(112, 45, 61, ${(1 - pulse) * 0.85})`;
          ctx.lineWidth = 1.35;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
          ctx.fillStyle = '#702D3D';
          ctx.fill();
        }

        // Loading transfer ring during Act II-A
        if (loadFlash > 0 && loadFlash < 0.99) {
          const bistroGround = projectHeroMapPoint(
            ROAD_JUNCTIONS.bistro_corner![0],
            ROAD_JUNCTIONS.bistro_corner![1],
            this.width,
            this.height,
            this.anchorMode,
          );
          const packetX = lerp(cx, bistroGround.x, loadFlash);
          const packetY = lerp(cy, bistroGround.y, loadFlash);
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(bistroGround.x, bistroGround.y);
          ctx.strokeStyle = 'rgba(112, 45, 61, 0.55)';
          ctx.lineWidth = 1.2;
          ctx.setLineDash([3, 3]);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.beginPath();
          ctx.arc(packetX, packetY, 3.4, 0, Math.PI * 2);
          ctx.fillStyle = '#702D3D';
          ctx.fill();
        }
        ctx.restore();
      } else {
        this.drawExtrudedPolygon(
          b.corners,
          upX,
          upY,
          '#F6F1EA',
          '#DFD7CC',
          '#CFC5B9',
          '#B8ABA0',
          shadowOffset,
          buildingAlpha * 0.94,
        );
      }
    }
  }

  private drawZeroWasteVan3D(
    x: number,
    y: number,
    headingRad: number,
    camWeight: number,
    vanAlpha: number,
    loadFlash: number,
    isMoving: boolean,
  ): void {
    if (vanAlpha <= 0.01) return;

    const ctx = this.ctx;
    const baseScale = Math.max(this.width / MAP_IMAGE_WIDTH, this.height / MAP_IMAGE_HEIGHT);
    const u = Math.max(0.55, baseScale * 1.15);
    const L = 13.5 * u; // van length along heading
    const W = 7.4 * u;  // van width perpendicular
    const H = 9.5 * u * Math.max(0.15, camWeight);

    const cosH = Math.cos(headingRad);
    const sinH = Math.sin(headingRad);
    const toWorld = (lx: number, ly: number): Vec2 => ({
      x: x + lx * cosH - ly * sinH,
      y: y + lx * sinH + ly * cosH,
    });

    const footprint: Vec2[] = [
      toWorld(-L * 0.5, -W * 0.5),
      toWorld(L * 0.5, -W * 0.5),
      toWorld(L * 0.5, W * 0.5),
      toWorld(-L * 0.5, W * 0.5),
    ];

    const rotZRad = ((-16 * camWeight) * Math.PI) / 180;
    const upX = -Math.sin(rotZRad) * H;
    const upY = -Math.cos(rotZRad) * H;

    // Subtle warm headlight cone ahead when driving
    if (isMoving) {
      ctx.save();
      ctx.globalAlpha *= vanAlpha * 0.35;
      const frontMid = toWorld(L * 0.5, 0);
      const beamL = toWorld(L * 1.9, -W * 0.95);
      const beamR = toWorld(L * 1.9, W * 0.95);
      const grad = ctx.createLinearGradient(frontMid.x, frontMid.y, (beamL.x + beamR.x) * 0.5, (beamL.y + beamR.y) * 0.5);
      grad.addColorStop(0, 'rgba(250, 247, 242, 0.72)');
      grad.addColorStop(1, 'rgba(250, 247, 242, 0)');
      ctx.beginPath();
      ctx.moveTo(frontMid.x, frontMid.y);
      ctx.lineTo(beamL.x, beamL.y);
      ctx.lineTo(beamR.x, beamR.y);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();
    }

    this.drawExtrudedPolygon(
      footprint,
      upX,
      upY,
      '#FAF7F2',
      '#E8E0D5',
      '#D6CCC0',
      '#702D3D',
      { x: H * 0.32, y: H * 0.25 },
      vanAlpha,
    );

    // Roof architectural details: Oxblood cargo band + dark windshield + loaded dot
    ctx.save();
    ctx.globalAlpha *= vanAlpha;

    const stripeCorners: Vec2[] = [
      toWorld(-L * 0.38, -W * 0.32),
      toWorld(L * 0.14, -W * 0.32),
      toWorld(L * 0.14, W * 0.32),
      toWorld(-L * 0.38, W * 0.32),
    ].map((p) => ({ x: p.x + upX, y: p.y + upY }));

    ctx.beginPath();
    stripeCorners.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.fillStyle = loadFlash > 0.5 ? '#702D3D' : '#C4A4AA';
    ctx.fill();

    const cabCorners: Vec2[] = [
      toWorld(L * 0.22, -W * 0.38),
      toWorld(L * 0.42, -W * 0.34),
      toWorld(L * 0.42, W * 0.34),
      toWorld(L * 0.22, W * 0.38),
    ].map((p) => ({ x: p.x + upX, y: p.y + upY }));

    ctx.beginPath();
    cabCorners.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.fillStyle = '#3E3133';
    ctx.fill();

    ctx.restore();
  }

  private drawCourierMarker(
    x: number,
    y: number,
    headingRad: number,
    scale: number,
    primary: boolean,
    alpha = 1,
  ): void {
    if (alpha <= 0.01) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha *= alpha;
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

    const isIntro = this.storyMode === 'intro_3d';
    const intro = isIntro ? this.getIntroSample() : null;
    const camWeight = intro ? intro.camWeight : 0;
    const networkAlpha = isIntro ? 1 - smoothstep(0.15, 0.72, camWeight) : 1;

    const cycleFrac = isIntro
      ? intro!.roadProgress
      : Math.min(1, Math.max(0, this.routeTimer / CYCLE_DURATION_SECONDS));
    const phase = isIntro ? intro!.phase : phaseFromProgress(cycleFrac).phase;
    const activeCorridor = MAP_CORRIDORS[this.activeRouteIndex]!;
    const activePath = this.builtPaths[this.activeRouteIndex]!;

    // 1. Soft Need Zone territorial halos (fade in during zoom-out)
    if (networkAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = networkAlpha;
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
      ctx.restore();
    }

    // 3. Active Street Navigation Route
    const activeSamples = activePath.samples;
    if (activeSamples.length >= 2) {
      if (!isIntro && phase === 'surplus_logged') {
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

        // Dashed upcoming route (fades in once van departs / during zoom-out)
        const routeHintAlpha = isIntro ? smoothstep(0.02, 0.25, this.roadProgress) : 1;
        if (routeHintAlpha > 0.01 && splitIdx < activeSamples.length - 1) {
          ctx.save();
          ctx.globalAlpha = routeHintAlpha;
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
          ctx.restore();
        }

        // Solid traveled Oxblood path behind courier/van
        if (this.roadProgress > 0.005) {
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
        }

        if (phase === 'in_transit') {
          for (let w = 1; w <= 4; w++) {
            const wakeFrac = Math.max(0, this.roadProgress - w * 0.025);
            if (wakeFrac <= 0) continue;
            const wakePt = sampleRoadAtFraction(activePath, wakeFrac).sample;
            ctx.beginPath();
            ctx.arc(wakePt.x, wakePt.y, 2.6 - w * 0.4, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(196, 164, 170, ${0.75 - w * 0.15})`;
            ctx.fill();
          }

          const nodeAlpha = isIntro ? 1 - smoothstep(0.18, 0.58, camWeight) : 1;
          this.drawCourierMarker(
            courierLookup.sample.x,
            courierLookup.sample.y,
            courierLookup.sample.headingRad,
            1,
            true,
            nodeAlpha,
          );
        }

        if (phase === 'arrived') {
          const dst = activeSamples[activeSamples.length - 1]!;
          const aFrac = isIntro
            ? intro!.arrivalFrac
            : Math.min(1, (cycleFrac - 0.86) / 0.14);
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

    // 4. 3D Architectural Maquette Blocks & ZeroWaste Insulated Van (during intro camera zoom)
    if (isIntro && intro) {
      this.drawMaquetteLayer(camWeight, intro.surplusRingActive, intro.loadFlash);

      if (intro.vanVisible) {
        const vanAlpha = smoothstep(0.16, 0.65, camWeight);
        const isMoving = intro.act === 'surplus_kitchen' || intro.act === 'van_departure' || intro.act === 'zoom_out';
        this.drawZeroWasteVan3D(
          intro.vanPos.x,
          intro.vanPos.y,
          intro.vanHeadingRad,
          camWeight,
          vanAlpha,
          intro.loadFlash,
          isMoving,
        );
      }
    }
  }
}
