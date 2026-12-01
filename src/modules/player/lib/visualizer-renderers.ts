import type { VisualizerModeId, VisualizerTheme } from "./visualizer-modes";

export type VisualizerVariant = "fullscreen" | "preview" | "mini";

export interface OrbitParticle {
  angle: number;
  radiusNorm: number;
  speed: number;
  size: number;
  hueShift: number;
  alpha: number;
}

export interface VisualizerRenderContext {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  variant: VisualizerVariant;
  theme: VisualizerTheme;
  centerRadius: number;
  freq: Uint8Array;
  timeDomain: Uint8Array;
  logBands: Float32Array;
  peakBands: Float32Array;
  bass: number;
  mid: number;
  presence: number;
  treble: number;
  energy: number;
  beat: number;
  zeroCrossing: number;
  time: number;
  dt: number;
  accentHex: string;
  isPlaying: boolean;
  particles: OrbitParticle[];
}

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

interface Palette {
  primary: RgbColor;
  secondary: RgbColor;
  tertiary: RgbColor;
  highlight: RgbColor;
}

interface PerimeterSample {
  x: number;
  y: number;
  nx: number;
  ny: number;
}

function seededFraction(index: number, salt: number): number {
  const x = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function createOrbitParticles(count = 128): OrbitParticle[] {
  const list: OrbitParticle[] = [];
  for (let i = 0; i < count; i++) {
    list.push({
      angle: (i / count) * Math.PI * 2 + seededFraction(i, 1) * 0.25,
      radiusNorm: seededFraction(i, 2),
      speed: 0.045 + seededFraction(i, 3) * 0.14,
      size: 1.3 + seededFraction(i, 4) * 2.8,
      hueShift: (seededFraction(i, 5) - 0.5) * 40,
      alpha: 0.4 + seededFraction(i, 6) * 0.6,
    });
  }
  return list;
}

function hexToRgb(hex: string): RgbColor {
  const clean = hex.replace("#", "").trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return { r: r || 129, g: g || 140, b: b || 248 };
  }
  if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return { r, g, b };
    }
  }
  return { r: 129, g: 140, b: 248 };
}

function rgba(c: RgbColor, alpha: number): string {
  return `rgba(${c.r}, ${c.g}, ${c.b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

function shiftColor(c: RgbColor, dr: number, dg: number, db: number): RgbColor {
  return {
    r: Math.max(16, Math.min(255, Math.round(c.r + dr))),
    g: Math.max(16, Math.min(255, Math.round(c.g + dg))),
    b: Math.max(16, Math.min(255, Math.round(c.b + db))),
  };
}

function deepenForLight(c: RgbColor): RgbColor {
  const luma = 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
  if (luma <= 140) return c;
  const factor = 140 / luma;
  return {
    r: Math.max(16, Math.round(c.r * factor)),
    g: Math.max(16, Math.round(c.g * factor)),
    b: Math.max(16, Math.round(c.b * factor)),
  };
}

function buildPalette(accentHex: string, theme: VisualizerTheme): Palette {
  const base = hexToRgb(accentHex);
  const primary = theme === "light" ? deepenForLight(base) : base;
  const secondary = theme === "light"
    ? deepenForLight(shiftColor(primary, -34, 38, 62))
    : shiftColor(primary, 32, 68, 92);
  const tertiary = theme === "light"
    ? deepenForLight(shiftColor(primary, 52, -26, 44))
    : shiftColor(primary, 64, -18, 56);
  const highlight = theme === "light"
    ? { r: 24, g: 24, b: 27 }
    : { r: 248, g: 250, b: 252 };

  return { primary, secondary, tertiary, highlight };
}

function pickCycleColor(palette: Palette, index: number): RgbColor {
  const slot = index % 3;
  if (slot === 0) return palette.primary;
  if (slot === 1) return palette.secondary;
  return palette.tertiary;
}

function sampleLogBand(bands: Float32Array, norm: number): number {
  if (bands.length === 0) return 0;
  const clamped = Math.max(0, Math.min(1, norm));
  const exact = clamped * (bands.length - 1);
  const i0 = Math.floor(exact);
  const i1 = Math.min(bands.length - 1, i0 + 1);
  const frac = exact - i0;
  return bands[i0] * (1 - frac) + bands[i1] * frac;
}

function sampleWave(timeDomain: Uint8Array, zeroCrossing: number, norm: number): number {
  if (timeDomain.length === 0) return 0;
  const span = Math.min(timeDomain.length - zeroCrossing - 1, 768);
  if (span <= 8) return 0;
  const idx = zeroCrossing + Math.floor(Math.max(0, Math.min(1, norm)) * span);
  return (timeDomain[idx] - 128) / 128;
}

function traceClosedSmooth(ctx: CanvasRenderingContext2D, points: { x: number; y: number }[]): void {
  const len = points.length;
  if (len < 3) return;
  const firstMidX = (points[len - 1].x + points[0].x) / 2;
  const firstMidY = (points[len - 1].y + points[0].y) / 2;
  ctx.beginPath();
  ctx.moveTo(firstMidX, firstMidY);
  for (let i = 0; i < len; i++) {
    const p0 = points[i];
    const p1 = points[(i + 1) % len];
    ctx.quadraticCurveTo(p0.x, p0.y, (p0.x + p1.x) / 2, (p0.y + p1.y) / 2);
  }
  ctx.closePath();
}

function pointOnPerimeter(tRaw: number, width: number, height: number): PerimeterSample {
  const t = ((tRaw % 1) + 1) % 1;
  const perim = 2 * (width + height);
  const d = t * perim;

  if (d <= width) {
    return { x: d, y: 0, nx: 0, ny: 1 };
  }
  if (d <= width + height) {
    return { x: width, y: d - width, nx: -1, ny: 0 };
  }
  if (d <= 2 * width + height) {
    return { x: width - (d - width - height), y: height, nx: 0, ny: -1 };
  }
  return { x: 0, y: height - (d - 2 * width - height), nx: 1, ny: 0 };
}

function drawEdgeLinearGlow(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  color: RgbColor,
  alpha: number,
): void {
  const grad = ctx.createLinearGradient(x0, y0, x1, y1);
  grad.addColorStop(0, rgba(color, alpha));
  grad.addColorStop(0.55, rgba(color, alpha * 0.24));
  grad.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = grad;
  ctx.fillRect(rx, ry, rw, rh);
}

// ============================================================================
// EDGE / PERIMETER VISUALIZERS (anchored strictly around viewport borders/corners)
// ============================================================================

// E1. PERIMETER AMBILIGHT: Full 4-edge inward Ambilight + contour wave + peak needles
function renderPerimeterAmbilight(rc: VisualizerRenderContext, palette: Palette): void {
  const { ctx, width, height, bass, mid, treble, beat, time, logBands, peakBands } = rc;
  const isFull = rc.variant === "fullscreen";
  const maxReach = Math.min(width, height) * (isFull ? 0.2 : 0.28);
  const glowDepth = maxReach * (0.55 + bass * 0.45 + beat * 0.35);

  // 4-edge inward Ambilight wash
  drawEdgeLinearGlow(ctx, 0, 0, 0, glowDepth, 0, 0, width, glowDepth, palette.primary, 0.28 + beat * 0.22);
  drawEdgeLinearGlow(ctx, 0, height, 0, height - glowDepth, 0, height - glowDepth, width, glowDepth, palette.secondary, 0.28 + beat * 0.22);
  drawEdgeLinearGlow(ctx, 0, 0, glowDepth, 0, 0, 0, glowDepth, height, palette.tertiary, 0.24 + mid * 0.2);
  drawEdgeLinearGlow(ctx, width, 0, width - glowDepth, 0, width - glowDepth, 0, glowDepth, height, palette.primary, 0.24 + treble * 0.22);

  // Continuous closed inward frequency wave around the entire viewport perimeter
  const waveCount = isFull ? 160 : 88;
  const wavePts: { x: number; y: number }[] = [];
  const shift = time * 0.04;
  for (let i = 0; i < waveCount; i++) {
    const t = i / waveCount;
    const bandNorm = Math.abs(((t * 4 + shift) % 1) * 2 - 1);
    const mag = sampleLogBand(logBands, bandNorm);
    const pos = pointOnPerimeter(t, width, height);
    const depth = 6 + mag * maxReach * (0.72 + beat * 0.32);
    wavePts.push({
      x: pos.x + pos.nx * depth,
      y: pos.y + pos.ny * depth,
    });
  }

  traceClosedSmooth(ctx, wavePts);
  ctx.strokeStyle = rgba(palette.secondary, 0.52 + beat * 0.32);
  ctx.lineWidth = isFull ? 2.2 : 1.5;
  ctx.stroke();

  // Inward precision equalizer bars + floating peak beads along all 4 edges
  const barCount = isFull ? 112 : 64;
  for (let i = 0; i < barCount; i++) {
    const t = i / barCount;
    const mirrorNorm = Math.abs(((t * 4) % 1) * 2 - 1);
    const mag = sampleLogBand(logBands, mirrorNorm);
    const peak = sampleLogBand(peakBands, mirrorNorm);
    const pos = pointOnPerimeter(t, width, height);
    const len = 4 + Math.pow(mag, 1.05) * maxReach * (0.8 + beat * 0.28);
    const peakLen = 4 + Math.pow(peak, 1.05) * maxReach * (0.8 + beat * 0.28);

    const x2 = pos.x + pos.nx * len;
    const y2 = pos.y + pos.ny * len;
    const grad = ctx.createLinearGradient(pos.x, pos.y, x2, y2);
    grad.addColorStop(0, rgba(palette.primary, 0.92));
    grad.addColorStop(1, rgba(palette.tertiary, 0.95));

    ctx.strokeStyle = grad;
    ctx.lineWidth = isFull ? 3.2 : 2.1;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    if (isFull && peak > 0.08) {
      ctx.fillStyle = rgba(palette.highlight, 0.8);
      ctx.beginPath();
      ctx.arc(pos.x + pos.nx * (peakLen + 5), pos.y + pos.ny * (peakLen + 5), 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// E2. CORNER SHOCKWAVE: Kinetic laser fans & expanding pulses fired strictly from the 4 corners
function renderCornerFan(
  rc: VisualizerRenderContext,
  cx: number,
  cy: number,
  startAngle: number,
  cornerIdx: number,
  palette: Palette,
): void {
  const { ctx, width, height, bass, beat, time, logBands } = rc;
  const isFull = rc.variant === "fullscreen";
  const maxReach = Math.min(width, height) * (isFull ? 0.42 : 0.48);
  const rays = isFull ? 18 : 11;

  // Expanding corner beat shockwaves
  const ringCount = 3;
  for (let r = 0; r < ringCount; r++) {
    const phase = (time * (0.45 + bass * 0.55) + r / ringCount + cornerIdx * 0.25) % 1;
    const radius = 16 + phase * maxReach * (0.82 + beat * 0.24);
    const fade = (1 - phase) * (0.42 + beat * 0.42);
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startAngle, startAngle + Math.PI / 2);
    ctx.strokeStyle = rgba(pickCycleColor(palette, cornerIdx + r), fade);
    ctx.lineWidth = isFull ? 2.4 * (1 - phase * 0.5) : 1.6;
    ctx.stroke();
  }

  // Corner vector spectrum fan
  for (let i = 0; i < rays; i++) {
    const frac = i / (rays - 1);
    const angle = startAngle + frac * (Math.PI / 2);
    const band = sampleLogBand(logBands, frac);
    const len = 18 + band * maxReach * (0.88 + beat * 0.34);
    const ex = cx + Math.cos(angle) * len;
    const ey = cy + Math.sin(angle) * len;

    const grad = ctx.createLinearGradient(cx, cy, ex, ey);
    grad.addColorStop(0, rgba(palette.highlight, 0.72));
    grad.addColorStop(0.35, rgba(pickCycleColor(palette, cornerIdx), 0.88));
    grad.addColorStop(1, rgba(palette.tertiary, 0.05));

    ctx.strokeStyle = grad;
    ctx.lineWidth = isFull ? 2.6 : 1.8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
  }
}

function renderCornerShockwave(rc: VisualizerRenderContext, palette: Palette): void {
  const { width, height } = rc;
  const corners = [
    { x: 0, y: 0, start: 0 },
    { x: width, y: 0, start: Math.PI / 2 },
    { x: width, y: height, start: Math.PI },
    { x: 0, y: height, start: Math.PI * 1.5 },
  ];
  for (let c = 0; c < corners.length; c++) {
    renderCornerFan(rc, corners[c].x, corners[c].y, corners[c].start, c, palette);
  }
}

// E3. CURTAIN AURORA: Volumetric northern-light curtains draping inward from top, bottom, and side edges
function drawEdgeCurtainRibbon(
  rc: VisualizerRenderContext,
  isHorizontal: boolean,
  isNearEdge: boolean,
  layer: number,
  color: RgbColor,
): void {
  const { ctx, width, height, bass, mid, treble, beat, time, logBands } = rc;
  const isFull = rc.variant === "fullscreen";
  const span = isHorizontal ? width : height;
  const crossSpan = isHorizontal ? height : width;
  const maxDepth = crossSpan * (isFull ? 0.24 : 0.32);
  const steps = 64;
  const sign = isNearEdge ? 1 : -1;
  const edgeCoord = isNearEdge ? 0 : crossSpan;

  ctx.beginPath();
  ctx.moveTo(isHorizontal ? 0 : edgeCoord, isHorizontal ? edgeCoord : 0);

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const band = sampleLogBand(logBands, Math.abs(t * 2 - 1));
    const ripple = Math.sin(t * Math.PI * (3 + layer) + time * (0.9 + layer * 0.28) * sign) * (10 + mid * 22);
    const shimmer = Math.cos(t * Math.PI * 7 - time * 1.4) * (4 + treble * 14);
    const depth = Math.max(8, maxDepth * (0.28 + layer * 0.2) + band * maxDepth * (0.65 + bass * 0.35 + beat * 0.25) + ripple + shimmer);
    const along = t * span;
    const inward = edgeCoord + sign * depth;
    if (isHorizontal) ctx.lineTo(along, inward);
    else ctx.lineTo(inward, along);
  }

  ctx.lineTo(isHorizontal ? span : edgeCoord, isHorizontal ? edgeCoord : span);
  ctx.closePath();

  const grad = isHorizontal
    ? ctx.createLinearGradient(0, edgeCoord, 0, edgeCoord + sign * maxDepth * 1.2)
    : ctx.createLinearGradient(edgeCoord, 0, edgeCoord + sign * maxDepth * 1.2, 0);
  grad.addColorStop(0, rgba(color, 0.36 + beat * 0.16));
  grad.addColorStop(0.6, rgba(color, 0.14 + bass * 0.1));
  grad.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle = rgba(color, 0.35 + beat * 0.25);
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function renderCurtainAurora(rc: VisualizerRenderContext, palette: Palette): void {
  const layers = rc.variant === "fullscreen" ? 3 : 2;
  for (let l = 0; l < layers; l++) {
    drawEdgeCurtainRibbon(rc, true, true, l, pickCycleColor(palette, l));
    drawEdgeCurtainRibbon(rc, true, false, l, pickCycleColor(palette, l + 1));
    drawEdgeCurtainRibbon(rc, false, true, l, pickCycleColor(palette, l + 2));
    drawEdgeCurtainRibbon(rc, false, false, l, pickCycleColor(palette, l));
  }
}

// E4. HORIZON LASER: 3D perspective architectural border grids & sweeping corner stage spotlights
function computePerspectiveRay(
  edge: "top" | "bottom" | "left" | "right",
  t: number,
  lift: number,
  width: number,
  height: number,
  insetX: number,
  insetY: number,
): { ox: number; oy: number; ix: number; iy: number } {
  if (edge === "top") {
    return {
      ox: t * width,
      oy: 0,
      ix: insetX + t * (width - insetX * 2),
      iy: insetY - lift * 0.5,
    };
  }
  if (edge === "bottom") {
    return {
      ox: t * width,
      oy: height,
      ix: insetX + t * (width - insetX * 2),
      iy: height - insetY + lift * 0.5,
    };
  }
  if (edge === "left") {
    return {
      ox: 0,
      oy: t * height,
      ix: insetX - lift * 0.5,
      iy: insetY + t * (height - insetY * 2),
    };
  }
  return {
    ox: width,
    oy: t * height,
    ix: width - insetX + lift * 0.5,
    iy: insetY + t * (height - insetY * 2),
  };
}

function drawPerspectiveWall(
  rc: VisualizerRenderContext,
  edge: "top" | "bottom" | "left" | "right",
  insetX: number,
  insetY: number,
  palette: Palette,
): void {
  const { ctx, width, height, bass, beat, time, logBands } = rc;
  const cx = width / 2;
  const cy = height / 2;
  const innerW = cx - insetX;
  const innerH = cy - insetY;
  const rays = 12;

  for (let i = 0; i <= rays; i++) {
    const t = i / rays;
    const band = sampleLogBand(logBands, Math.abs(t * 2 - 1));
    const lift = band * 18 + beat * 8;
    const ray = computePerspectiveRay(edge, t, lift, width, height, insetX, insetY);

    ctx.strokeStyle = rgba(palette.primary, 0.2 + band * 0.45 + beat * 0.16);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(ray.ox, ray.oy);
    ctx.lineTo(ray.ix, ray.iy);
    ctx.stroke();
  }

  // Scrolling depth cross-lines marching along the border corridor
  const depthCount = 5;
  for (let d = 0; d < depthCount; d++) {
    const p = ((d / depthCount) + time * (0.28 + bass * 0.4)) % 1;
    const k = p * p;
    const left = insetX * k;
    const right = width - insetX * k;
    const top = insetY * k;
    const bottom = height - insetY * k;
    ctx.strokeStyle = rgba(palette.secondary, (1 - p * 0.4) * (0.22 + bass * 0.35));
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    if (edge === "top") {
      ctx.moveTo(left, top);
      ctx.lineTo(right, top);
    }
    else if (edge === "bottom") {
      ctx.moveTo(left, bottom);
      ctx.lineTo(right, bottom);
    }
    else if (edge === "left") {
      ctx.moveTo(left, top);
      ctx.lineTo(left, bottom);
    }
    else if (innerW > 0 && innerH > 0) {
      ctx.moveTo(right, top);
      ctx.lineTo(right, bottom);
    }
    ctx.stroke();
  }
}

function drawCornerStageBeams(rc: VisualizerRenderContext, palette: Palette): void {
  const { ctx, width, height, treble, beat, time } = rc;
  const beamLen = Math.min(width, height) * 0.55;
  const anchors = [
    { x: 0, y: 0, base: Math.PI * 0.25 },
    { x: width, y: 0, base: Math.PI * 0.75 },
    { x: width, y: height, base: Math.PI * 1.25 },
    { x: 0, y: height, base: Math.PI * 1.75 },
  ];

  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i];
    const sweep = Math.sin(time * 1.35 + i * 1.57) * (0.26 + treble * 0.16);
    const angle = a.base + sweep;
    const spread = 0.09 + beat * 0.08;

    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(a.x + Math.cos(angle - spread) * beamLen, a.y + Math.sin(angle - spread) * beamLen);
    ctx.lineTo(a.x + Math.cos(angle + spread) * beamLen, a.y + Math.sin(angle + spread) * beamLen);
    ctx.closePath();

    const grad = ctx.createRadialGradient(a.x, a.y, 4, a.x, a.y, beamLen);
    grad.addColorStop(0, rgba(palette.highlight, 0.34 + beat * 0.24));
    grad.addColorStop(0.55, rgba(pickCycleColor(palette, i), 0.14 + beat * 0.12));
    grad.addColorStop(1, rgba(palette.primary, 0));
    ctx.fillStyle = grad;
    ctx.fill();
  }
}

function renderHorizonLaser(rc: VisualizerRenderContext, palette: Palette): void {
  const { width, height } = rc;
  const insetX = width * (rc.variant === "fullscreen" ? 0.24 : 0.26);
  const insetY = height * (rc.variant === "fullscreen" ? 0.22 : 0.24);

  drawPerspectiveWall(rc, "top", insetX, insetY, palette);
  drawPerspectiveWall(rc, "bottom", insetX, insetY, palette);
  drawPerspectiveWall(rc, "left", insetX, insetY, palette);
  drawPerspectiveWall(rc, "right", insetX, insetY, palette);
  drawCornerStageBeams(rc, palette);
}

// E5. BORDER LIGHTNING: High-voltage plasma arcs & inward lightning tendrils along the perimeter
function strokeEdgeLightningBolt(
  ctx: CanvasRenderingContext2D,
  pts: { x: number; y: number }[],
  glowColor: RgbColor,
  coreColor: RgbColor,
  widthScale: number,
  alpha: number,
): void {
  if (pts.length < 2) return;
  ctx.beginPath();
  pts.forEach((p, idx) => {
    if (idx === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });

  ctx.strokeStyle = rgba(glowColor, alpha * 0.55);
  ctx.lineWidth = 5 * widthScale;
  ctx.lineJoin = "round";
  ctx.stroke();

  ctx.strokeStyle = rgba(coreColor, alpha);
  ctx.lineWidth = 1.6 * widthScale;
  ctx.stroke();
}

function renderBorderLightning(rc: VisualizerRenderContext, palette: Palette): void {
  const { ctx, width, height, bass, treble, beat, time, logBands } = rc;
  const isFull = rc.variant === "fullscreen";
  const maxJitter = Math.min(width, height) * (isFull ? 0.12 : 0.18);
  const arcs = isFull ? 3 : 2;
  const steps = isFull ? 112 : 64;

  for (let a = 0; a < arcs; a++) {
    const pts: { x: number; y: number }[] = [];
    const offsetSeed = Math.floor(time * (12 + beat * 16)) + a * 31;

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const band = sampleLogBand(logBands, Math.abs(((t * 4) % 1) * 2 - 1));
      const noise = seededFraction(i + offsetSeed, a + 11) - 0.5;
      const pos = pointOnPerimeter(t, width, height);
      const inset = 10 + a * 8 + band * maxJitter * (0.65 + beat * 0.55) + noise * (14 + treble * 24 + beat * 26);
      pts.push({
        x: pos.x + pos.nx * Math.max(4, inset),
        y: pos.y + pos.ny * Math.max(4, inset),
      });
    }

    const color = pickCycleColor(palette, a);
    strokeEdgeLightningBolt(ctx, pts, color, palette.highlight, isFull ? 1 : 0.75, 0.58 + beat * 0.38);
  }

  // Inward lightning forks on beat spikes
  const forkCount = isFull ? 8 : 4;
  for (let f = 0; f < forkCount; f++) {
    const band = sampleLogBand(logBands, f / forkCount);
    if (band + beat * 0.5 < 0.34) continue;
    const tAnchor = (f / forkCount + time * 0.05) % 1;
    const anchor = pointOnPerimeter(tAnchor, width, height);
    const tx = -anchor.ny;
    const ty = anchor.nx;
    const segs = 6;
    const reach = maxJitter * (0.9 + bass * 0.8 + beat * 0.6);
    const bolt: { x: number; y: number }[] = [];
    const stepSeed = Math.floor(time * 18) + f * 17;

    for (let s = 0; s <= segs; s++) {
      const p = s / segs;
      const lateral = (seededFraction(s + stepSeed, f + 3) - 0.5) * 32 * p;
      bolt.push({
        x: anchor.x + anchor.nx * (reach * p) + tx * lateral,
        y: anchor.y + anchor.ny * (reach * p) + ty * lateral,
      });
    }

    strokeEdgeLightningBolt(ctx, bolt, palette.secondary, palette.highlight, 0.85, 0.45 + beat * 0.5);
  }
}

// E6. EDGE VORTEX RIBBONS: High-speed orbital ribbons & comet streams hugging the outer perimeter
function renderEdgeVortexRibbons(rc: VisualizerRenderContext, palette: Palette): void {
  const { ctx, width, height, bass, mid, beat, energy, time, dt, logBands, particles } = rc;
  const cx = width / 2;
  const cy = height / 2;
  const isFull = rc.variant === "fullscreen";
  const rx = width * 0.44;
  const ry = height * 0.43;
  const ribbonCount = isFull ? 4 : 3;
  const points = 96;

  for (let r = 0; r < ribbonCount; r++) {
    const pts: { x: number; y: number }[] = [];
    const color = pickCycleColor(palette, r);
    const scale = 0.86 + r * 0.048;

    for (let i = 0; i < points; i++) {
      const a = (i / points) * Math.PI * 2;
      const band = sampleLogBand(logBands, Math.abs((i / points) * 2 - 1));
      const swirl = Math.sin(a * (4 + r) - time * (1.4 + r * 0.35)) * (12 + mid * 20);
      const pulse = band * (26 + bass * 28 + beat * 20);
      const squirclePow = 0.82;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      const sx = Math.sign(cosA) * Math.pow(Math.abs(cosA), squirclePow);
      const sy = Math.sign(sinA) * Math.pow(Math.abs(sinA), squirclePow);
      pts.push({
        x: cx + sx * (rx * scale + pulse + swirl),
        y: cy + sy * (ry * scale + pulse + swirl),
      });
    }

    traceClosedSmooth(ctx, pts);
    ctx.strokeStyle = rgba(color, 0.42 + energy * 0.4 + beat * 0.25);
    ctx.lineWidth = isFull ? 2.4 - r * 0.3 : 1.5;
    ctx.stroke();
  }

  // Perimeter comet streams orbiting fast around the edges
  const orbitStep = (0.35 + energy * 1.4 + beat * 1.8) * dt;
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    p.angle += p.speed * 5.2 * orbitStep * (i % 2 === 0 ? 1 : -0.75);
    const band = sampleLogBand(logBands, (i % 32) / 31);
    const trackScale = 0.82 + p.radiusNorm * 0.16;
    const cosA = Math.cos(p.angle);
    const sinA = Math.sin(p.angle);
    const x = cx + Math.sign(cosA) * Math.pow(Math.abs(cosA), 0.82) * rx * trackScale;
    const y = cy + Math.sign(sinA) * Math.pow(Math.abs(sinA), 0.82) * ry * trackScale;
    const rad = p.size * (0.75 + band * 0.9 + beat * 0.65);

    ctx.fillStyle = rgba(pickCycleColor(palette, i), p.alpha * (0.5 + energy * 0.5));
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ============================================================================
// CORE / CENTER VISUALIZERS
// ============================================================================

function drawMiniBars(rc: VisualizerRenderContext, palette: Palette): void {
  const { ctx, width, height, time, beat, isPlaying, logBands } = rc;
  const bars = 5;
  const gap = 2.5;
  const barWidth = Math.max(2, (width - gap * (bars - 1)) / bars);

  for (let i = 0; i < bars; i++) {
    const norm = sampleLogBand(logBands, (i + 0.35) / bars);
    const idleWave = 0.24 + 0.14 * Math.sin(time * 3.1 + i * 0.9);
    const level = isPlaying ? Math.max(0.2, norm * 0.98 + beat * 0.16) : idleWave;
    const barH = Math.max(3, height * Math.min(1, level));
    const x = i * (barWidth + gap);
    const y = (height - barH) / 2;

    const grad = ctx.createLinearGradient(0, y, 0, y + barH);
    grad.addColorStop(0, rgba(palette.secondary, 0.95));
    grad.addColorStop(1, rgba(palette.primary, 0.9));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(x, y, barWidth, barH, barWidth / 2);
    ctx.fill();
  }
}

function renderHaloPulse(rc: VisualizerRenderContext, palette: Palette): void {
  const { ctx, width, height, centerRadius, bass, mid, beat, time, logBands, timeDomain, zeroCrossing } = rc;
  const cx = width / 2;
  const cy = height / 2;
  const maxR = Math.min(width, height) * 0.48;
  const baseR = centerRadius > 0 ? centerRadius : Math.min(width, height) * 0.18;

  const glowR = baseR + (maxR - baseR) * (0.45 + bass * 0.48 + beat * 0.24);
  const ambient = ctx.createRadialGradient(cx, cy, baseR * 0.45, cx, cy, glowR);
  ambient.addColorStop(0, rgba(palette.primary, 0.24 + beat * 0.22));
  ambient.addColorStop(0.55, rgba(palette.secondary, 0.12 + mid * 0.12));
  ambient.addColorStop(1, rgba(palette.primary, 0));
  ctx.fillStyle = ambient;
  ctx.beginPath();
  ctx.arc(cx, cy, glowR, 0, Math.PI * 2);
  ctx.fill();

  const ringCount = rc.variant === "fullscreen" ? 6 : 4;
  const pointCount = 72;
  for (let r = 0; r < ringCount; r++) {
    const progress = r / ringCount;
    const bandSlice = sampleLogBand(logBands, progress * 0.78);
    const baseRingR = baseR + 12 + progress * (maxR - baseR - 18) * (0.72 + bass * 0.24 + beat * 0.12);
    const pts: { x: number; y: number }[] = [];
    const rotShift = time * 0.08 * (r % 2 === 0 ? 1 : -1);

    for (let i = 0; i < pointCount; i++) {
      const a = (i / pointCount) * Math.PI * 2;
      const mirrorNorm = Math.abs((i / pointCount) * 2 - 1);
      const spec = sampleLogBand(logBands, progress * 0.4 + mirrorNorm * 0.55);
      const wave = sampleWave(timeDomain, zeroCrossing, i / pointCount);
      const rad = baseRingR + spec * (20 + r * 6 + beat * 16) + wave * (8 + mid * 16);
      pts.push({
        x: cx + Math.cos(a + rotShift) * rad,
        y: cy + Math.sin(a + rotShift) * rad,
      });
    }

    traceClosedSmooth(ctx, pts);
    ctx.strokeStyle = rgba(pickCycleColor(palette, r), (1 - progress * 0.55) * (0.34 + bandSlice * 0.55 + beat * 0.22));
    ctx.lineWidth = rc.variant === "fullscreen" ? 2.4 - progress * 0.8 : 1.7;
    ctx.stroke();
  }
}

function renderSpectrumCrown(rc: VisualizerRenderContext, palette: Palette): void {
  const { ctx, width, height, centerRadius, bass, beat, time, logBands, peakBands } = rc;
  const cx = width / 2;
  const cy = height / 2;
  const minDim = Math.min(width, height);
  const innerR = centerRadius > 0 ? centerRadius + 10 + beat * 8 : minDim * 0.21;
  const maxBarLen = Math.max(24, minDim * 0.46 - innerR);
  const barCount = rc.variant === "fullscreen" ? 96 : 56;
  const half = barCount / 2;

  ctx.beginPath();
  ctx.arc(cx, cy, innerR - 4, 0, Math.PI * 2);
  ctx.strokeStyle = rgba(palette.primary, 0.4 + beat * 0.48);
  ctx.lineWidth = 2 + bass * 3;
  ctx.stroke();

  const rotation = time * 0.12;
  for (let i = 0; i < barCount; i++) {
    const mirrorIdx = i < half ? i : barCount - 1 - i;
    const binNorm = mirrorIdx / (half - 1);
    const mag = sampleLogBand(logBands, binNorm);
    const peak = sampleLogBand(peakBands, binNorm);

    const barLen = 5 + Math.pow(mag, 1.05) * maxBarLen * (0.88 + beat * 0.24);
    const peakLen = 5 + Math.pow(peak, 1.05) * maxBarLen * (0.88 + beat * 0.24);

    const angle = (i / barCount) * Math.PI * 2 - Math.PI / 2 + rotation;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const x1 = cx + cos * innerR;
    const y1 = cy + sin * innerR;
    const x2 = cx + cos * (innerR + barLen);
    const y2 = cy + sin * (innerR + barLen);

    const grad = ctx.createLinearGradient(x1, y1, x2, y2);
    grad.addColorStop(0, rgba(palette.primary, 0.88));
    grad.addColorStop(0.65, rgba(palette.secondary, 0.94));
    grad.addColorStop(1, rgba(palette.tertiary, 0.96));

    ctx.strokeStyle = grad;
    ctx.lineWidth = rc.variant === "fullscreen" ? 3.2 : 2.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    if (rc.variant === "fullscreen" && peak > 0.08) {
      const px = cx + cos * (innerR + peakLen + 5);
      const py = cy + sin * (innerR + peakLen + 5);
      ctx.fillStyle = rgba(palette.highlight, 0.72);
      ctx.beginPath();
      ctx.arc(px, py, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function getPrismLayerColor(palette: Palette, layer: number): RgbColor {
  if (layer === 0) return palette.highlight;
  return layer % 2 === 1 ? palette.primary : palette.secondary;
}

function getPrismLineWidth(isScopeLine: boolean, variant: VisualizerVariant): number {
  if (isScopeLine) return variant === "fullscreen" ? 2.6 : 1.8;
  return variant === "fullscreen" ? 2.2 : 1.6;
}

function drawPrismBandRibbon(
  rc: VisualizerRenderContext,
  layer: number,
  layers: number,
  ampScale: number,
  palette: Palette,
): void {
  const { ctx, width, height, centerRadius, treble, beat, time, timeDomain, zeroCrossing, logBands } = rc;
  const cy = height / 2;
  const color = getPrismLayerColor(palette, layer);
  const points = 88;
  const isScopeLine = layer === 0;

  ctx.beginPath();
  for (let i = 0; i <= points; i++) {
    const xNorm = i / points;
    const x = xNorm * width;
    const distFromCenter = Math.abs(x - width / 2);
    const centerAtten = centerRadius > 0 && distFromCenter < centerRadius * 0.95 ? 0.38 : 1;
    const edgeTaper = Math.sin(xNorm * Math.PI);

    let displacement: number;
    if (isScopeLine) {
      displacement = sampleWave(timeDomain, zeroCrossing, xNorm) * ampScale * 1.15;
    }
    else {
      const freqBand = sampleLogBand(logBands, Math.abs(xNorm - 0.5) * 1.85);
      const sway = Math.sin(xNorm * Math.PI * (2 + layer) + time * (1.1 + layer * 0.35) + layer * 1.3) * 0.25;
      const polarity = layer % 2 === 0 ? 1 : -1;
      displacement = (freqBand * polarity * 0.92 + sway * freqBand) * ampScale;
    }

    const y = cy + displacement * edgeTaper * centerAtten;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }

  const alpha = isScopeLine ? 0.85 : 0.32 + (1 - layer / layers) * (0.45 + treble * 0.25);
  ctx.strokeStyle = rgba(color, alpha);
  ctx.lineWidth = getPrismLineWidth(isScopeLine, rc.variant);
  ctx.stroke();

  if (!isScopeLine) {
    ctx.lineTo(width, cy);
    ctx.lineTo(0, cy);
    ctx.closePath();
    ctx.fillStyle = rgba(color, 0.045 + beat * 0.045);
    ctx.fill();
  }
}

function renderPrismWave(rc: VisualizerRenderContext, palette: Palette): void {
  const { height, bass, beat } = rc;
  const layers = rc.variant === "fullscreen" ? 5 : 3;
  const ampScale = height * 0.23 * (0.6 + bass * 0.65 + beat * 0.38);

  for (let layer = layers - 1; layer >= 0; layer--) {
    drawPrismBandRibbon(rc, layer, layers, ampScale, palette);
  }
}

function drawConstellationLink(
  rc: VisualizerRenderContext,
  particles: OrbitParticle[],
  index: number,
  x: number,
  y: number,
  minR: number,
  maxR: number,
  color: RgbColor,
): void {
  const { ctx, width, height, beat } = rc;
  const cx = width / 2;
  const cy = height / 2;
  const prev = particles[(index + 7) % particles.length];
  const pr = minR + prev.radiusNorm * (maxR - minR);
  const px = cx + Math.cos(prev.angle) * pr;
  const py = cy + Math.sin(prev.angle) * pr;
  const dist = Math.hypot(x - px, y - py);
  if (dist >= 155) return;

  ctx.strokeStyle = rgba(color, (1 - dist / 155) * 0.26 * (0.55 + beat));
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(px, py);
  ctx.stroke();
}

function renderKineticOrbit(rc: VisualizerRenderContext, palette: Palette): void {
  const { ctx, width, height, centerRadius, bass, mid, beat, energy, dt, logBands, particles } = rc;
  const cx = width / 2;
  const cy = height / 2;
  const minR = centerRadius > 0 ? centerRadius + 14 : Math.min(width, height) * 0.15;
  const maxR = Math.hypot(cx, cy) * 0.96;
  const radialSpeed = (0.35 + energy * 1.9 + beat * 2.8) * dt;
  const angularSpeed = (0.14 + mid * 0.65) * dt;

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    p.radiusNorm += p.speed * radialSpeed;
    p.angle += angularSpeed * (i % 2 === 0 ? 1 : 0.72);
    if (p.radiusNorm > 1) p.radiusNorm = 0.02;

    const bandLevel = sampleLogBand(logBands, (i % 32) / 31);
    const r = minR + p.radiusNorm * (maxR - minR);
    const x = cx + Math.cos(p.angle) * r;
    const y = cy + Math.sin(p.angle) * r;
    const size = p.size * (0.8 + bandLevel * 0.85 + beat * 0.75 + bass * 0.35);
    const fade = Math.sin(p.radiusNorm * Math.PI);

    ctx.fillStyle = rgba(pickCycleColor(palette, i), p.alpha * fade * (0.5 + energy * 0.55));
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();

    if (rc.variant === "fullscreen" && i % 3 === 0) {
      drawConstellationLink(rc, particles, i, x, y, minR, maxR, palette.secondary);
    }
  }
}

function renderAuroraSilk(rc: VisualizerRenderContext, palette: Palette): void {
  const { ctx, width, height, centerRadius, bass, mid, presence, beat, time, logBands } = rc;
  const cx = width / 2;
  const cy = height / 2;
  const minDim = Math.min(width, height);
  const baseR = centerRadius > 0 ? centerRadius + 14 : minDim * 0.2;
  const reach = minDim * 0.48 - baseR;
  const petals = rc.variant === "fullscreen" ? 5 : 3;
  const points = 64;

  for (let p = 0; p < petals; p++) {
    const pNorm = p / petals;
    const color = pickCycleColor(palette, p);
    const pts: { x: number; y: number }[] = [];

    for (let i = 0; i < points; i++) {
      const a = (i / points) * Math.PI * 2;
      const mirror = Math.abs((i / points) * 2 - 1);
      const band = sampleLogBand(logBands, (mirror * 0.7 + pNorm * 0.3) % 1);
      const flow = Math.sin(a * (3 + (p % 2)) + time * (0.55 + p * 0.14) * (p % 2 === 0 ? 1 : -1));
      const r = baseR + reach * (0.3 + pNorm * 0.54)
        + band * (32 + bass * 38 + beat * 24)
        + flow * (12 + mid * 20 + presence * 16);

      pts.push({
        x: cx + Math.cos(a) * r,
        y: cy + Math.sin(a) * r,
      });
    }

    traceClosedSmooth(ctx, pts);
    const grad = ctx.createRadialGradient(cx, cy, baseR * 0.7, cx, cy, baseR + reach);
    grad.addColorStop(0, rgba(color, 0.03));
    grad.addColorStop(0.72, rgba(color, 0.16 + beat * 0.12));
    grad.addColorStop(1, rgba(color, 0.02));
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.strokeStyle = rgba(color, 0.38 + (1 - pNorm) * 0.34 + beat * 0.2);
    ctx.lineWidth = rc.variant === "fullscreen" ? 2.0 : 1.4;
    ctx.stroke();
  }
}

function drawGyroArc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  startAngle: number,
  span: number,
  color: RgbColor,
  alpha: number,
  lineWidth: number,
): void {
  ctx.beginPath();
  ctx.arc(cx, cy, radius, startAngle, startAngle + span);
  ctx.strokeStyle = rgba(color, alpha);
  ctx.lineWidth = lineWidth;
  ctx.lineCap = "round";
  ctx.stroke();
}

function renderVinylGyro(rc: VisualizerRenderContext, palette: Palette): void {
  const { ctx, width, height, centerRadius, bass, mid, treble, beat, time, logBands } = rc;
  const cx = width / 2;
  const cy = height / 2;
  const minDim = Math.min(width, height);
  const innerR = centerRadius > 0 ? centerRadius + 14 : minDim * 0.2;
  const spanR = Math.max(24, minDim * 0.46 - innerR);

  ctx.beginPath();
  ctx.arc(cx, cy, innerR + beat * 12, 0, Math.PI * 2);
  ctx.strokeStyle = rgba(palette.primary, 0.35 + bass * 0.5);
  ctx.lineWidth = 2 + bass * 2.5;
  ctx.stroke();

  const ringCount = rc.variant === "fullscreen" ? 5 : 3;
  for (let r = 0; r < ringCount; r++) {
    const progress = (r + 1) / (ringCount + 1);
    const radius = innerR + spanR * progress;
    const band = sampleLogBand(logBands, progress * 0.85);
    const dir = r % 2 === 0 ? 1 : -1;
    const baseAngle = time * (0.35 + r * 0.14) * dir;
    const arcSpan = Math.PI * (0.38 + band * 0.45);
    const color = r % 2 === 0 ? palette.primary : palette.secondary;

    drawGyroArc(ctx, cx, cy, radius, baseAngle, arcSpan, color, 0.45 + band * 0.48, 2.5 + band * 3);
    drawGyroArc(ctx, cx, cy, radius, baseAngle + Math.PI, arcSpan, palette.tertiary, 0.38 + treble * 0.5, 2 + mid * 2.5);
  }

  const ticks = rc.variant === "fullscreen" ? 64 : 40;
  const tickInner = innerR + spanR * 0.86;
  for (let i = 0; i < ticks; i++) {
    const a = (i / ticks) * Math.PI * 2 + time * 0.08;
    const mag = sampleLogBand(logBands, (i % (ticks / 2)) / (ticks / 2));
    const len = 4 + mag * spanR * 0.22;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * tickInner, cy + Math.sin(a) * tickInner);
    ctx.lineTo(cx + Math.cos(a) * (tickInner + len), cy + Math.sin(a) * (tickInner + len));
    ctx.strokeStyle = rgba(i % 4 === 0 ? palette.highlight : palette.secondary, 0.28 + mag * 0.68);
    ctx.lineWidth = i % 4 === 0 ? 2 : 1.2;
    ctx.stroke();
  }
}

function renderNeuralLattice(rc: VisualizerRenderContext, palette: Palette): void {
  const { ctx, width, height, centerRadius, bass, mid, beat, time, logBands } = rc;
  const cx = width / 2;
  const cy = height / 2;
  const minDim = Math.min(width, height);
  const innerR = centerRadius > 0 ? centerRadius + 16 : minDim * 0.2;
  const maxR = Math.max(innerR + 28, minDim * 0.46);
  const layers = rc.variant === "fullscreen" ? 4 : 3;
  const sides = 12;

  const layerPoints: { x: number; y: number }[][] = [];
  for (let l = 0; l < layers; l++) {
    const t = (l + 1) / layers;
    const pts: { x: number; y: number }[] = [];
    const rot = time * (0.14 + l * 0.06) * (l % 2 === 0 ? 1 : -1);

    for (let s = 0; s < sides; s++) {
      const band = sampleLogBand(logBands, ((s + l * 3) % sides) / sides);
      const a = (s / sides) * Math.PI * 2 + rot;
      const r = innerR + (maxR - innerR) * (0.22 + t * 0.65) + band * (18 + beat * 20 + bass * 14);
      pts.push({
        x: cx + Math.cos(a) * r,
        y: cy + Math.sin(a) * r,
      });
    }
    layerPoints.push(pts);

    const color = l % 2 === 0 ? palette.primary : palette.secondary;
    ctx.beginPath();
    pts.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.strokeStyle = rgba(color, 0.42 + mid * 0.35 + beat * 0.25);
    ctx.lineWidth = 1.6;
    ctx.stroke();

    for (let s = 0; s < sides; s++) {
      const mag = sampleLogBand(logBands, s / sides);
      ctx.fillStyle = rgba(s % 2 === 0 ? palette.highlight : palette.tertiary, 0.55 + mag * 0.45);
      ctx.beginPath();
      ctx.arc(pts[s].x, pts[s].y, 2.1 + mag * 3.2 + beat * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  for (let l = 0; l < layers - 1; l++) {
    const aRing = layerPoints[l];
    const bRing = layerPoints[l + 1];
    ctx.strokeStyle = rgba(palette.tertiary, 0.22 + beat * 0.28);
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let s = 0; s < sides; s++) {
      ctx.moveTo(aRing[s].x, aRing[s].y);
      ctx.lineTo(bRing[s].x, bRing[s].y);
    }
    ctx.stroke();
  }
}

function renderLiquidEclipse(rc: VisualizerRenderContext, palette: Palette): void {
  const { ctx, width, height, centerRadius, bass, mid, presence, beat, time, logBands } = rc;
  const cx = width / 2;
  const cy = height / 2;
  const minDim = Math.min(width, height);
  const baseR = centerRadius > 0 ? centerRadius + 16 : minDim * 0.21;
  const reach = Math.max(28, minDim * 0.46 - baseR);
  const blobs = rc.variant === "fullscreen" ? 3 : 2;
  const points = 48;

  for (let b = 0; b < blobs; b++) {
    const bNorm = b / blobs;
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i < points; i++) {
      const a = (i / points) * Math.PI * 2;
      const mirror = Math.abs((i / points) * 2 - 1);
      const band = sampleLogBand(logBands, (mirror * 0.8 + bNorm * 0.2) % 1);
      const wobble1 = Math.sin(a * (3 + b) + time * (1.2 + b * 0.4)) * (10 + bass * 22);
      const wobble2 = Math.cos(a * (5 - b) - time * 1.5) * (6 + mid * 16 + presence * 12);
      const rad = baseR + reach * (0.28 + bNorm * 0.38) + band * (reach * 0.55) + wobble1 + wobble2 + beat * 16;
      pts.push({
        x: cx + Math.cos(a) * rad,
        y: cy + Math.sin(a) * rad,
      });
    }

    traceClosedSmooth(ctx, pts);
    const layerColor = pickCycleColor(palette, b);
    const grad = ctx.createRadialGradient(cx, cy, baseR * 0.85, cx, cy, baseR + reach);
    grad.addColorStop(0, rgba(layerColor, 0.04));
    grad.addColorStop(0.68, rgba(layerColor, 0.22 + beat * 0.14));
    grad.addColorStop(1, rgba(layerColor, 0.02));
    ctx.fillStyle = grad;
    ctx.fill();

    const strokeColor = b === 0 ? palette.highlight : layerColor;
    const strokeAlpha = b === 0 ? 0.42 + beat * 0.35 : 0.48 + beat * 0.25;
    ctx.strokeStyle = rgba(strokeColor, strokeAlpha);
    ctx.lineWidth = rc.variant === "fullscreen" ? 2.4 - b * 0.4 : 1.6;
    ctx.stroke();
  }
}

export function renderVisualizerFrame(mode: VisualizerModeId, rc: VisualizerRenderContext): void {
  const { ctx, width, height, accentHex, variant, theme } = rc;
  ctx.clearRect(0, 0, width, height);

  const palette = buildPalette(accentHex, theme);

  if (variant === "mini") {
    drawMiniBars(rc, palette);
    return;
  }

  switch (mode) {
    case "perimeter-ambilight":
      renderPerimeterAmbilight(rc, palette);
      break;
    case "corner-shockwave":
      renderCornerShockwave(rc, palette);
      break;
    case "curtain-aurora":
      renderCurtainAurora(rc, palette);
      break;
    case "horizon-laser":
      renderHorizonLaser(rc, palette);
      break;
    case "border-lightning":
      renderBorderLightning(rc, palette);
      break;
    case "edge-vortex-ribbons":
      renderEdgeVortexRibbons(rc, palette);
      break;
    case "halo-pulse":
      renderHaloPulse(rc, palette);
      break;
    case "spectrum-crown":
      renderSpectrumCrown(rc, palette);
      break;
    case "prism-wave":
      renderPrismWave(rc, palette);
      break;
    case "kinetic-orbit":
      renderKineticOrbit(rc, palette);
      break;
    case "aurora-silk":
      renderAuroraSilk(rc, palette);
      break;
    case "vinyl-gyro":
      renderVinylGyro(rc, palette);
      break;
    case "neural-lattice":
      renderNeuralLattice(rc, palette);
      break;
    case "liquid-eclipse":
      renderLiquidEclipse(rc, palette);
      break;
  }
}
