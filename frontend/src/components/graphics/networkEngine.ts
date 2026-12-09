export type NetworkLayoutVariant = 'hero' | 'sandbox';
export type QualityTier = 'high' | 'medium' | 'low';

export interface NetworkTelemetry {
  fps: number;
  frameTimeMs: number;
  activeParticles: number;
  dpr: number;
  qualityTier: QualityTier;
}

export interface NetworkEngineOptions {
  seed?: number;
  density?: number; // 0.4 to 1.4
  layoutVariant?: NetworkLayoutVariant;
  interactive?: boolean;
  theme?: 'light' | 'dark';
  onTelemetry?: (telemetry: NetworkTelemetry) => void;
}

interface Vec2 {
  x: number;
  y: number;
}

interface ClusterNode {
  id: number;
  kind: 'source' | 'hub' | 'recipient';
  nx: number; // normalized 0..1
  ny: number;
  radius: number;
  phase: number;
  arrivalPulse: number; // 0..1 decays after particle arrives
}

interface SplineEdge {
  fromIdx: number;
  toIdx: number;
  bendOffset: number;
  phase: number;
  weight: number;
}

interface RouteChain {
  firstEdgeIdx: number;
  secondEdgeIdx: number;
}

interface FlowParticle {
  chainIdx: number;
  progress: number; // 0..2 (0..1 first edge, 1..2 second edge)
  speed: number;
  size: number;
  trailSpan: number;
}

interface ContourBasin {
  nx: number;
  ny: number;
  baseRadius: number;
  rings: number;
  tone: 'limestone' | 'rose';
  phase: number;
  lobes: number[];
}

function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function cubicPoint(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, t: number): Vec2 {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return {
    x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
    y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
  };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export class LivingNetworkEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  private dpr = 1;

  private seed: number;
  private density: number;
  private layoutVariant: NetworkLayoutVariant;
  private interactive: boolean;
  private theme: 'light' | 'dark' = 'light';
  private onTelemetry?: (telemetry: NetworkTelemetry) => void;

  private nodes: ClusterNode[] = [];
  private edges: SplineEdge[] = [];
  private chains: RouteChain[] = [];
  private particles: FlowParticle[] = [];
  private contours: ContourBasin[] = [];

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private elapsedTime = 0;
  private paused = false;

  private pointerX = -9999;
  private pointerY = -9999;
  private smoothPointerX = -9999;
  private smoothPointerY = -9999;
  private pointerActive = false;

  private qualityTier: QualityTier = 'high';
  private emaFrameMs = 16.6;
  private lastTelemetryTime = 0;

  constructor(canvas: HTMLCanvasElement, options: NetworkEngineOptions = {}) {
    const context = canvas.getContext('2d', { alpha: true });
    if (!context) {
      throw new Error('2D canvas context unavailable.');
    }
    this.canvas = canvas;
    this.ctx = context;
    this.seed = options.seed ?? 4209;
    this.density = options.density ?? 1;
    this.layoutVariant = options.layoutVariant ?? 'hero';
    this.interactive = options.interactive ?? true;
    this.theme = options.theme ?? 'light';
    this.onTelemetry = options.onTelemetry;

    this.buildTopology();
    this.resize(canvas.clientWidth || 800, canvas.clientHeight || 500);
  }

  public updateOptions(options: Partial<NetworkEngineOptions>): void {
    let rebuild = false;
    if (typeof options.seed === 'number' && options.seed !== this.seed) {
      this.seed = options.seed;
      rebuild = true;
    }
    if (typeof options.density === 'number' && options.density !== this.density) {
      this.density = options.density;
      rebuild = true;
    }
    if (options.layoutVariant && options.layoutVariant !== this.layoutVariant) {
      this.layoutVariant = options.layoutVariant;
      rebuild = true;
    }
    if (typeof options.interactive === 'boolean') {
      this.interactive = options.interactive;
    }
    if (options.theme) {
      this.theme = options.theme;
    }
    if (options.onTelemetry) {
      this.onTelemetry = options.onTelemetry;
    }
    if (rebuild) {
      this.buildTopology();
    }
  }

  private buildTopology(): void {
    const rand = createMulberry32(this.seed);
    this.nodes = [];
    this.edges = [];
    this.chains = [];
    this.particles = [];
    this.contours = [];

    const isHero = this.layoutVariant === 'hero';
    const isNarrow = this.width > 0 && this.width < 760;

    // Source cluster coordinates (donors)
    const sourceCoords: Array<[number, number]> = isHero
      ? isNarrow
        ? [
            [0.14, 0.56],
            [0.24, 0.72],
            [0.34, 0.60],
            [0.20, 0.86],
          ]
        : [
            [0.46, 0.17],
            [0.54, 0.34],
            [0.44, 0.53],
            [0.52, 0.73],
            [0.60, 0.21],
          ]
      : [
          [0.14, 0.20],
          [0.19, 0.40],
          [0.13, 0.62],
          [0.21, 0.81],
          [0.28, 0.29],
        ];

    // Intermediate convergence hubs
    const hubCoords: Array<[number, number]> = isHero
      ? isNarrow
        ? [
            [0.48, 0.66],
            [0.56, 0.80],
          ]
        : [
            [0.65, 0.30],
            [0.67, 0.52],
            [0.69, 0.72],
          ]
      : [
          [0.46, 0.28],
          [0.51, 0.52],
          [0.47, 0.74],
        ];

    // Recipient NGO cluster coordinates
    const recipientCoords: Array<[number, number]> = isHero
      ? isNarrow
        ? [
            [0.78, 0.58],
            [0.88, 0.72],
            [0.76, 0.85],
            [0.91, 0.88],
          ]
        : [
            [0.83, 0.16],
            [0.90, 0.31],
            [0.85, 0.49],
            [0.92, 0.66],
            [0.82, 0.81],
            [0.91, 0.87],
          ]
      : [
          [0.78, 0.17],
          [0.86, 0.33],
          [0.80, 0.52],
          [0.88, 0.69],
          [0.77, 0.84],
          [0.87, 0.88],
        ];

    let idCounter = 0;
    const sourceIndices: number[] = [];
    const hubIndices: number[] = [];
    const recipientIndices: number[] = [];

    for (const [nx, ny] of sourceCoords) {
      sourceIndices.push(this.nodes.length);
      this.nodes.push({
        id: idCounter++,
        kind: 'source',
        nx: nx + (rand() - 0.5) * 0.025,
        ny: ny + (rand() - 0.5) * 0.025,
        radius: 4.5 + rand() * 2.2,
        phase: rand() * Math.PI * 2,
        arrivalPulse: 0,
      });
    }

    for (const [nx, ny] of hubCoords) {
      hubIndices.push(this.nodes.length);
      this.nodes.push({
        id: idCounter++,
        kind: 'hub',
        nx: nx + (rand() - 0.5) * 0.02,
        ny: ny + (rand() - 0.5) * 0.02,
        radius: 3.2,
        phase: rand() * Math.PI * 2,
        arrivalPulse: 0,
      });
    }

    for (const [nx, ny] of recipientCoords) {
      recipientIndices.push(this.nodes.length);
      this.nodes.push({
        id: idCounter++,
        kind: 'recipient',
        nx: nx + (rand() - 0.5) * 0.025,
        ny: ny + (rand() - 0.5) * 0.025,
        radius: 4.2 + rand() * 2,
        phase: rand() * Math.PI * 2,
        arrivalPulse: 0,
      });
    }

    // Build source -> hub edges
    const firstEdgesByHub = new Map<number, number[]>();
    for (const hIdx of hubIndices) {
      firstEdgesByHub.set(hIdx, []);
    }

    for (const sIdx of sourceIndices) {
      const sNode = this.nodes[sIdx]!;
      const rankedHubs = [...hubIndices].sort((a, b) => {
        const ha = this.nodes[a]!;
        const hb = this.nodes[b]!;
        return Math.hypot(sNode.nx - ha.nx, sNode.ny - ha.ny) - Math.hypot(sNode.nx - hb.nx, sNode.ny - hb.ny);
      });
      const connectCount = Math.min(2, rankedHubs.length);
      for (let k = 0; k < connectCount; k++) {
        const hIdx = rankedHubs[k]!;
        const edgeIdx = this.edges.length;
        this.edges.push({
          fromIdx: sIdx,
          toIdx: hIdx,
          bendOffset: (rand() - 0.5) * 0.11,
          phase: rand() * Math.PI * 2,
          weight: k === 0 ? 1 : 0.65,
        });
        firstEdgesByHub.get(hIdx)?.push(edgeIdx);
      }
    }

    // Build hub -> recipient edges
    const secondEdgesByHub = new Map<number, number[]>();
    for (const hIdx of hubIndices) {
      secondEdgesByHub.set(hIdx, []);
    }

    for (const rIdx of recipientIndices) {
      const rNode = this.nodes[rIdx]!;
      const rankedHubs = [...hubIndices].sort((a, b) => {
        const ha = this.nodes[a]!;
        const hb = this.nodes[b]!;
        return Math.hypot(rNode.nx - ha.nx, rNode.ny - ha.ny) - Math.hypot(rNode.nx - hb.nx, rNode.ny - hb.ny);
      });
      const connectCount = Math.min(2, rankedHubs.length);
      for (let k = 0; k < connectCount; k++) {
        const hIdx = rankedHubs[k]!;
        const edgeIdx = this.edges.length;
        this.edges.push({
          fromIdx: hIdx,
          toIdx: rIdx,
          bendOffset: (rand() - 0.5) * 0.12,
          phase: rand() * Math.PI * 2,
          weight: k === 0 ? 1 : 0.7,
        });
        secondEdgesByHub.get(hIdx)?.push(edgeIdx);
      }
    }

    // Build full 2-hop chains
    for (const hIdx of hubIndices) {
      const inEdges = firstEdgesByHub.get(hIdx) ?? [];
      const outEdges = secondEdgesByHub.get(hIdx) ?? [];
      for (const e1 of inEdges) {
        for (const e2 of outEdges) {
          this.chains.push({ firstEdgeIdx: e1, secondEdgeIdx: e2 });
        }
      }
    }

    // Topographic contour basins around supply and demand zones
    const contourCenters: Array<{ nx: number; ny: number; tone: 'limestone' | 'rose'; baseRadius: number }> = isHero
      ? [
          { nx: isNarrow ? 0.25 : 0.53, ny: isNarrow ? 0.70 : 0.34, tone: 'limestone', baseRadius: 0.14 },
          { nx: isNarrow ? 0.82 : 0.87, ny: isNarrow ? 0.74 : 0.48, tone: 'rose', baseRadius: 0.16 },
          { nx: isNarrow ? 0.55 : 0.73, ny: isNarrow ? 0.76 : 0.74, tone: 'limestone', baseRadius: 0.15 },
        ]
      : [
          { nx: 0.20, ny: 0.45, tone: 'limestone', baseRadius: 0.18 },
          { nx: 0.50, ny: 0.52, tone: 'limestone', baseRadius: 0.17 },
          { nx: 0.82, ny: 0.52, tone: 'rose', baseRadius: 0.19 },
        ];

    for (const c of contourCenters) {
      const lobes: number[] = [];
      for (let i = 0; i < 6; i++) {
        lobes.push(0.86 + rand() * 0.28);
      }
      this.contours.push({
        nx: c.nx,
        ny: c.ny,
        baseRadius: c.baseRadius,
        rings: 3,
        tone: c.tone,
        phase: rand() * Math.PI * 2,
        lobes,
      });
    }

    // Bounded particle population
    const targetCount = Math.max(24, Math.min(110, Math.round(74 * this.density)));
    if (this.chains.length > 0) {
      for (let i = 0; i < targetCount; i++) {
        this.particles.push({
          chainIdx: i % this.chains.length,
          progress: rand() * 2,
          speed: 0.14 + rand() * 0.14,
          size: 1.9 + rand() * 1.4,
          trailSpan: 0.14 + rand() * 0.08,
        });
      }
    }
  }

  public resize(width: number, height: number): void {
    const prevNarrow = this.width > 0 && this.width < 760;
    const nextNarrow = width < 760;

    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    if (prevNarrow !== nextNarrow) {
      this.buildTopology();
    }
  }

  public setPointer(x: number, y: number, active: boolean): void {
    this.pointerX = x;
    this.pointerY = y;
    this.pointerActive = active;
    if (active && this.smoothPointerX < -1000) {
      this.smoothPointerX = x;
      this.smoothPointerY = y;
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused && this.rafId === null) {
      this.lastTimestamp = performance.now();
      this.loop(this.lastTimestamp);
    }
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    this.renderFrame(0);
    if (!this.paused) {
      this.loop(this.lastTimestamp);
    }
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private loop = (now: number): void => {
    if (this.paused) {
      this.rafId = null;
      return;
    }

    const rawDtMs = now - this.lastTimestamp;
    this.lastTimestamp = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDtMs / 1000));

    // Adaptive quality tracking
    if (rawDtMs > 0 && rawDtMs < 150) {
      this.emaFrameMs = this.emaFrameMs * 0.9 + rawDtMs * 0.1;
      if (this.emaFrameMs > 26) {
        this.qualityTier = 'low';
      } else if (this.emaFrameMs > 20) {
        this.qualityTier = 'medium';
      } else {
        this.qualityTier = 'high';
      }
    }

    this.step(dt);
    this.renderFrame(dt);

    if (this.onTelemetry && now - this.lastTelemetryTime > 320) {
      this.lastTelemetryTime = now;
      this.onTelemetry({
        fps: Math.min(60, Math.round(1000 / Math.max(1, this.emaFrameMs))),
        frameTimeMs: Math.round(this.emaFrameMs * 10) / 10,
        activeParticles: this.getActiveParticleLimit(),
        dpr: this.dpr,
        qualityTier: this.qualityTier,
      });
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private getActiveParticleLimit(): number {
    const cap =
      this.qualityTier === 'high'
        ? this.particles.length
        : this.qualityTier === 'medium'
          ? Math.round(this.particles.length * 0.72)
          : Math.round(this.particles.length * 0.45);
    return Math.max(12, cap);
  }

  private step(dt: number): void {
    this.elapsedTime += dt;

    if (this.interactive && this.pointerActive) {
      this.smoothPointerX = lerp(this.smoothPointerX, this.pointerX, 0.12);
      this.smoothPointerY = lerp(this.smoothPointerY, this.pointerY, 0.12);
    } else if (this.smoothPointerX > -1000) {
      this.smoothPointerX = lerp(this.smoothPointerX, -9999, 0.04);
    }

    for (const node of this.nodes) {
      if (node.arrivalPulse > 0) {
        node.arrivalPulse = Math.max(0, node.arrivalPulse - dt * 1.45);
      }
    }

    const activeCount = this.getActiveParticleLimit();
    for (let i = 0; i < activeCount; i++) {
      const p = this.particles[i]!;
      p.progress += p.speed * dt;
      if (p.progress >= 2) {
        p.progress -= 2;
        const chain = this.chains[p.chainIdx];
        if (chain) {
          const secondEdge = this.edges[chain.secondEdgeIdx];
          if (secondEdge) {
            const recipient = this.nodes[secondEdge.toIdx];
            if (recipient) {
              recipient.arrivalPulse = 1;
            }
          }
        }
      }
    }
  }

  private getEdgeControlPoints(edge: SplineEdge): [Vec2, Vec2, Vec2, Vec2] {
    const fromNode = this.nodes[edge.fromIdx]!;
    const toNode = this.nodes[edge.toIdx]!;

    const p0 = {
      x: fromNode.nx * this.width + Math.sin(this.elapsedTime * 0.45 + fromNode.phase) * 3.5,
      y: fromNode.ny * this.height + Math.cos(this.elapsedTime * 0.38 + fromNode.phase) * 3.5,
    };
    const p3 = {
      x: toNode.nx * this.width + Math.sin(this.elapsedTime * 0.42 + toNode.phase) * 3.5,
      y: toNode.ny * this.height + Math.cos(this.elapsedTime * 0.36 + toNode.phase) * 3.5,
    };

    const dx = p3.x - p0.x;
    const dy = p3.y - p0.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = -dy / dist;
    const ny = dx / dist;

    const breathe = Math.sin(this.elapsedTime * 0.55 + edge.phase) * 10;
    const bend = edge.bendOffset * this.height + breathe;

    let c1x = p0.x + dx * 0.36 + nx * bend * 0.7;
    let c1y = p0.y + dy * 0.36 + ny * bend * 0.7;
    let c2x = p0.x + dx * 0.66 - nx * bend * 0.45;
    let c2y = p0.y + dy * 0.66 - ny * bend * 0.45;

    // Restrained cursor-responsive bowing
    if (this.interactive && this.pointerActive) {
      const midX = (c1x + c2x) * 0.5;
      const midY = (c1y + c2y) * 0.5;
      const pdx = midX - this.smoothPointerX;
      const pdy = midY - this.smoothPointerY;
      const pDist = Math.hypot(pdx, pdy);
      const influenceRadius = 170;
      if (pDist > 1 && pDist < influenceRadius) {
        const force = (1 - pDist / influenceRadius) * 18;
        const pushX = (pdx / pDist) * force;
        const pushY = (pdy / pDist) * force;
        c1x += pushX;
        c1y += pushY;
        c2x += pushX * 0.8;
        c2y += pushY * 0.8;
      }
    }

    return [p0, { x: c1x, y: c1y }, { x: c2x, y: c2y }, p3];
  }

  private renderFrame(_dt: number): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    // 1. Subtle topographic contours
    for (const basin of this.contours) {
      const cx = basin.nx * this.width;
      const cy = basin.ny * this.height;
      const basePx = basin.baseRadius * Math.min(this.width, this.height);

      for (let ring = 0; ring < basin.rings; ring++) {
        const ringScale = 0.68 + ring * 0.34;
        const breath = 1 + Math.sin(this.elapsedTime * 0.4 + basin.phase + ring * 0.9) * 0.025;
        const radius = basePx * ringScale * breath;

        ctx.beginPath();
        const points: Vec2[] = [];
        const steps = 12;
        for (let s = 0; s < steps; s++) {
          const angle = (s / steps) * Math.PI * 2;
          const lobeVal = basin.lobes[s % basin.lobes.length] ?? 1;
          const wave = 1 + Math.sin(angle * 3 + this.elapsedTime * 0.25 + basin.phase) * 0.04;
          const r = radius * lobeVal * wave;
          points.push({
            x: cx + Math.cos(angle) * r,
            y: cy + Math.sin(angle) * r * 0.82,
          });
        }

        const firstMidX = (points[steps - 1]!.x + points[0]!.x) * 0.5;
        const firstMidY = (points[steps - 1]!.y + points[0]!.y) * 0.5;
        ctx.moveTo(firstMidX, firstMidY);
        for (let s = 0; s < steps; s++) {
          const curr = points[s]!;
          const next = points[(s + 1) % steps]!;
          const mx = (curr.x + next.x) * 0.5;
          const my = (curr.y + next.y) * 0.5;
          ctx.quadraticCurveTo(curr.x, curr.y, mx, my);
        }
        ctx.closePath();
        ctx.lineWidth = 1;
        const isDark = this.theme === 'dark';
        ctx.strokeStyle =
          basin.tone === 'rose'
            ? isDark
              ? `rgba(158, 104, 115, ${0.34 - ring * 0.07})`
              : `rgba(196, 164, 170, ${0.32 - ring * 0.07})`
            : isDark
              ? `rgba(88, 70, 73, ${0.46 - ring * 0.09})`
              : `rgba(181, 167, 156, ${0.42 - ring * 0.09})`;
        ctx.stroke();
      }
    }

    // 2. Compute edge control points once per frame
    const edgeCurves = this.edges.map((e) => this.getEdgeControlPoints(e));
    const isDark = this.theme === 'dark';

    // 3. Draw organic spline routes
    for (let i = 0; i < this.edges.length; i++) {
      const edge = this.edges[i]!;
      const [p0, p1, p2, p3] = edgeCurves[i]!;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.bezierCurveTo(p1.x, p1.y, p2.x, p2.y, p3.x, p3.y);
      ctx.lineWidth = edge.weight > 0.8 ? 1.25 : 0.9;
      ctx.strokeStyle =
        edge.weight > 0.8
          ? isDark
            ? 'rgba(217, 121, 140, 0.45)'
            : 'rgba(196, 164, 170, 0.58)'
          : isDark
            ? 'rgba(88, 70, 73, 0.65)'
            : 'rgba(207, 196, 187, 0.72)';
      ctx.stroke();
    }

    // 4. Draw directed particles with dusty rose trails & oxblood heads
    const activeCount = this.getActiveParticleLimit();
    const trailSteps = this.qualityTier === 'high' ? 6 : this.qualityTier === 'medium' ? 4 : 2;
    const oxRgb: [number, number, number] = isDark ? [217, 121, 140] : [112, 45, 61];
    const roseRgb: [number, number, number] = isDark ? [158, 104, 115] : [196, 164, 170];
    const surfaceHex = isDark ? '#1F1819' : '#FAF7F2';
    const oxbloodHex = isDark ? '#D9798C' : '#702D3D';
    const hubStrokeHex = isDark ? '#C2B3B5' : '#675759';

    for (let i = 0; i < activeCount; i++) {
      const p = this.particles[i]!;
      const chain = this.chains[p.chainIdx];
      if (!chain) continue;

      const sampleAt = (prog: number): Vec2 => {
        const clamped = ((prog % 2) + 2) % 2;
        if (clamped < 1) {
          const [a, b, c, d] = edgeCurves[chain.firstEdgeIdx]!;
          return cubicPoint(a, b, c, d, clamped);
        }
        const [a, b, c, d] = edgeCurves[chain.secondEdgeIdx]!;
        return cubicPoint(a, b, c, d, clamped - 1);
      };

      // Trail in Dusty Rose
      for (let t = trailSteps; t >= 1; t--) {
        const frac = t / trailSteps;
        const pt = sampleAt(p.progress - frac * p.trailSpan);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, Math.max(0.7, p.size * (1 - frac * 0.65)), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${roseRgb[0]}, ${roseRgb[1]}, ${roseRgb[2]}, ${(1 - frac) * 0.52})`;
        ctx.fill();
      }

      // Head transitions smoothly from Oxblood toward Dusty Rose on arrival
      const head = sampleAt(p.progress);
      const arrivalBlend = p.progress > 1.72 ? (p.progress - 1.72) / 0.28 : 0;
      const r = Math.round(lerp(oxRgb[0], roseRgb[0], arrivalBlend));
      const g = Math.round(lerp(oxRgb[1], roseRgb[1], arrivalBlend));
      const b = Math.round(lerp(oxRgb[2], roseRgb[2], arrivalBlend));
      const alpha = lerp(0.92, 0.45, arrivalBlend);

      ctx.beginPath();
      ctx.arc(head.x, head.y, p.size, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
      ctx.fill();
    }

    // 5. Draw source, hub, and recipient clusters
    for (const node of this.nodes) {
      const x = node.nx * this.width + Math.sin(this.elapsedTime * 0.45 + node.phase) * 3.5;
      const y = node.ny * this.height + Math.cos(this.elapsedTime * 0.38 + node.phase) * 3.5;

      if (node.kind === 'source') {
        // Outer halo
        ctx.beginPath();
        ctx.arc(x, y, node.radius + 5, 0, Math.PI * 2);
        ctx.fillStyle = isDark ? 'rgba(217, 121, 140, 0.14)' : 'rgba(112, 45, 61, 0.08)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(x, y, node.radius, 0, Math.PI * 2);
        ctx.fillStyle = oxbloodHex;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = surfaceHex;
        ctx.stroke();
      } else if (node.kind === 'hub') {
        ctx.beginPath();
        ctx.arc(x, y, node.radius + 3, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${roseRgb[0]}, ${roseRgb[1]}, ${roseRgb[2]}, 0.55)`;
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(x, y, node.radius, 0, Math.PI * 2);
        ctx.fillStyle = surfaceHex;
        ctx.fill();
        ctx.strokeStyle = hubStrokeHex;
        ctx.lineWidth = 1.25;
        ctx.stroke();
      } else {
        // Recipient arrival geometry pulse
        if (node.arrivalPulse > 0.02) {
          const pulseR = node.radius + (1 - node.arrivalPulse) * 14;
          ctx.beginPath();
          ctx.arc(x, y, pulseR, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${roseRgb[0]}, ${roseRgb[1]}, ${roseRgb[2]}, ${node.arrivalPulse * 0.65})`;
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(x, y, node.radius + 3.5, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${roseRgb[0]}, ${roseRgb[1]}, ${roseRgb[2]}, 0.25)`;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(x, y, node.radius, 0, Math.PI * 2);
        ctx.fillStyle = surfaceHex;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = oxbloodHex;
        ctx.stroke();
      }
    }
  }
}
