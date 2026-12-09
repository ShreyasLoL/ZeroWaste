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
  mapOpacity: number;
  pillOpacity: number;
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
  // Approach junction 1 block SW of Central Bistro along the printed SW->NE boulevard
  bistro_approach: [0.548, 0.334],

  // Route 1: Central Bistro -> East Arterial -> East Ridge Zone
  bistro_corner: [0.580, 0.295],
  bistro_ne_1: [0.610, 0.259],
  bistro_ne_2: [0.656, 0.205],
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
const INTRO_DURATION_SECONDS = 6.6;
const PERSPECTIVE_PX = 1100;

interface RealMapBlockSpec {
  normPoly: Array<[number, number]>;
  height: number;
  isHeroBistro?: boolean;
  hasPenthouse?: boolean;
}

interface MaquetteBuilding {
  corners: Vec2[];
  height: number;
  isHeroBistro: boolean;
  hasPenthouse: boolean;
}

/**
 * Exact city block interiors extracted from hero-city-map-2400.webp (CW in screen coords),
 * inset cleanly inside the printed road outlines so every 3D volume sits inside its curbline.
 */
const REAL_MAP_BLOCKS: RealMapBlockSpec[] = [
  // 0: Central Bistro Kitchen (corner at bistro_corner 0.580, 0.295)
  {
    normPoly: [[0.5703, 0.2664], [0.5798, 0.2911], [0.5739, 0.2989], [0.5644, 0.2742]],
    height: 24,
    isHeroBistro: true,
  },
  // 1: Large block directly across the intersection (SE side)
  {
    normPoly: [[0.583, 0.302], [0.5929, 0.3299], [0.5779, 0.3468], [0.568, 0.3195]],
    height: 22,
    hasPenthouse: true,
  },
  // 2: Block immediately SW of Central Bistro along approach street
  {
    normPoly: [[0.5598, 0.2789], [0.5694, 0.3036], [0.5631, 0.3114], [0.554, 0.2867]],
    height: 17,
  },
  // 3: Block diagonally NE across cross-street from Central Bistro
  {
    normPoly: [[0.6055, 0.2629], [0.5872, 0.285], [0.5832, 0.2765], [0.6019, 0.2538]],
    height: 21,
    hasPenthouse: true,
  },
  // 4: Block N-NE behind #3
  {
    normPoly: [[0.5964, 0.2496], [0.5806, 0.2684], [0.5762, 0.2594], [0.5868, 0.2457]],
    height: 16,
  },
  // 5: Mid-approach block (NW side of boulevard)
  {
    normPoly: [[0.5424, 0.2993], [0.5497, 0.2916], [0.5589, 0.3169], [0.5515, 0.3247]],
    height: 19,
  },
  // 6: Corner triangle N of Bistro
  {
    normPoly: [[0.5645, 0.2295], [0.5813, 0.2412], [0.5725, 0.2509]],
    height: 14,
  },
  // 7: Landmark civic block SE along departure corridor
  {
    normPoly: [[0.6093, 0.2739], [0.6294, 0.3284], [0.6115, 0.3505], [0.5906, 0.2966]],
    height: 28,
    hasPenthouse: true,
  },
  // 8: NW rear residential block
  {
    normPoly: [[0.5511, 0.2395], [0.5577, 0.2317], [0.5672, 0.2571], [0.5606, 0.2642]],
    height: 18,
  },
  // 9: Farther NW rear block
  {
    normPoly: [[0.5407, 0.2514], [0.5469, 0.2443], [0.5564, 0.2696], [0.5498, 0.2761]],
    height: 15,
  },
  // 10: Long SE approach block
  {
    normPoly: [[0.5631, 0.3283], [0.5843, 0.3822], [0.5763, 0.392], [0.5561, 0.3368]],
    height: 20,
    hasPenthouse: true,
  },
  // 11: South lower terrace block
  {
    normPoly: [[0.5966, 0.3385], [0.6047, 0.3613], [0.59, 0.3788], [0.5816, 0.3567]],
    height: 17,
  },
  // 12: North upper block
  {
    normPoly: [[0.5643, 0.224], [0.5833, 0.2012], [0.5925, 0.2266], [0.583, 0.2376]],
    height: 23,
    hasPenthouse: true,
  },
  // 13: Approach SW block
  {
    normPoly: [[0.5369, 0.3056], [0.5464, 0.3309], [0.5398, 0.3387], [0.531, 0.314]],
    height: 15,
  },
  // 14: West flanking block
  {
    normPoly: [[0.5295, 0.2647], [0.5364, 0.2569], [0.546, 0.2815], [0.5386, 0.29]],
    height: 14,
  },
  // 15: SE approach curb block
  {
    normPoly: [[0.5436, 0.3481], [0.5502, 0.341], [0.5593, 0.367], [0.5527, 0.3741]],
    height: 16,
  },
  // 16: East departure flank block
  {
    normPoly: [[0.6155, 0.2643], [0.6203, 0.2584], [0.6445, 0.2733], [0.6265, 0.2941]],
    height: 19,
  },
  // 17: South-West corner triangle
  {
    normPoly: [[0.5531, 0.3803], [0.5612, 0.3712], [0.5689, 0.3919]],
    height: 13,
  },
];

function buildMaquetteBuildings(
  width: number,
  height: number,
  anchorMode: MapAnchorMode,
): MaquetteBuilding[] {
  return REAL_MAP_BLOCKS.map((spec) => ({
    corners: spec.normPoly.map(([nx, ny]) =>
      projectHeroMapPoint(nx, ny, width, height, anchorMode),
    ),
    height: spec.height,
    isHeroBistro: Boolean(spec.isHeroBistro),
    hasPenthouse: Boolean(spec.hasPenthouse),
  }));
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface Projected3D {
  x: number;
  y: number;
  depth: number;
  scaleFactor: number;
}

interface ActiveCameraParams {
  camWeight: number;
  zoom: number;
  rotXRad: number;
  rotZRad: number;
  focusX: number;
  focusY: number;
  targetX: number;
  targetY: number;
  originX: number;
  originY: number;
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

function easeInOutQuart(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(0.0001, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * C1-smooth trapezoidal velocity profile for one continuous drive across Acts II-B -> IV:
 * smooth launch, steady cruise speed through the camera pull-out, and soft arrival deceleration.
 */
function smoothDriveProgress(u: number): number {
  const x = clamp01(u);
  const a = 0.16;
  const b = 0.1;
  const v = 1 / (1 - 0.5 * (a + b));
  if (x <= a) return (v * x * x) / (2 * a);
  if (x <= 1 - b) return v * (a * 0.5 + (x - a));
  const r = 1 - x;
  return 1 - (v * r * r) / (2 * b);
}

interface IntroStateSample {
  act: HeroStoryAct;
  stepLabel?: string;
  phase: DispatchPhase;
  phaseLabel: string;
  remainingKmLabel: string;
  camWeight: number;
  mapOpacity: number;
  pillOpacity: number;
  setupTime: number;
  vanPos: Vec2;
  vanHeadingRad: number;
  vanVisible: boolean;
  vanBraking: boolean;
  vanMoving: boolean;
  loadFlash: number;
  surplusRingActive: boolean;
  roadProgress: number;
  focusPt: Vec2;
  arrivalFrac: number;
}

export interface HeroMapEngineOptions {
  anchorMode?: MapAnchorMode;
  reducedMotion?: boolean;
  theme?: 'light' | 'dark';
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
  private theme: 'light' | 'dark';
  private onDispatchChange?: (snapshot: DispatchStateSnapshot) => void;
  private onCameraChange?: (frame: HeroCameraFrame) => void;

  private builtPaths: BuiltRoadPath[] = [];
  private introApproachPath: BuiltRoadPath = buildRoundedRoadPath([]);
  private maquetteBuildings: MaquetteBuilding[] = [];
  private rafId: number | null = null;
  private lastTs = 0;
  private elapsed = 0;
  private paused = false;
  private completed = false;

  private storyMode: 'intro_3d' | 'network_2d';
  private introTimer = 0;
  private activeRouteIndex = 0;
  private routeTimer = 2.4;
  private roadProgress = 0.22;
  private ambientFractions = [0.22, 0.58, 0.14, 0.72];
  private lastEmitTs = 0;
  private lastEmittedKey = '';
  private lastFrameSig = '';

  constructor(canvas: HTMLCanvasElement, options: HeroMapEngineOptions = {}) {
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) {
      throw new Error('Canvas 2D unavailable.');
    }
    this.canvas = canvas;
    this.ctx = ctx;
    this.anchorMode = options.anchorMode ?? 'right';
    this.reducedMotion = Boolean(options.reducedMotion);
    this.theme = options.theme ?? 'light';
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

  public setTheme(theme: 'light' | 'dark'): void {
    if (this.theme === theme) return;
    this.theme = theme;
    this.render();
  }

  private getPalette() {
    if (this.theme === 'dark') {
      return {
        surface: '#1F1819',
        ink: '#F3ECE4',
        oxblood: '#D9798C',
        oxbloodRgba: (a: number) => `rgba(217, 121, 140, ${a})`,
        roseRgba: (a: number) => `rgba(158, 104, 115, ${a})`,
        roseWashRgba: (a: number) => `rgba(56, 34, 39, ${a})`,
        successRgba: (a: number) => `rgba(122, 211, 155, ${a})`,
        shadowSoft: 'rgba(10, 7, 8, 0.34)',
        shadowVan: 'rgba(10, 7, 8, 0.45)',
        cornice: 'rgba(158, 104, 115, 0.36)',
        parapetDefault: 'rgba(158, 104, 115, 0.42)',
        bistroWindowUpper: 'rgba(244, 223, 192, 0.94)',
        bistroWindowGround: 'rgba(248, 228, 196, 1.0)',
        bistroRim: '#F2B8C4',
        sidewalkSpillStart: 'rgba(248, 226, 188, 0.28)',
        sidewalkSpillEnd: 'rgba(248, 226, 188, 0)',
        bistroSpotlightInner: 'rgba(255, 208, 132, 0.34)',
        bistroSpotlightMid: 'rgba(217, 121, 140, 0.16)',
        billboardBg: 'rgba(28, 20, 22, 0.96)',
        billboardBorder: '#D9798C',
        billboardText: '#F5EFE8',
        billboardSub: '#E7B0BC',
        billboardSubPicked: '#7AD39B',
        billboardGlow: 'rgba(255, 204, 122, 0.42)',
        billboardPost: '#8C747A',
        otherWindowUpper: 'rgba(194, 179, 181, 0.05)',
        otherWindowGround: 'rgba(194, 179, 181, 0.03)',
        penthouse: {
          roof: '#342A2C',
          wallLight: '#2C2325',
          wallMid: '#241C1E',
          wallDark: '#1C1517',
          stroke: 'rgba(158, 104, 115, 0.55)',
        },
        bistro: {
          roof: '#3B2B2F',
          wallLight: '#332428',
          wallMid: '#2B1E21',
          wallDark: '#22171A',
          stroke: '#D9798C',
          parapet: 'rgba(217, 121, 140, 0.52)',
          skylightFill: '#492C33',
          skylightStroke: 'rgba(217, 121, 140, 0.85)',
          awningFill: '#D9798C',
          awningStroke: '#1F1819',
        },
        cityBlock: {
          roof: '#2E2527',
          wallLight: '#281F21',
          wallMid: '#21191B',
          wallDark: '#1A1315',
          stroke: 'rgba(158, 104, 115, 0.45)',
        },
        crate: {
          roof: '#E08A9C',
          wallLight: '#D9798C',
          wallMid: '#B85D70',
          wallDark: '#924455',
          stroke: '#1F1819',
        },
        van: {
          chassis: { roof: '#211A1B', light: '#2A2123', mid: '#211A1B', dark: '#171112', stroke: '#120D0E' },
          wheelTire: '#120D0E',
          wheelRim: '#9E8D90',
          cargo: { roof: '#3A2E31', light: '#33282A', mid: '#2A2022', dark: '#21181A', stroke: '#D9798C' },
          chill: { roof: '#3A2E31', light: '#312628', mid: '#281E20', dark: '#1E1618', stroke: '#D9798C' },
          chillActive: '#D9798C',
          chillIdle: '#9E6873',
          cab: { roof: '#3A2E31', light: '#33282A', mid: '#291F21', dark: '#201719', stroke: '#D9798C' },
          livery: '#D9798C',
          seam: 'rgba(243, 236, 228, 0.35)',
          tailBrake: '#FF6B7D',
          tailIdle: '#C94D5C',
          windshield: '#191314',
          windshieldSheen: 'rgba(243, 236, 228, 0.24)',
          sideWindow: '#211A1B',
          headlampMoving: '#FFF6D8',
          headlampIdle: '#DFD2BD',
        },
      };
    }

    return {
      surface: '#FAF7F2',
      ink: '#2C2425',
      oxblood: '#702D3D',
      oxbloodRgba: (a: number) => `rgba(112, 45, 61, ${a})`,
      roseRgba: (a: number) => `rgba(196, 164, 170, ${a})`,
      roseWashRgba: (a: number) => `rgba(232, 217, 220, ${a})`,
      successRgba: (a: number) => `rgba(32, 86, 56, ${a})`,
      shadowSoft: 'rgba(44, 36, 37, 0.13)',
      shadowVan: 'rgba(44, 36, 37, 0.28)',
      cornice: 'rgba(130, 114, 108, 0.35)',
      parapetDefault: 'rgba(184, 171, 160, 0.55)',
      bistroWindowUpper: 'rgba(255, 220, 145, 0.90)',
      bistroWindowGround: 'rgba(255, 208, 120, 0.96)',
      bistroRim: '#702D3D',
      sidewalkSpillStart: 'rgba(255, 214, 140, 0.16)',
      sidewalkSpillEnd: 'rgba(255, 214, 140, 0)',
      bistroSpotlightInner: 'rgba(255, 198, 110, 0.24)',
      bistroSpotlightMid: 'rgba(112, 45, 61, 0.11)',
      billboardBg: 'rgba(250, 247, 242, 0.96)',
      billboardBorder: '#702D3D',
      billboardText: '#2C2425',
      billboardSub: '#702D3D',
      billboardSubPicked: '#205638',
      billboardGlow: 'rgba(245, 196, 112, 0.32)',
      billboardPost: '#5A4A4D',
      otherWindowUpper: 'rgba(92, 78, 76, 0.16)',
      otherWindowGround: 'rgba(92, 78, 76, 0.12)',
      penthouse: {
        roof: '#FAF7F2',
        wallLight: '#EAE2D8',
        wallMid: '#DAD0C4',
        wallDark: '#C4B9AC',
        stroke: 'rgba(160, 146, 138, 0.7)',
      },
      bistro: {
        roof: '#FAF7F2',
        wallLight: '#F3ECE3',
        wallMid: '#E3D8CD',
        wallDark: '#CFC3B7',
        stroke: '#702D3D',
        parapet: 'rgba(112, 45, 61, 0.45)',
        skylightFill: '#E8D9DC',
        skylightStroke: 'rgba(112, 45, 61, 0.8)',
        awningFill: '#702D3D',
        awningStroke: '#FAF7F2',
      },
      cityBlock: {
        roof: '#F7F2EB',
        wallLight: '#EFE8DF',
        wallMid: '#DFD6CA',
        wallDark: '#C8BEB2',
        stroke: '#B2A59A',
      },
      crate: {
        roof: '#8D3A4D',
        wallLight: '#702D3D',
        wallMid: '#5D2331',
        wallDark: '#4B1B27',
        stroke: '#FAF7F2',
      },
      van: {
        chassis: { roof: '#3B3032', light: '#493C3E', mid: '#3B3032', dark: '#2A2123', stroke: '#261E20' },
        wheelTire: '#241C1E',
        wheelRim: '#D2C8BE',
        cargo: { roof: '#FAF7F2', light: '#F4EFE8', mid: '#E7DFD5', dark: '#D4C9BD', stroke: '#702D3D' },
        chill: { roof: '#FAF7F2', light: '#E9E1D7', mid: '#D8CFC4', dark: '#C4B9AD', stroke: '#702D3D' },
        chillActive: '#702D3D',
        chillIdle: '#C4A4AA',
        cab: { roof: '#FAF7F2', light: '#F3EDE6', mid: '#E4DCD1', dark: '#D1C6B9', stroke: '#702D3D' },
        livery: '#702D3D',
        seam: 'rgba(44, 36, 37, 0.5)',
        tailBrake: '#E1394D',
        tailIdle: '#8C2534',
        windshield: '#2F2628',
        windshieldSheen: 'rgba(250, 247, 242, 0.24)',
        sideWindow: '#382D2F',
        headlampMoving: '#FFF8E2',
        headlampIdle: '#EFE6D5',
      },
    };
  }

  public setReducedMotion(reduced: boolean): void {
    if (this.reducedMotion === reduced) return;
    this.reducedMotion = reduced;
    if (reduced && this.storyMode === 'intro_3d') {
      this.storyMode = 'network_2d';
      this.roadProgress = 0.28;
      this.completed = true;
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
    this.completed = false;
    this.lastFrameSig = '';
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
    this.completed = false;
    this.emitCameraFrame();
    this.emitDispatchState(true);
    this.render();
    if (!this.paused && !this.reducedMotion && this.rafId === null) {
      this.lastTs = performance.now();
      this.loop(this.lastTs);
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused && !this.completed && this.rafId === null) {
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
    if (!this.paused && !this.completed && this.rafId === null) {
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

  private getCameraParams(intro: IntroStateSample | null): ActiveCameraParams {
    const originX = this.anchorMode === 'right' ? this.width * 0.72 : this.width * 0.5;
    const originY = this.anchorMode === 'right' ? this.height * 0.46 : this.height * 0.5;

    if (!intro || intro.camWeight < 0.002) {
      return {
        camWeight: 0,
        zoom: 1,
        rotXRad: 0,
        rotZRad: 0,
        focusX: 0,
        focusY: 0,
        targetX: 0,
        targetY: 0,
        originX,
        originY,
      };
    }

    const w = intro.camWeight;
    const maxZoom = this.anchorMode === 'right' ? 3.15 : 2.45;
    const zoom = lerp(1, maxZoom, w);
    const rotXDeg = 52 * w;
    const rotZDeg = -18 * w;
    const targetX = lerp(intro.focusPt.x, originX, w);
    const targetY = lerp(intro.focusPt.y, originY, w);

    return {
      camWeight: w,
      zoom,
      rotXRad: (rotXDeg * Math.PI) / 180,
      rotZRad: (rotZDeg * Math.PI) / 180,
      focusX: intro.focusPt.x,
      focusY: intro.focusPt.y,
      targetX,
      targetY,
      originX,
      originY,
    };
  }

  /**
   * Matches CSS `perspective: 1100px; perspective-origin: originX originY` and
   * `translate3d(targetX, targetY, 0) rotateX(rotX) rotateZ(rotZ) scale(zoom) translate3d(-focusX, -focusY, 0)`
   * so all Canvas 2D vectors & 3D buildings align pixel-for-pixel with the tilted map `<picture>`.
   */
  private project3D(wx: number, wy: number, wz: number, cam: ActiveCameraParams): Projected3D {
    if (cam.camWeight < 0.002) {
      return { x: wx, y: wy, depth: 0, scaleFactor: 1 };
    }

    const x1 = wx - cam.focusX;
    const y1 = wy - cam.focusY;
    const z1 = wz;

    const x2 = x1 * cam.zoom;
    const y2 = y1 * cam.zoom;
    const z2 = z1 * cam.zoom;

    const cosZ = Math.cos(cam.rotZRad);
    const sinZ = Math.sin(cam.rotZRad);
    const x3 = x2 * cosZ - y2 * sinZ;
    const y3 = x2 * sinZ + y2 * cosZ;
    const z3 = z2;

    const cosX = Math.cos(cam.rotXRad);
    const sinX = Math.sin(cam.rotXRad);
    const x4 = x3;
    const y4 = y3 * cosX - z3 * sinX;
    const z4 = y3 * sinX + z3 * cosX;

    const x5 = x4 + cam.targetX;
    const y5 = y4 + cam.targetY;
    const z5 = z4;

    const denom = Math.max(0.18, 1 - z5 / PERSPECTIVE_PX);
    return {
      x: cam.originX + (x5 - cam.originX) / denom,
      y: cam.originY + (y5 - cam.originY) / denom,
      depth: z5,
      scaleFactor: cam.zoom / denom,
    };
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
    const mapOpacity = easeOutCubic(clamp01((t - 0.08) / 0.50));
    const pillOpacity = easeOutCubic(clamp01((t - 0.45) / 0.35));

    if (t < 0.55) {
      // Act 0: Empty right canvas -> map fades in & 3D buildings extrude upward briskly
      const startSample = sampleRoadAtFraction(this.introApproachPath, 0).sample;
      return {
        act: 'surplus_kitchen',
        stepLabel: '1/3 · Restaurant surplus',
        phase: 'surplus_logged',
        phaseLabel: 'Central Bistro · 45 unserved meals logged',
        remainingKmLabel: `${corridor.totalKm.toFixed(1)} km route`,
        camWeight: 1,
        mapOpacity,
        pillOpacity,
        setupTime: t,
        vanPos: { x: startSample.x, y: startSample.y },
        vanHeadingRad: startSample.headingRad,
        vanVisible: false,
        vanBraking: false,
        vanMoving: false,
        loadFlash: 0,
        surplusRingActive: t >= 0.30,
        roadProgress: 0,
        focusPt: bistroPt,
        arrivalFrac: 0,
      };
    }

    if (t < 1.30) {
      // Act I: Close-up on illuminated Central Bistro; van glides up and brakes at the bay
      const driveT = clamp01((t - 0.55) / 0.75);
      const approachFrac = easeOutCubic(driveT);
      const vanSample = sampleRoadAtFraction(this.introApproachPath, approachFrac).sample;
      return {
        act: 'surplus_kitchen',
        stepLabel: '1/3 · Restaurant surplus',
        phase: 'surplus_logged',
        phaseLabel: 'Central Bistro · 45 unserved meals logged',
        remainingKmLabel: `${corridor.totalKm.toFixed(1)} km route`,
        camWeight: 1,
        mapOpacity,
        pillOpacity,
        setupTime: t,
        vanPos: { x: vanSample.x, y: vanSample.y },
        vanHeadingRad: vanSample.headingRad,
        vanVisible: true,
        vanBraking: t >= 1.05,
        vanMoving: t < 1.27,
        loadFlash: 0,
        surplusRingActive: true,
        roadProgress: 0,
        focusPt: bistroPt,
        arrivalFrac: 0,
      };
    }

    if (t < 1.75) {
      // Act II-A: Fast loading handoff of 3 surplus crates into ZeroWaste van
      const pickupFrac = clamp01((t - 1.30) / 0.45);
      return {
        act: 'van_pickup',
        stepLabel: '2/3 · ZeroWaste pickup',
        phase: 'surplus_logged',
        phaseLabel: 'ZeroWaste van loading insulated crates',
        remainingKmLabel: `${corridor.totalKm.toFixed(1)} km route`,
        camWeight: 1,
        mapOpacity,
        pillOpacity,
        setupTime: t,
        vanPos: bistroPt,
        vanHeadingRad: routeStartSample.headingRad,
        vanVisible: true,
        vanBraking: false,
        vanMoving: false,
        loadFlash: smoothstep(0.05, 0.92, pickupFrac),
        surplusRingActive: false,
        roadProgress: 0,
        focusPt: bistroPt,
        arrivalFrac: 0,
      };
    }

    const driveProgress = smoothDriveProgress((t - 1.75) / 3.60);

    if (t < 2.55) {
      // Act II-B: Van accelerates away along the street and exits the tight 3D shot
      const roadProg = driveProgress;
      const vanSample = sampleRoadAtFraction(activePath, roadProg).sample;
      const remKm = Math.max(0, corridor.totalKm * (1 - roadProg));
      return {
        act: 'van_departure',
        stepLabel: '2/3 · ZeroWaste pickup',
        phase: 'in_transit',
        phaseLabel: 'ZeroWaste van departing for East Ridge Zone',
        remainingKmLabel: `${remKm.toFixed(1)} km left`,
        camWeight: 1,
        mapOpacity,
        pillOpacity,
        setupTime: t,
        vanPos: { x: vanSample.x, y: vanSample.y },
        vanHeadingRad: vanSample.headingRad,
        vanVisible: true,
        vanBraking: false,
        vanMoving: true,
        loadFlash: 1,
        surplusRingActive: false,
        roadProgress: roadProg,
        // Subtle 16% follow drift so the van physically drives ahead toward edge of 3D shot
        focusPt: {
          x: lerp(bistroPt.x, vanSample.x, 0.16),
          y: lerp(bistroPt.y, vanSample.y, 0.16),
        },
        arrivalFrac: 0,
      };
    }

    if (t < 3.85) {
      // Act III: Fast, fluid 1.3s camera pull-out while vehicle maintains steady cruise speed
      const pullFrac = clamp01((t - 2.55) / 1.30);
      const camWeight = 1 - easeInOutQuart(pullFrac);
      const roadProg = driveProgress;
      const vanSample = sampleRoadAtFraction(activePath, roadProg).sample;
      const departAnchor = sampleRoadAtFraction(
        activePath,
        smoothDriveProgress((2.55 - 1.75) / 3.60),
      ).sample;
      const remKm = Math.max(0, corridor.totalKm * (1 - roadProg));
      const focusStartX = lerp(bistroPt.x, departAnchor.x, 0.16);
      const focusStartY = lerp(bistroPt.y, departAnchor.y, 0.16);
      return {
        act: 'zoom_out',
        stepLabel: '3/3 · Reaching need zone',
        phase: 'in_transit',
        phaseLabel: 'Heading toward East Ridge need zone',
        remainingKmLabel: `${remKm.toFixed(1)} km left`,
        camWeight,
        mapOpacity,
        pillOpacity,
        setupTime: t,
        vanPos: { x: vanSample.x, y: vanSample.y },
        vanHeadingRad: vanSample.headingRad,
        vanVisible: true,
        vanBraking: false,
        vanMoving: true,
        loadFlash: 1,
        surplusRingActive: false,
        roadProgress: roadProg,
        focusPt: {
          x: lerp(focusStartX, vanSample.x, smoothstep(0, 0.85, pullFrac)),
          y: lerp(focusStartY, vanSample.y, smoothstep(0, 0.85, pullFrac)),
        },
        arrivalFrac: 0,
      };
    }

    // Act IV: Continuous cruise straight into Forest Green arrival in flat 2D city view
    const roadProg = t < 5.35 ? driveProgress : 1;
    const arriveSample = sampleRoadAtFraction(activePath, roadProg).sample;
    const isArrived = t >= 5.35;
    const remKm = Math.max(0, corridor.totalKm * (1 - roadProg));
    return {
      act: 'arrived_2d',
      stepLabel: isArrived ? '3/3 · Delivered to need zone' : '3/3 · Reaching need zone',
      phase: isArrived ? 'arrived' : 'in_transit',
      phaseLabel: isArrived
        ? 'Delivered to East Ridge Community Kitchen'
        : 'Reaching East Ridge need zone',
      remainingKmLabel: isArrived ? '0.0 km · Delivered' : `${remKm.toFixed(1)} km left`,
      camWeight: 0,
      mapOpacity,
      pillOpacity,
      setupTime: t,
      vanPos: { x: arriveSample.x, y: arriveSample.y },
      vanHeadingRad: arriveSample.headingRad,
      vanVisible: false,
      vanBraking: false,
      vanMoving: !isArrived,
      loadFlash: 1,
      surplusRingActive: false,
      roadProgress: roadProg,
      focusPt: { x: arriveSample.x, y: arriveSample.y },
      arrivalFrac: isArrived ? clamp01((t - 5.35) / 1.15) : 0,
    };
  }

  private emitCameraFrame(): void {
    if (!this.onCameraChange) return;

    if (this.storyMode === 'network_2d' || this.builtPaths.length === 0) {
      const sig = 'identity:1:1';
      if (this.lastFrameSig !== sig) {
        this.lastFrameSig = sig;
        this.onCameraChange({
          cssTransform: '',
          tiltFactor: 0,
          pinsOpacity: 1,
          mapOpacity: 1,
          pillOpacity: 1,
          isIdentity: true,
        });
      }
      return;
    }

    const intro = this.getIntroSample();
    const cam = this.getCameraParams(intro);
    if (cam.camWeight < 0.002) {
      const sig = `identity:${intro.mapOpacity.toFixed(3)}:${intro.pillOpacity.toFixed(3)}`;
      if (this.lastFrameSig !== sig) {
        this.lastFrameSig = sig;
        this.onCameraChange({
          cssTransform: '',
          tiltFactor: 0,
          pinsOpacity: 1,
          mapOpacity: intro.mapOpacity,
          pillOpacity: intro.pillOpacity,
          isIdentity: true,
        });
      }
      return;
    }

    this.lastFrameSig = '';
    const rotXDeg = (cam.rotXRad * 180) / Math.PI;
    const rotZDeg = (cam.rotZRad * 180) / Math.PI;
    const cssTransform = `translate3d(${cam.targetX.toFixed(2)}px, ${cam.targetY.toFixed(2)}px, 0) rotateX(${rotXDeg.toFixed(2)}deg) rotateZ(${rotZDeg.toFixed(2)}deg) scale(${cam.zoom.toFixed(4)}) translate3d(${(-cam.focusX).toFixed(2)}px, ${(-cam.focusY).toFixed(2)}px, 0)`;

    this.onCameraChange({
      cssTransform,
      tiltFactor: cam.camWeight,
      pinsOpacity: clamp01((0.35 - cam.camWeight) / 0.35),
      mapOpacity: intro.mapOpacity,
      pillOpacity: intro.pillOpacity,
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
    if (this.paused || this.completed) {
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
        this.introTimer = INTRO_DURATION_SECONDS;
        this.roadProgress = 1;
        this.completed = true;
        this.emitCameraFrame();
        this.emitDispatchState(true);
        this.render();
        this.rafId = null;
        return;
      }
      this.roadProgress = this.getIntroSample().roadProgress;
      this.emitCameraFrame();
      this.emitDispatchState(false);
      this.render();
      this.rafId = requestAnimationFrame(this.loop);
      return;
    }

    this.routeTimer += dt;
    if (this.routeTimer >= CYCLE_DURATION_SECONDS) {
      this.routeTimer = CYCLE_DURATION_SECONDS;
      this.roadProgress = 1;
      this.completed = true;
      this.emitDispatchState(true);
      this.render();
      this.rafId = null;
      return;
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

  private drawBuildingVolume(
    corners: Vec2[],
    zBottom: number,
    zTop: number,
    cam: ActiveCameraParams,
    palette: {
      roof: string;
      wallLight: string;
      wallMid: string;
      wallDark: string;
      stroke: string;
      parapet?: string;
    },
    options: {
      alpha: number;
      isHeroBistro?: boolean;
      hasPenthouse?: boolean;
      showShadow?: boolean;
      shadowShift?: Vec2;
    },
  ): void {
    const ctx = this.ctx;
    if (corners.length < 3 || options.alpha <= 0.01) return;

    const basePts = corners.map((c) => this.project3D(c.x, c.y, zBottom, cam));
    const roofPts = corners.map((c) => this.project3D(c.x, c.y, zTop, cam));

    ctx.save();
    ctx.globalAlpha *= options.alpha;

    const themePal = this.getPalette();

    // 1. Soft architectural ground cast shadow (projected on z=0)
    if (options.showShadow && options.shadowShift) {
      const shPts = corners.map((c) =>
        this.project3D(c.x + options.shadowShift!.x, c.y + options.shadowShift!.y, 0, cam),
      );
      ctx.beginPath();
      shPts.forEach((p, i) => {
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
      ctx.fillStyle = themePal.shadowSoft;
      ctx.fill();
    }

    // 2. Visible vertical walls with CW screen-space backface culling & sun shading
    const sunX = -0.72;
    const sunY = -0.69;
    const heightSpan = zTop - zBottom;

    for (let i = 0; i < corners.length; i++) {
      const nextIdx = (i + 1) % corners.length;
      const b0 = basePts[i]!;
      const b1 = basePts[nextIdx]!;
      const r1 = roofPts[nextIdx]!;
      const r0 = roofPts[i]!;

      // Screen-space winding test: CW base footprint -> wallCross > 0 means camera-facing
      const wallCross =
        (b1.x - b0.x) * (r0.y - b0.y) - (b1.y - b0.y) * (r0.x - b0.x);
      if (wallCross <= 0) continue;

      const w0 = corners[i]!;
      const w1 = corners[nextIdx]!;
      const edx = w1.x - w0.x;
      const edy = w1.y - w0.y;
      const elen = Math.max(0.001, Math.hypot(edx, edy));
      // Outward normal for CW world polygon is (edy, -edx)
      const onx = edy / elen;
      const ony = -edx / elen;
      const sunDot = onx * sunX + ony * sunY;

      const wallColor =
        sunDot > 0.2
          ? palette.wallLight
          : sunDot > -0.25
            ? palette.wallMid
            : palette.wallDark;

      ctx.beginPath();
      ctx.moveTo(b0.x, b0.y);
      ctx.lineTo(b1.x, b1.y);
      ctx.lineTo(r1.x, r1.y);
      ctx.lineTo(r0.x, r0.y);
      ctx.closePath();
      ctx.fillStyle = wallColor;
      ctx.fill();
      ctx.strokeStyle = palette.stroke;
      ctx.lineWidth = 0.7;
      ctx.stroke();

      // Subtle architectural facade articulation when extruded meaningfully
      if (heightSpan > 6) {
        // Horizontal floor cornice line at mid-height
        const m0 = { x: lerp(b0.x, r0.x, 0.52), y: lerp(b0.y, r0.y, 0.52) };
        const m1 = { x: lerp(b1.x, r1.x, 0.52), y: lerp(b1.y, r1.y, 0.52) };
        ctx.beginPath();
        ctx.moveTo(m0.x, m0.y);
        ctx.lineTo(m1.x, m1.y);
        ctx.strokeStyle = themePal.cornice;
        ctx.lineWidth = 0.55;
        ctx.stroke();

        // Recessed window bays (3 bays across wall width)
        const screenWallLen = Math.hypot(b1.x - b0.x, b1.y - b0.y);
        const bayCount = screenWallLen > 42 ? 3 : screenWallLen > 24 ? 2 : 0;
        for (let bIdx = 0; bIdx < bayCount; bIdx++) {
          const u0 = 0.16 + (bIdx / bayCount) * 0.68;
          const u1 = u0 + (0.68 / bayCount) * 0.58;

          // Upper story window
          this.drawWallWindowQuad(
            b0, b1, r0, r1, u0, u1, 0.59, 0.80,
            options.isHeroBistro ? themePal.bistroWindowUpper : themePal.otherWindowUpper,
          );
          // Ground floor facade (warm illuminated storefront for Central Bistro)
          this.drawWallWindowQuad(
            b0, b1, r0, r1, u0, u1, 0.14, 0.42,
            options.isHeroBistro ? themePal.bistroWindowGround : themePal.otherWindowGround,
          );
        }
      }
    }

    // 3. Roof slab
    ctx.beginPath();
    roofPts.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.fillStyle = palette.roof;
    ctx.fill();
    ctx.strokeStyle = palette.stroke;
    ctx.lineWidth = 0.9;
    ctx.stroke();

    // Recessed roof parapet rim
    const rCx = roofPts.reduce((s, p) => s + p.x, 0) / roofPts.length;
    const rCy = roofPts.reduce((s, p) => s + p.y, 0) / roofPts.length;
    ctx.beginPath();
    roofPts.forEach((p, i) => {
      const ix = lerp(rCx, p.x, 0.86);
      const iy = lerp(rCy, p.y, 0.86);
      if (i === 0) ctx.moveTo(ix, iy);
      else ctx.lineTo(ix, iy);
    });
    ctx.closePath();
    ctx.strokeStyle = palette.parapet ?? themePal.parapetDefault;
    ctx.lineWidth = 0.7;
    ctx.stroke();

    // Optional architectural penthouse setback on taller blocks
    if (options.hasPenthouse && heightSpan > 8) {
      const wCx = corners.reduce((s, c) => s + c.x, 0) / corners.length;
      const wCy = corners.reduce((s, c) => s + c.y, 0) / corners.length;
      const pentCorners = corners.map((c) => ({
        x: lerp(wCx, c.x, 0.48),
        y: lerp(wCy, c.y, 0.48),
      }));
      this.drawBuildingVolume(
        pentCorners,
        zTop,
        zTop + heightSpan * 0.24,
        cam,
        themePal.penthouse,
        { alpha: 1, showShadow: false },
      );
    }

    ctx.restore();
  }

  private drawWallWindowQuad(
    b0: Projected3D,
    b1: Projected3D,
    r0: Projected3D,
    r1: Projected3D,
    u0: number,
    u1: number,
    v0: number,
    v1: number,
    fill: string,
  ): void {
    const ctx = this.ctx;
    const interp = (u: number, v: number): Vec2 => {
      const bx = lerp(b0.x, b1.x, u);
      const by = lerp(b0.y, b1.y, u);
      const rx = lerp(r0.x, r1.x, u);
      const ry = lerp(r0.y, r1.y, u);
      return { x: lerp(bx, rx, v), y: lerp(by, ry, v) };
    };
    const q0 = interp(u0, v0);
    const q1 = interp(u1, v0);
    const q2 = interp(u1, v1);
    const q3 = interp(u0, v1);
    ctx.beginPath();
    ctx.moveTo(q0.x, q0.y);
    ctx.lineTo(q1.x, q1.y);
    ctx.lineTo(q2.x, q2.y);
    ctx.lineTo(q3.x, q3.y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  private drawHeroBistroAccents(
    bistro: MaquetteBuilding,
    zTop: number,
    cam: ActiveCameraParams,
    alpha: number,
    surplusActive: boolean,
    loadFlash: number,
    vanPos: Vec2,
  ): void {
    const ctx = this.ctx;
    if (alpha <= 0.01) return;

    const wCx = bistro.corners.reduce((s, c) => s + c.x, 0) / bistro.corners.length;
    const wCy = bistro.corners.reduce((s, c) => s + c.y, 0) / bistro.corners.length;

    const themePal = this.getPalette();
    ctx.save();
    ctx.globalAlpha *= alpha;

    // 1. Rose Wash architectural skylight & Oxblood terrace trim on Bistro roof
    const skylightPts = bistro.corners.map((c) =>
      this.project3D(lerp(wCx, c.x, 0.52), lerp(wCy, c.y, 0.52), zTop + 0.5, cam),
    );
    ctx.beginPath();
    skylightPts.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.fillStyle = themePal.bistro.skylightFill;
    ctx.fill();
    ctx.strokeStyle = themePal.bistro.skylightStroke;
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // 2. Crisp 3D Oxblood storefront awning along the street-facing SE edge (c1 -> c2)
    const c1 = bistro.corners[1]!;
    const c2 = bistro.corners[2]!;
    const awDx = c2.x - c1.x;
    const awDy = c2.y - c1.y;
    const awLen = Math.max(0.001, Math.hypot(awDx, awDy));
    const awNx = (awDy / awLen) * 5.2;
    const awNy = (-awDx / awLen) * 5.2;
    const awPts = [
      this.project3D(c1.x, c1.y, zTop * 0.42, cam),
      this.project3D(c2.x, c2.y, zTop * 0.42, cam),
      this.project3D(c2.x + awNx, c2.y + awNy, zTop * 0.28, cam),
      this.project3D(c1.x + awNx, c1.y + awNy, zTop * 0.28, cam),
    ];
    ctx.beginPath();
    awPts.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.fillStyle = themePal.bistro.awningFill;
    ctx.fill();
    ctx.strokeStyle = themePal.bistro.awningStroke;
    ctx.lineWidth = 0.7;
    ctx.stroke();

    // 3. 3 stacked 3D surplus meal crates beside Bistro corner gliding into the van in Act II-A
    const bistroCurb = {
      x: lerp(c1.x, vanPos.x, 0.42),
      y: lerp(c1.y, vanPos.y, 0.42),
    };
    const crateVisible = loadFlash < 0.96;
    if (crateVisible) {
      const crateSize = Math.max(1.4, zTop * 0.14);
      const liftArcZ = loadFlash > 0 ? Math.sin(loadFlash * Math.PI) * zTop * 0.48 : 0;
      const crateOrigin = {
        x: lerp(bistroCurb.x, vanPos.x, loadFlash),
        y: lerp(bistroCurb.y, vanPos.y, loadFlash),
      };
      const crateAlpha = alpha * (loadFlash > 0.75 ? 1 - (loadFlash - 0.75) / 0.25 : 1);

      const offsets: Array<[number, number, number]> = [
        [-crateSize * 0.65, -crateSize * 0.2, 0],
        [crateSize * 0.65, crateSize * 0.2, 0],
        [0, 0, crateSize * 1.15],
      ];
      for (const [ox, oy, oz] of offsets) {
        const cx = crateOrigin.x + ox * (1 - loadFlash * 0.7);
        const cy = crateOrigin.y + oy * (1 - loadFlash * 0.7);
        const cz = oz * (1 - loadFlash * 0.5) + liftArcZ;
        const cFoot: Vec2[] = [
          { x: cx - crateSize * 0.48, y: cy - crateSize * 0.48 },
          { x: cx + crateSize * 0.48, y: cy - crateSize * 0.48 },
          { x: cx + crateSize * 0.48, y: cy + crateSize * 0.48 },
          { x: cx - crateSize * 0.48, y: cy + crateSize * 0.48 },
        ];
        this.drawBuildingVolume(
          cFoot,
          cz,
          cz + crateSize * 0.95,
          cam,
          themePal.crate,
          { alpha: crateAlpha },
        );
      }
    }

    // 4. Illuminated 3D Rooftop Billboard anchoring visual attention on Central Bistro
    const boardReveal = smoothstep(0.08, 0.35, zTop / 30);
    if (boardReveal > 0.04) {
      const boardAnchor = this.project3D(wCx, wCy, zTop + 2.2, cam);
      const boardEdge = this.project3D(c2.x, c2.y, zTop + 2.2, cam);
      const dirX = boardEdge.x - boardAnchor.x;
      const dirY = boardEdge.y - boardAnchor.y;
      const rawTilt = Math.atan2(dirY, dirX);
      const boardTilt = Math.max(-0.22, Math.min(0.22, rawTilt * 0.28));

      const scaleFactor = clamp01((cam.zoom - 0.92) / 0.86);
      const boardW = Math.round(lerp(64, 134, scaleFactor));
      const boardH = Math.round(lerp(24, 42, scaleFactor));
      const mastLift = lerp(15, 31, scaleFactor);
      const boardY = boardAnchor.y - mastLift;

      // Subtle warm radial backlight only in day mode; night mode stays crisp matte espresso
      if (this.theme === 'light') {
        const glowRadius = boardW * 0.72;
        const glowGrad = ctx.createRadialGradient(
          boardAnchor.x,
          boardY,
          4,
          boardAnchor.x,
          boardY,
          glowRadius,
        );
        glowGrad.addColorStop(0, themePal.billboardGlow);
        glowGrad.addColorStop(1, 'rgba(255, 204, 122, 0)');
        ctx.fillStyle = glowGrad;
        ctx.beginPath();
        ctx.arc(boardAnchor.x, boardY, glowRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Twin architectural steel support struts
      const postLeftBase = this.project3D(lerp(wCx, c1.x, 0.34), lerp(wCy, c1.y, 0.34), zTop, cam);
      const postRightBase = this.project3D(lerp(wCx, c2.x, 0.34), lerp(wCy, c2.y, 0.34), zTop, cam);
      ctx.strokeStyle = themePal.billboardPost;
      ctx.lineWidth = Math.max(1.2, lerp(1.1, 2.0, scaleFactor));
      ctx.beginPath();
      ctx.moveTo(postLeftBase.x, postLeftBase.y);
      ctx.lineTo(boardAnchor.x - boardW * 0.24, boardY + boardH * 0.42);
      ctx.moveTo(postRightBase.x, postRightBase.y);
      ctx.lineTo(boardAnchor.x + boardW * 0.24, boardY + boardH * 0.42);
      ctx.stroke();

      // Illuminated rooftop placard
      ctx.save();
      ctx.globalAlpha *= boardReveal;
      ctx.translate(boardAnchor.x, boardY);
      ctx.rotate(boardTilt);

      const rx = -boardW / 2;
      const ry = -boardH / 2;
      const radius = 5;
      ctx.beginPath();
      ctx.roundRect(rx, ry, boardW, boardH, radius);
      ctx.fillStyle = themePal.billboardBg;
      ctx.fill();
      ctx.strokeStyle = themePal.billboardBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Crisp inner spotlight trim bar
      ctx.fillStyle = themePal.oxblood;
      ctx.fillRect(rx + 6, ry + 5, boardW - 12, 2);

      const isPickedUp = loadFlash >= 0.85;
      if (boardW >= 82) {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = themePal.billboardText;
        ctx.font = `600 ${Math.round(lerp(8.5, 11.5, scaleFactor))}px "Plus Jakarta Sans", system-ui, sans-serif`;
        ctx.fillText('CENTRAL BISTRO', 0, -4.5);

        const subText = isPickedUp ? 'PICKED UP' : '45 SURPLUS MEALS';
        ctx.font = `600 ${Math.round(lerp(7.5, 9.5, scaleFactor))}px "JetBrains Mono", monospace`;
        const textWidth = ctx.measureText(subText).width;
        const dotR = 2.4;
        const dotGap = 4.5;
        const totalSubW = dotR * 2 + dotGap + textWidth;
        const subLeft = -totalSubW / 2;

        ctx.beginPath();
        ctx.arc(subLeft + dotR, 9, dotR, 0, Math.PI * 2);
        ctx.fillStyle = isPickedUp ? themePal.billboardSubPicked : themePal.oxblood;
        ctx.fill();

        ctx.textAlign = 'left';
        ctx.fillStyle = isPickedUp ? themePal.billboardSubPicked : themePal.billboardSub;
        ctx.fillText(subText, subLeft + dotR * 2 + dotGap, 9);
      }

      ctx.restore();
    }

    // 5. Crisp Surplus Signal Pulse above Bistro rooftop during Act I
    if (surplusActive) {
      const roofAnchor = this.project3D(wCx, wCy, zTop + 1.5, cam);
      const pulse = (this.elapsed * 1.15) % 1;
      ctx.beginPath();
      ctx.arc(roofAnchor.x, roofAnchor.y, 5 + pulse * 26, 0, Math.PI * 2);
      ctx.strokeStyle = themePal.oxbloodRgba((1 - pulse) * 0.85);
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(roofAnchor.x, roofAnchor.y, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = themePal.oxblood;
      ctx.fill();
      ctx.strokeStyle = themePal.surface;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    ctx.restore();
  }

  private sortBuildingsByDepth(
    cam: ActiveCameraParams,
    extrudeScale: number,
    setupTime = 10,
  ): Array<{ building: MaquetteBuilding; depth: number; zTop: number; riseFrac: number }> {
    const baseScale = Math.max(this.width / MAP_IMAGE_WIDTH, this.height / MAP_IMAGE_HEIGHT);
    const items = this.maquetteBuildings.map((building, idx) => {
      const riseStart = building.isHeroBistro ? 0.14 : 0.22 + (idx % 6) * 0.045;
      const riseDur = building.isHeroBistro ? 0.42 : 0.38;
      const riseFrac = easeOutCubic(clamp01((setupTime - riseStart) / riseDur));
      const zTop = building.height * baseScale * 1.15 * extrudeScale * riseFrac;
      const cx = building.corners.reduce((s, c) => s + c.x, 0) / building.corners.length;
      const cy = building.corners.reduce((s, c) => s + c.y, 0) / building.corners.length;
      const pCenter = this.project3D(cx, cy, 0, cam);
      return { building, depth: pCenter.depth, zTop, riseFrac };
    });
    items.sort((a, b) => a.depth - b.depth);
    return items;
  }

  private renderSortedBuilding(
    item: { building: MaquetteBuilding; depth: number; zTop: number; riseFrac: number },
    cam: ActiveCameraParams,
    alpha: number,
    intro: IntroStateSample,
  ): void {
    const { building, zTop, riseFrac } = item;
    if (zTop <= 0.15 || riseFrac <= 0.01) return;

    const riseAlpha = alpha * smoothstep(0.0, 0.45, riseFrac);
    const shadowShift = { x: zTop * 0.36, y: zTop * 0.22 };
    const themePal = this.getPalette();

    if (building.isHeroBistro) {
      const ctx = this.ctx;
      if (this.theme === 'dark') {
        // Tight directional sidewalk light spill immediately outside the SE storefront edge
        const c1 = building.corners[1]!;
        const c2 = building.corners[2]!;
        const dx = c2.x - c1.x;
        const dy = c2.y - c1.y;
        const edgeLen = Math.max(0.001, Math.hypot(dx, dy));
        const nx = dy / edgeLen;
        const ny = -dx / edgeLen;
        const tanX = dx / edgeLen;
        const tanY = dy / edgeLen;
        const spillDist = 12.5;

        const pWall0 = this.project3D(c1.x, c1.y, 0, cam);
        const pWall1 = this.project3D(c2.x, c2.y, 0, cam);
        const pOut1 = this.project3D(
          c2.x + nx * spillDist + tanX * 1.8,
          c2.y + ny * spillDist + tanY * 1.8,
          0,
          cam,
        );
        const pOut0 = this.project3D(
          c1.x + nx * spillDist - tanX * 1.8,
          c1.y + ny * spillDist - tanY * 1.8,
          0,
          cam,
        );

        const edgeMid = { x: (c1.x + c2.x) * 0.5, y: (c1.y + c2.y) * 0.5 };
        const gStart = this.project3D(edgeMid.x, edgeMid.y, 0, cam);
        const gEnd = this.project3D(edgeMid.x + nx * spillDist, edgeMid.y + ny * spillDist, 0, cam);

        ctx.save();
        ctx.globalAlpha *= riseAlpha;
        const spillGrad = ctx.createLinearGradient(gStart.x, gStart.y, gEnd.x, gEnd.y);
        spillGrad.addColorStop(0, themePal.sidewalkSpillStart);
        spillGrad.addColorStop(1, themePal.sidewalkSpillEnd);
        ctx.beginPath();
        ctx.moveTo(pWall0.x, pWall0.y);
        ctx.lineTo(pWall1.x, pWall1.y);
        ctx.lineTo(pOut1.x, pOut1.y);
        ctx.lineTo(pOut0.x, pOut0.y);
        ctx.closePath();
        ctx.fillStyle = spillGrad;
        ctx.fill();
        ctx.restore();
      } else {
        // Warm radial ground spotlight pool for day mode
        const wCx = building.corners.reduce((s, c) => s + c.x, 0) / building.corners.length;
        const wCy = building.corners.reduce((s, c) => s + c.y, 0) / building.corners.length;
        const poolCenter = this.project3D(wCx, wCy, 0, cam);
        const poolRadius = Math.max(36, 72 * cam.zoom);
        ctx.save();
        ctx.globalAlpha *= riseAlpha;
        const poolGrad = ctx.createRadialGradient(
          poolCenter.x,
          poolCenter.y,
          4,
          poolCenter.x,
          poolCenter.y,
          poolRadius,
        );
        poolGrad.addColorStop(0, themePal.bistroSpotlightInner);
        poolGrad.addColorStop(0.55, themePal.bistroSpotlightMid);
        poolGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = poolGrad;
        ctx.beginPath();
        ctx.arc(poolCenter.x, poolCenter.y, poolRadius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      this.drawBuildingVolume(
        building.corners,
        0,
        zTop,
        cam,
        themePal.bistro,
        {
          alpha: riseAlpha,
          isHeroBistro: true,
          showShadow: true,
          shadowShift,
        },
      );

      if (this.theme === 'dark') {
        const roofPts = building.corners.map((c) => this.project3D(c.x, c.y, zTop, cam));
        ctx.save();
        ctx.globalAlpha *= riseAlpha * 0.85;
        ctx.beginPath();
        roofPts.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.closePath();
        ctx.strokeStyle = themePal.bistroRim;
        ctx.lineWidth = 1.35;
        ctx.stroke();
        ctx.restore();
      }

      if (riseFrac > 0.55) {
        const accentAlpha = riseAlpha * smoothstep(0.55, 0.92, riseFrac);
        this.drawHeroBistroAccents(
          building,
          zTop,
          cam,
          accentAlpha,
          intro.surplusRingActive,
          intro.loadFlash,
          intro.vanPos,
        );
      }
    } else {
      this.drawBuildingVolume(
        building.corners,
        0,
        zTop,
        cam,
        themePal.cityBlock,
        {
          alpha: riseAlpha * (this.theme === 'dark' ? 0.28 : 0.38),
          hasPenthouse: building.hasPenthouse,
          showShadow: true,
          shadowShift,
        },
      );
    }
  }

  private drawZeroWasteVan3D(
    wx: number,
    wy: number,
    headingRad: number,
    cam: ActiveCameraParams,
    vanAlpha: number,
    loadFlash: number,
    isMoving: boolean,
    isBraking: boolean,
  ): void {
    if (vanAlpha <= 0.01) return;

    const ctx = this.ctx;
    const baseScale = Math.max(this.width / MAP_IMAGE_WIDTH, this.height / MAP_IMAGE_HEIGHT);
    const u = Math.max(0.55, baseScale * 1.05);
    const L = 14.5 * u;
    const W = 6.4 * u;
    const extrudeScale = smoothstep(0.08, 0.8, cam.camWeight);
    const Z = u * Math.max(0.18, extrudeScale);

    const cosH = Math.cos(headingRad);
    const sinH = Math.sin(headingRad);
    const toWorld = (lx: number, ly: number, lz: number): Vec3 => ({
      x: wx + lx * cosH - ly * sinH,
      y: wy + lx * sinH + ly * cosH,
      z: lz * Z,
    });
    const projLocal = (lx: number, ly: number, lz: number): Projected3D => {
      const p = toWorld(lx, ly, lz);
      return this.project3D(p.x, p.y, p.z, cam);
    };

    ctx.save();
    ctx.globalAlpha *= vanAlpha;

    // 1. Warm feathered headlight beam projected on street plane ahead when moving
    if (isMoving) {
      const f0 = projLocal(L * 0.50, 0, 0.2);
      const bL = projLocal(L * 1.95, -W * 0.9, 0.1);
      const bR = projLocal(L * 1.95, W * 0.9, 0.1);
      const grad = ctx.createLinearGradient(
        f0.x, f0.y,
        (bL.x + bR.x) * 0.5, (bL.y + bR.y) * 0.5,
      );
      grad.addColorStop(0, 'rgba(255, 246, 224, 0.65)');
      grad.addColorStop(1, 'rgba(255, 246, 224, 0)');
      ctx.beginPath();
      ctx.moveTo(f0.x, f0.y);
      ctx.lineTo(bL.x, bL.y);
      ctx.lineTo(bR.x, bR.y);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
    }

    // 2. Soft undercarriage ground shadow
    const shCorners = [
      projLocal(-L * 0.54, -W * 0.58, 0),
      projLocal(L * 0.56, -W * 0.58, 0),
      projLocal(L * 0.56, W * 0.58, 0),
      projLocal(-L * 0.54, W * 0.58, 0),
    ];
    const themePal = this.getPalette();
    ctx.beginPath();
    shCorners.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.fillStyle = themePal.shadowVan;
    ctx.fill();

    // Helper to draw any convex 3D CW base footprint up from z0 to z1
    const drawPrism = (
      lx0: number,
      lx1: number,
      wHalf: number,
      z0: number,
      z1: number,
      pal: { roof: string; light: string; mid: string; dark: string; stroke: string },
    ) => {
      const footprint: Vec2[] = [
        toWorld(lx0, -wHalf, 0),
        toWorld(lx1, -wHalf, 0),
        toWorld(lx1, wHalf, 0),
        toWorld(lx0, wHalf, 0),
      ];
      this.drawBuildingVolume(
        footprint,
        z0 * Z,
        z1 * Z,
        cam,
        {
          roof: pal.roof,
          wallLight: pal.light,
          wallMid: pal.mid,
          wallDark: pal.dark,
          stroke: pal.stroke,
        },
        { alpha: 1, showShadow: false },
      );
    };

    // 3. Lower dark charcoal chassis skirt & bumpers
    drawPrism(-L * 0.50, L * 0.50, W * 0.47, 0.6, 1.8, themePal.van.chassis);

    // 4. Wheels on both sides (drawn cleanly along lower axle positions)
    const wheelOffsets: Array<[number, number]> = [
      [-L * 0.30, W * 0.48],
      [L * 0.31, W * 0.48],
      [-L * 0.30, -W * 0.48],
      [L * 0.31, -W * 0.48],
    ];
    const centerDepth = projLocal(0, 0, 1).depth;
    for (const [wlx, wly] of wheelOffsets) {
      const wp = projLocal(wlx, wly, 1.05);
      // Draw only wheels not buried behind chassis center
      if (wp.depth >= centerDepth - 2) {
        const wr = Math.max(2.1, u * 1.45 * wp.scaleFactor * 0.52);
        ctx.beginPath();
        ctx.arc(wp.x, wp.y, wr, 0, Math.PI * 2);
        ctx.fillStyle = themePal.van.wheelTire;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(wp.x, wp.y, wr * 0.45, 0, Math.PI * 2);
        ctx.fillStyle = themePal.van.wheelRim;
        ctx.fill();
      }
    }

    // Painter-order Cargo Box vs Front Cab by centroid projected depth so both headings look crisp
    const cargoCenter = projLocal(-L * 0.16, 0, 4.0);
    const cabCenter = projLocal(L * 0.33, 0, 3.0);

    const drawCargoBox = () => {
      // Main insulated cargo body
      drawPrism(-L * 0.50, L * 0.17, W * 0.50, 1.7, 7.2, themePal.van.cargo);

      // Signature Oxblood wrap-around livery band on side & rear walls (z: 2.9..4.6)
      const bandBase = [
        projLocal(-L * 0.503, -W * 0.505, 2.9),
        projLocal(L * 0.17, -W * 0.505, 2.9),
        projLocal(L * 0.17, W * 0.505, 2.9),
        projLocal(-L * 0.503, W * 0.505, 2.9),
      ];
      const bandTop = [
        projLocal(-L * 0.503, -W * 0.505, 4.6),
        projLocal(L * 0.17, -W * 0.505, 4.6),
        projLocal(L * 0.17, W * 0.505, 4.6),
        projLocal(-L * 0.503, W * 0.505, 4.6),
      ];
      for (let i = 0; i < 4; i++) {
        const n = (i + 1) % 4;
        const b0 = bandBase[i]!;
        const b1 = bandBase[n]!;
        const r0 = bandTop[i]!;
        const r1 = bandTop[n]!;
        if ((b1.x - b0.x) * (r0.y - b0.y) - (b1.y - b0.y) * (r0.x - b0.x) > 0) {
          ctx.beginPath();
          ctx.moveTo(b0.x, b0.y);
          ctx.lineTo(b1.x, b1.y);
          ctx.lineTo(r1.x, r1.y);
          ctx.lineTo(r0.x, r0.y);
          ctx.closePath();
          ctx.fillStyle = themePal.van.livery;
          ctx.fill();
        }
      }

      // Rear cargo double-door seam & crimson brake taillights (when rear faces camera)
      const rearL = projLocal(-L * 0.505, -W * 0.45, 2.1);
      const rearR = projLocal(-L * 0.505, W * 0.45, 2.1);
      const rearTL = projLocal(-L * 0.505, -W * 0.45, 6.8);
      if ((rearR.x - rearL.x) * (rearTL.y - rearL.y) - (rearR.y - rearL.y) * (rearTL.x - rearL.x) < 0) {
        const seamB = projLocal(-L * 0.506, 0, 1.9);
        const seamT = projLocal(-L * 0.506, 0, 6.9);
        ctx.beginPath();
        ctx.moveTo(seamB.x, seamB.y);
        ctx.lineTo(seamT.x, seamT.y);
        ctx.strokeStyle = themePal.van.seam;
        ctx.lineWidth = 0.8;
        ctx.stroke();

        // Tail/brake lamps
        const lampColor = isBraking ? themePal.van.tailBrake : themePal.van.tailIdle;
        for (const ly of [-W * 0.36, W * 0.36]) {
          const tl = projLocal(-L * 0.508, ly, 2.2);
          ctx.beginPath();
          ctx.arc(tl.x, tl.y, isBraking ? 2.4 : 1.7, 0, Math.PI * 2);
          ctx.fillStyle = lampColor;
          ctx.fill();
        }
      }

      // Rooftop refrigeration unit housing + active chill indicator
      drawPrism(-L * 0.14, L * 0.12, W * 0.30, 7.2, 8.35, themePal.van.chill);
      const chillPt = projLocal(-L * 0.01, 0, 8.45);
      ctx.beginPath();
      ctx.arc(chillPt.x, chillPt.y, Math.max(1.8, 2.2 * Z), 0, Math.PI * 2);
      ctx.fillStyle = loadFlash > 0.45 ? themePal.van.chillActive : themePal.van.chillIdle;
      ctx.fill();
    };

    const drawFrontCab = () => {
      // Front engine hood lower section (lx: +0.16L..+0.50L, z: 1.7..3.9)
      drawPrism(L * 0.16, L * 0.50, W * 0.46, 1.7, 3.85, themePal.van.cab);

      // Cab upper roof box (lx: +0.16L..+0.30L, z: 3.85..6.45)
      drawPrism(L * 0.16, L * 0.30, W * 0.45, 3.85, 6.45, themePal.van.cab);

      // Sloped raked dark-glass windshield connecting hood edge to cab roof
      const wsPts = [
        projLocal(L * 0.44, -W * 0.40, 3.88),
        projLocal(L * 0.44, W * 0.40, 3.88),
        projLocal(L * 0.29, W * 0.38, 6.28),
        projLocal(L * 0.29, -W * 0.38, 6.28),
      ];
      ctx.beginPath();
      wsPts.forEach((p, i) => {
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
      ctx.fillStyle = themePal.van.windshield;
      ctx.fill();
      ctx.strokeStyle = themePal.oxblood;
      ctx.lineWidth = 0.7;
      ctx.stroke();

      // Windshield specular glass sheen triangle
      ctx.beginPath();
      ctx.moveTo(wsPts[0]!.x, wsPts[0]!.y);
      ctx.lineTo(lerp(wsPts[0]!.x, wsPts[1]!.x, 0.45), lerp(wsPts[0]!.y, wsPts[1]!.y, 0.45));
      ctx.lineTo(wsPts[3]!.x, wsPts[3]!.y);
      ctx.closePath();
      ctx.fillStyle = themePal.van.windshieldSheen;
      ctx.fill();

      // Side cab window (on camera-facing side)
      const sideSign = projLocal(L * 0.24, W * 0.46, 5).depth >= projLocal(L * 0.24, -W * 0.46, 5).depth ? 1 : -1;
      const swPts = [
        projLocal(L * 0.18, sideSign * W * 0.462, 4.1),
        projLocal(L * 0.36, sideSign * W * 0.462, 4.1),
        projLocal(L * 0.28, sideSign * W * 0.458, 6.05),
        projLocal(L * 0.18, sideSign * W * 0.458, 6.05),
      ];
      ctx.beginPath();
      swPts.forEach((p, i) => {
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
      ctx.fillStyle = themePal.van.sideWindow;
      ctx.fill();

      // Warm ivory front headlamps
      for (const ly of [-W * 0.33, W * 0.33]) {
        const hl = projLocal(L * 0.505, ly, 2.3);
        ctx.beginPath();
        ctx.arc(hl.x, hl.y, 1.8, 0, Math.PI * 2);
        ctx.fillStyle = isMoving ? themePal.van.headlampMoving : themePal.van.headlampIdle;
        ctx.fill();
      }
    };

    if (cargoCenter.depth <= cabCenter.depth) {
      drawCargoBox();
      drawFrontCab();
    } else {
      drawFrontCab();
      drawCargoBox();
    }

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
    const themePal = this.getPalette();
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(x, y);

    if (primary) {
      const haloR = (13 + Math.sin(this.elapsed * 4.5) * 2) * scale;
      ctx.beginPath();
      ctx.arc(0, 0, haloR, 0, Math.PI * 2);
      ctx.fillStyle = themePal.oxbloodRgba(0.16);
      ctx.fill();
    }

    ctx.rotate(headingRad);

    ctx.beginPath();
    ctx.arc(0, 0, (primary ? 8.5 : 5.5) * scale, 0, Math.PI * 2);
    ctx.fillStyle = themePal.surface;
    ctx.fill();
    ctx.lineWidth = primary ? 1.8 : 1.3;
    ctx.strokeStyle = primary ? themePal.oxblood : themePal.oxbloodRgba(0.72);
    ctx.stroke();

    const s = (primary ? 4.6 : 3.0) * scale;
    ctx.beginPath();
    ctx.moveTo(s, 0);
    ctx.lineTo(-s * 0.72, -s * 0.72);
    ctx.lineTo(-s * 0.34, 0);
    ctx.lineTo(-s * 0.72, s * 0.72);
    ctx.closePath();
    ctx.fillStyle = primary ? themePal.oxblood : themePal.oxbloodRgba(0.82);
    ctx.fill();

    ctx.restore();
  }

  public render(): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);
    if (this.builtPaths.length === 0) return;

    const isIntro = this.storyMode === 'intro_3d';
    const intro = isIntro ? this.getIntroSample() : null;
    const cam = this.getCameraParams(intro);
    const camWeight = cam.camWeight;
    const networkAlpha = isIntro ? 1 - smoothstep(0.12, 0.68, camWeight) : 1;

    const mapPt = (wx: number, wy: number): Vec2 => {
      if (camWeight < 0.002) return { x: wx, y: wy };
      const p = this.project3D(wx, wy, 0, cam);
      return { x: p.x, y: p.y };
    };

    const projectHeading = (wx: number, wy: number, headingRad: number): number => {
      if (camWeight < 0.002) return headingRad;
      const p0 = this.project3D(wx, wy, 0, cam);
      const p1 = this.project3D(wx + Math.cos(headingRad) * 6, wy + Math.sin(headingRad) * 6, 0, cam);
      return Math.atan2(p1.y - p0.y, p1.x - p0.x);
    };

    const cycleFrac = isIntro
      ? intro!.roadProgress
      : Math.min(1, Math.max(0, this.routeTimer / CYCLE_DURATION_SECONDS));
    const phase = isIntro ? intro!.phase : phaseFromProgress(cycleFrac).phase;
    const activeCorridor = MAP_CORRIDORS[this.activeRouteIndex]!;
    const activePath = this.builtPaths[this.activeRouteIndex]!;

    const themePal = this.getPalette();
    // 1. Soft Need Zone territorial halos (fade in cleanly during pull-out)
    if (networkAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = networkAlpha;
      for (const node of MAP_NODES) {
        if (node.kind !== 'need_zone') continue;
        const wPt = projectHeroMapPoint(node.nx, node.ny, this.width, this.height, this.anchorMode);
        const pt = mapPt(wPt.x, wPt.y);
        const isTarget = node.id === activeCorridor.toId;
        const radius = isTarget ? 66 : 44;
        const grad = ctx.createRadialGradient(pt.x, pt.y, 4, pt.x, pt.y, radius);
        grad.addColorStop(
          0,
          isTarget && phase === 'arrived'
            ? themePal.successRgba(0.24)
            : themePal.roseRgba(0.36),
        );
        grad.addColorStop(0.65, themePal.roseWashRgba(0.18));
        grad.addColorStop(1, themePal.roseWashRgba(0));
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.beginPath();
        ctx.setLineDash([4, 4]);
        ctx.arc(pt.x, pt.y, isTarget ? 28 : 20, 0, Math.PI * 2);
        ctx.strokeStyle =
          isTarget && phase === 'arrived'
            ? themePal.successRgba(0.50)
            : themePal.oxbloodRgba(0.28);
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
          const sp = mapPt(pt.x, pt.y);
          if (i === 0) ctx.moveTo(sp.x, sp.y);
          else ctx.lineTo(sp.x, sp.y);
        });
        ctx.setLineDash([4, 5]);
        ctx.strokeStyle = themePal.roseRgba(0.48);
        ctx.lineWidth = 1.25;
        ctx.stroke();
        ctx.setLineDash([]);

        const bgFrac = this.ambientFractions[idx] ?? 0.3;
        const bgSample = sampleRoadAtFraction(path, bgFrac).sample;
        const sPos = mapPt(bgSample.x, bgSample.y);
        const sHeading = projectHeading(bgSample.x, bgSample.y, bgSample.headingRad);
        this.drawCourierMarker(sPos.x, sPos.y, sHeading, 0.85, false);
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
          const sp = mapPt(activeSamples[i]!.x, activeSamples[i]!.y);
          if (i === 0) ctx.moveTo(sp.x, sp.y);
          else ctx.lineTo(sp.x, sp.y);
        }
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle = themePal.oxbloodRgba(0.75);
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.setLineDash([]);

        const src = mapPt(activeSamples[0]!.x, activeSamples[0]!.y);
        const pFrac = cycleFrac / 0.12;
        ctx.beginPath();
        ctx.arc(src.x, src.y, 10 + pFrac * 24, 0, Math.PI * 2);
        ctx.strokeStyle = themePal.oxbloodRgba((1 - pFrac) * 0.78);
        ctx.lineWidth = 1.8;
        ctx.stroke();
      } else {
        const courierLookup = sampleRoadAtFraction(activePath, this.roadProgress);
        const splitIdx = courierLookup.index;
        const courierScr = mapPt(courierLookup.sample.x, courierLookup.sample.y);

        // Dashed upcoming route (fades in during departure & zoom-out)
        const routeHintAlpha = isIntro ? smoothstep(0.02, 0.25, this.roadProgress) : 1;
        if (routeHintAlpha > 0.01 && splitIdx < activeSamples.length - 1) {
          ctx.save();
          ctx.globalAlpha = routeHintAlpha;
          ctx.beginPath();
          ctx.moveTo(courierScr.x, courierScr.y);
          for (let i = splitIdx; i < activeSamples.length; i++) {
            const sp = mapPt(activeSamples[i]!.x, activeSamples[i]!.y);
            ctx.lineTo(sp.x, sp.y);
          }
          ctx.setLineDash([6, 5]);
          ctx.strokeStyle = themePal.oxbloodRgba(0.48);
          ctx.lineWidth = 2.0;
          ctx.stroke();
          ctx.setLineDash([]);

          for (const tp of activePath.turnPoints) {
            const sp = mapPt(tp.x, tp.y);
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, 2.2, 0, Math.PI * 2);
            ctx.fillStyle = themePal.oxbloodRgba(0.38);
            ctx.fill();
          }
          ctx.restore();
        }

        // Solid traveled Oxblood path behind courier/van
        if (this.roadProgress > 0.005) {
          ctx.beginPath();
          const startScr = mapPt(activeSamples[0]!.x, activeSamples[0]!.y);
          ctx.moveTo(startScr.x, startScr.y);
          for (let i = 1; i <= splitIdx; i++) {
            const sp = mapPt(activeSamples[i]!.x, activeSamples[i]!.y);
            ctx.lineTo(sp.x, sp.y);
          }
          ctx.lineTo(courierScr.x, courierScr.y);
          ctx.strokeStyle =
            phase === 'arrived'
              ? themePal.successRgba(0.84)
              : themePal.oxbloodRgba(0.92);
          ctx.lineWidth = 3.0;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.stroke();
        }

        if (phase === 'in_transit') {
          const wakeScaleAlpha = isIntro ? 1 - smoothstep(0.25, 0.72, camWeight) : 1;
          if (wakeScaleAlpha > 0.05) {
            ctx.save();
            ctx.globalAlpha = wakeScaleAlpha;
            for (let w = 1; w <= 4; w++) {
              const wakeFrac = Math.max(0, this.roadProgress - w * 0.025);
              if (wakeFrac <= 0) continue;
              const wakePt = sampleRoadAtFraction(activePath, wakeFrac).sample;
              const sp = mapPt(wakePt.x, wakePt.y);
              ctx.beginPath();
              ctx.arc(sp.x, sp.y, 2.6 - w * 0.4, 0, Math.PI * 2);
              ctx.fillStyle = themePal.roseRgba(0.75 - w * 0.15);
              ctx.fill();
            }
            ctx.restore();
          }

          const nodeAlpha = isIntro ? 1 - smoothstep(0.16, 0.56, camWeight) : 1;
          const courierHeading = projectHeading(
            courierLookup.sample.x,
            courierLookup.sample.y,
            courierLookup.sample.headingRad,
          );
          this.drawCourierMarker(
            courierScr.x,
            courierScr.y,
            courierHeading,
            1,
            true,
            nodeAlpha,
          );
        }

        if (phase === 'arrived') {
          const dst = mapPt(
            activeSamples[activeSamples.length - 1]!.x,
            activeSamples[activeSamples.length - 1]!.y,
          );
          const aFrac = isIntro
            ? intro!.arrivalFrac
            : Math.min(1, (cycleFrac - 0.86) / 0.14);
          ctx.beginPath();
          ctx.arc(dst.x, dst.y, 12 + aFrac * 34, 0, Math.PI * 2);
          ctx.strokeStyle = themePal.successRgba((1 - aFrac) * 0.78);
          ctx.lineWidth = 2.0;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(dst.x, dst.y, 8 + Math.max(0, aFrac - 0.2) * 26, 0, Math.PI * 2);
          ctx.strokeStyle = themePal.roseRgba((1 - aFrac) * 0.65);
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
      }
    }

    // 4. Depth-interleaved 3D Architectural Maquette & Detailed ZeroWaste Van
    if (isIntro && intro) {
      // Subtle peripheral night-mode vignette focused on Central Bistro, lifting seamlessly as camera zooms out
      if (this.theme === 'dark') {
        const vignetteAlpha = smoothstep(0.12, 0.72, camWeight) * intro.mapOpacity;
        if (vignetteAlpha > 0.01) {
          const heroBistro = this.maquetteBuildings.find((b) => b.isHeroBistro);
          if (heroBistro) {
            const wCx =
              heroBistro.corners.reduce((s, c) => s + c.x, 0) / heroBistro.corners.length;
            const wCy =
              heroBistro.corners.reduce((s, c) => s + c.y, 0) / heroBistro.corners.length;
            const centerScr = this.project3D(wCx, wCy, 0, cam);
            const innerRadius = Math.max(70, 96 * cam.zoom);
            const outerRadius = Math.max(this.width, this.height) * 0.64;

            ctx.save();
            ctx.globalAlpha *= vignetteAlpha;
            const vigGrad = ctx.createRadialGradient(
              centerScr.x,
              centerScr.y,
              innerRadius,
              centerScr.x,
              centerScr.y,
              outerRadius,
            );
            vigGrad.addColorStop(0, 'rgba(14, 10, 11, 0)');
            vigGrad.addColorStop(0.52, 'rgba(14, 10, 11, 0.34)');
            vigGrad.addColorStop(1, 'rgba(14, 10, 11, 0.62)');
            ctx.fillStyle = vigGrad;
            ctx.fillRect(0, 0, this.width, this.height);
            ctx.restore();
          }
        }
      }

      const buildingAlpha = smoothstep(0.06, 0.50, camWeight);
      const extrudeScale = smoothstep(0.10, 0.85, camWeight);
      const vanAlpha = intro.vanVisible ? smoothstep(0.18, 0.62, camWeight) : 0;

      if (buildingAlpha > 0.01) {
        const sortedBuildings = this.sortBuildingsByDepth(cam, extrudeScale, intro.setupTime);
        const vanDepth = this.project3D(intro.vanPos.x, intro.vanPos.y, 0, cam).depth;

        let vanDrawn = false;
        for (const item of sortedBuildings) {
          if (!vanDrawn && vanAlpha > 0.01 && item.depth > vanDepth) {
            this.drawZeroWasteVan3D(
              intro.vanPos.x,
              intro.vanPos.y,
              intro.vanHeadingRad,
              cam,
              vanAlpha,
              intro.loadFlash,
              intro.vanMoving,
              intro.vanBraking,
            );
            vanDrawn = true;
          }
          this.renderSortedBuilding(item, cam, buildingAlpha, intro);
        }
        if (!vanDrawn && vanAlpha > 0.01) {
          this.drawZeroWasteVan3D(
            intro.vanPos.x,
            intro.vanPos.y,
            intro.vanHeadingRad,
            cam,
            vanAlpha,
            intro.loadFlash,
            intro.vanMoving,
            intro.vanBraking,
          );
        }
      } else if (vanAlpha > 0.01) {
        this.drawZeroWasteVan3D(
          intro.vanPos.x,
          intro.vanPos.y,
          intro.vanHeadingRad,
          cam,
          vanAlpha,
          intro.loadFlash,
          intro.vanMoving,
          intro.vanBraking,
        );
      }
    }
  }
}
