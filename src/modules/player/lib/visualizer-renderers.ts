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

export interface VisualizerLyricsContext {
  currentLine: string;
  nextLine: string;
  prevLine: string;
  lineProgress: number;
  trackTitle: string;
  trackArtist: string;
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
  isLightweight?: boolean;
  particles: OrbitParticle[];
  lyrics?: VisualizerLyricsContext;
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

function drawCornerBrackets(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  color: RgbColor,
  alpha: number,
  armLen: number,
  inset: number,
): void {
  ctx.save();
  ctx.strokeStyle = rgba(color, alpha);
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.beginPath();
  // Top-left
  ctx.moveTo(inset, inset + armLen);
  ctx.lineTo(inset, inset);
  ctx.lineTo(inset + armLen, inset);
  // Top-right
  ctx.moveTo(width - inset - armLen, inset);
  ctx.lineTo(width - inset, inset);
  ctx.lineTo(width - inset, inset + armLen);
  // Bottom-right
  ctx.moveTo(width - inset, height - inset - armLen);
  ctx.lineTo(width - inset, height - inset);
  ctx.lineTo(width - inset - armLen, height - inset);
  // Bottom-left
  ctx.moveTo(inset + armLen, height - inset);
  ctx.lineTo(inset, height - inset);
  ctx.lineTo(inset, height - inset - armLen);
  ctx.stroke();
  ctx.restore();
}

// E1. PERIMETER AMBILIGHT: Full 4-edge inward Ambilight + contour wave + batched luminous needles + corner brackets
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
  const waveCount = isFull ? 144 : 80;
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
  ctx.strokeStyle = rgba(palette.secondary, 0.48 + beat * 0.32);
  ctx.lineWidth = isFull ? 2.4 : 1.5;
  ctx.stroke();

  // Batched outer glow stems + crisp inner spectrum needles (zero per-bar gradient churn)
  const barCount = isFull ? 104 : 60;
  const peakDots: { x: number; y: number }[] = [];
  const outerPath = new Path2D();
  const corePath = new Path2D();

  for (let i = 0; i < barCount; i++) {
    const t = i / barCount;
    const mirrorNorm = Math.abs(((t * 4) % 1) * 2 - 1);
    const mag = sampleLogBand(logBands, mirrorNorm);
    const peak = sampleLogBand(peakBands, mirrorNorm);
    const len = 4 + Math.pow(mag, 1.05) * maxReach * (0.8 + beat * 0.28);
    const pos = pointOnPerimeter(t, width, height);

    outerPath.moveTo(pos.x, pos.y);
    outerPath.lineTo(pos.x + pos.nx * len, pos.y + pos.ny * len);

    corePath.moveTo(pos.x, pos.y);
    corePath.lineTo(pos.x + pos.nx * (len * 0.72), pos.y + pos.ny * (len * 0.72));

    if (isFull && peak > 0.08) {
      const peakLen = 4 + Math.pow(peak, 1.05) * maxReach * (0.8 + beat * 0.28);
      peakDots.push({ x: pos.x + pos.nx * (peakLen + 5), y: pos.y + pos.ny * (peakLen + 5) });
    }
  }

  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = rgba(palette.primary, 0.42 + beat * 0.24);
  ctx.lineWidth = isFull ? 5.2 : 3.2;
  ctx.stroke(outerPath);

  ctx.strokeStyle = rgba(palette.tertiary, 0.92);
  ctx.lineWidth = isFull ? 2.1 : 1.4;
  ctx.stroke(corePath);

  if (peakDots.length > 0) {
    ctx.fillStyle = rgba(palette.highlight, 0.85);
    ctx.beginPath();
    for (const pt of peakDots) {
      ctx.moveTo(pt.x + 1.8, pt.y);
      ctx.arc(pt.x, pt.y, 1.8, 0, Math.PI * 2);
    }
    ctx.fill();
  }
  ctx.restore();

  if (isFull) {
    drawCornerBrackets(ctx, width, height, palette.highlight, 0.28 + beat * 0.35, 22 + beat * 12, 12);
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

  // Corner vector spectrum fan (batched outer glow + crisp inner beam + tip stars)
  const rayColor = pickCycleColor(palette, cornerIdx);
  const outerRays = new Path2D();
  const coreRays = new Path2D();
  const tipDots: { x: number; y: number }[] = [];

  for (let i = 0; i < rays; i++) {
    const frac = i / (rays - 1);
    const angle = startAngle + frac * (Math.PI / 2);
    const band = sampleLogBand(logBands, frac);
    const len = 18 + band * maxReach * (0.88 + beat * 0.34);
    const ex = cx + Math.cos(angle) * len;
    const ey = cy + Math.sin(angle) * len;

    outerRays.moveTo(cx, cy);
    outerRays.lineTo(ex, ey);
    coreRays.moveTo(cx, cy);
    coreRays.lineTo(cx + Math.cos(angle) * (len * 0.7), cy + Math.sin(angle) * (len * 0.7));
    if (isFull && band > 0.2) tipDots.push({ x: ex, y: ey });
  }

  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = rgba(rayColor, 0.48 + beat * 0.25);
  ctx.lineWidth = isFull ? 4.4 : 2.8;
  ctx.stroke(outerRays);

  ctx.strokeStyle = rgba(palette.highlight, 0.82);
  ctx.lineWidth = isFull ? 1.6 : 1.1;
  ctx.stroke(coreRays);

  if (tipDots.length > 0) {
    ctx.fillStyle = rgba(palette.highlight, 0.88);
    ctx.beginPath();
    for (const pt of tipDots) {
      ctx.moveTo(pt.x + 2, pt.y);
      ctx.arc(pt.x, pt.y, 2, 0, Math.PI * 2);
    }
    ctx.fill();
  }
  ctx.restore();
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
    ctx.strokeStyle = rgba(pickCycleColor(palette, r), (1 - progress * 0.55) * (0.38 + bandSlice * 0.55 + beat * 0.22));
    ctx.lineWidth = rc.variant === "fullscreen" ? 2.5 - progress * 0.8 : 1.7;
    ctx.stroke();
  }

  // Crisp precision inner dial ticks
  if (rc.variant === "fullscreen") {
    ctx.save();
    ctx.strokeStyle = rgba(palette.highlight, 0.3 + beat * 0.28);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let t = 0; t < 24; t++) {
      const a = (t / 24) * Math.PI * 2 + time * 0.12;
      const r0 = baseR + 4;
      const r1 = r0 + (t % 3 === 0 ? 8 : 4);
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    }
    ctx.stroke();
    ctx.restore();
  }
}

function renderSpectrumCrown(rc: VisualizerRenderContext, palette: Palette): void {
  const { ctx, width, height, centerRadius, bass, beat, time, logBands, peakBands } = rc;
  const cx = width / 2;
  const cy = height / 2;
  const minDim = Math.min(width, height);
  const innerR = centerRadius > 0 ? centerRadius + 10 + beat * 8 : minDim * 0.21;
  const maxBarLen = Math.max(24, minDim * 0.46 - innerR);
  const isFull = rc.variant === "fullscreen";
  const barCount = isFull ? 96 : 56;
  const half = barCount / 2;

  ctx.beginPath();
  ctx.arc(cx, cy, innerR - 4, 0, Math.PI * 2);
  ctx.strokeStyle = rgba(palette.primary, 0.45 + beat * 0.45);
  ctx.lineWidth = 2 + bass * 2.5;
  ctx.stroke();

  if (isFull) {
    ctx.beginPath();
    ctx.setLineDash([6, 10]);
    ctx.arc(cx, cy, innerR - 10, time * 0.25, time * 0.25 + Math.PI * 2);
    ctx.strokeStyle = rgba(palette.highlight, 0.28 + beat * 0.2);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Batched outer halo stems + bright inner frequency needles (zero loop gradient allocation)
  const rotation = time * 0.12;
  const outerBars = new Path2D();
  const coreBars = new Path2D();
  const peakPts: { x: number; y: number }[] = [];

  for (let i = 0; i < barCount; i++) {
    const mirrorIdx = i < half ? i : barCount - 1 - i;
    const binNorm = mirrorIdx / (half - 1);
    const mag = sampleLogBand(logBands, binNorm);
    const peak = sampleLogBand(peakBands, binNorm);
    const barLen = 5 + Math.pow(mag, 1.05) * maxBarLen * (0.88 + beat * 0.24);
    const angle = (i / barCount) * Math.PI * 2 - Math.PI / 2 + rotation;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    outerBars.moveTo(cx + cos * innerR, cy + sin * innerR);
    outerBars.lineTo(cx + cos * (innerR + barLen), cy + sin * (innerR + barLen));

    coreBars.moveTo(cx + cos * innerR, cy + sin * innerR);
    coreBars.lineTo(cx + cos * (innerR + barLen * 0.68), cy + sin * (innerR + barLen * 0.68));

    if (isFull && peak > 0.08) {
      const peakLen = 5 + Math.pow(peak, 1.05) * maxBarLen * (0.88 + beat * 0.24);
      peakPts.push({ x: cx + cos * (innerR + peakLen + 5), y: cy + sin * (innerR + peakLen + 5) });
    }
  }

  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = rgba(palette.primary, 0.45 + beat * 0.25);
  ctx.lineWidth = isFull ? 5 : 3.2;
  ctx.stroke(outerBars);

  ctx.strokeStyle = rgba(palette.tertiary, 0.94);
  ctx.lineWidth = isFull ? 2.1 : 1.5;
  ctx.stroke(coreBars);

  if (peakPts.length > 0) {
    ctx.fillStyle = rgba(palette.highlight, 0.85);
    ctx.beginPath();
    for (const pt of peakPts) {
      ctx.moveTo(pt.x + 1.8, pt.y);
      ctx.arc(pt.x, pt.y, 1.8, 0, Math.PI * 2);
    }
    ctx.fill();
  }
  ctx.restore();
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

  const trailLen = 0.045 + beat * 0.04;
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    p.radiusNorm += p.speed * radialSpeed;
    p.angle += angularSpeed * (i % 2 === 0 ? 1 : 0.72);
    if (p.radiusNorm > 1) p.radiusNorm = 0.02;

    const bandLevel = sampleLogBand(logBands, (i % 32) / 31);
    const r = minR + p.radiusNorm * (maxR - minR);
    const prevR = Math.max(minR, r - trailLen * (maxR - minR) * (0.4 + p.speed * 3));
    const x = cx + Math.cos(p.angle) * r;
    const y = cy + Math.sin(p.angle) * r;
    const size = p.size * (0.8 + bandLevel * 0.85 + beat * 0.75 + bass * 0.35);
    const fade = Math.sin(p.radiusNorm * Math.PI);
    const pColor = pickCycleColor(palette, i);

    if (p.radiusNorm > 0.08) {
      ctx.strokeStyle = rgba(pColor, p.alpha * fade * 0.36);
      ctx.lineWidth = Math.max(1, size * 0.55);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(p.angle - 0.03) * prevR, cy + Math.sin(p.angle - 0.03) * prevR);
      ctx.lineTo(x, y);
      ctx.stroke();
    }

    ctx.fillStyle = rgba(pColor, p.alpha * fade * (0.55 + energy * 0.45));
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
    const strokeAlpha = b === 0 ? 0.46 + beat * 0.35 : 0.52 + beat * 0.25;
    ctx.strokeStyle = rgba(strokeColor, strokeAlpha);
    ctx.lineWidth = rc.variant === "fullscreen" ? 2.4 - b * 0.4 : 1.6;
    ctx.stroke();

    if (b === 0 && rc.variant === "fullscreen") {
      ctx.strokeStyle = rgba(palette.tertiary, 0.28 + beat * 0.24);
      ctx.lineWidth = 5;
      ctx.stroke();
    }
  }
}

function resolveLyricTokens(rc: VisualizerRenderContext): {
  activeWords: string[];
  headline: string;
  subline: string;
  progress: number;
} {
  const lyricCtx = rc.lyrics;
  const headline = (lyricCtx ? lyricCtx.currentLine.trim() || lyricCtx.trackTitle.trim() : "")
    || "AudioGram";
  const subline = lyricCtx ? lyricCtx.nextLine.trim() || lyricCtx.trackArtist.trim() : "";
  const activeWords = headline.split(/\s+/).filter(Boolean).slice(0, 12);
  const progress = lyricCtx ? lyricCtx.lineProgress : ((rc.time * 0.25) % 1);
  return { activeWords, headline, subline, progress };
}

function drawLyricOrbitWord(
  rc: VisualizerRenderContext,
  palette: Palette,
  word: string,
  index: number,
  count: number,
  orbitR: number,
  progress: number,
  fontBase: number,
): void {
  const { ctx, width, height, mid, beat, time, logBands } = rc;
  const cx = width / 2;
  const cy = height / 2;
  const tokenProgress = index / count;
  const isFocused = Math.abs(progress - tokenProgress) < (1 / count) * 1.15;
  const angle = (index / count) * Math.PI * 2 - Math.PI / 2 + time * 0.34;
  const band = sampleLogBand(logBands, (index * 5) / Math.max(1, count * 5));
  const focusBoost = isFocused ? beat * 14 : 0;
  const rad = orbitR + 24 + Math.sin(time * 2 + index) * (5 + mid * 8) + focusBoost;
  const x = cx + Math.cos(angle) * rad;
  const y = cy + Math.sin(angle) * (rad * 0.86);

  const fontSize = Math.round(fontBase + (isFocused ? 6 + beat * 4 : band * 4));
  ctx.font = `${isFocused ? 700 : 500} ${fontSize}px system-ui, sans-serif`;

  if (isFocused) {
    const useGlow = !rc.isLightweight && rc.variant === "fullscreen";
    ctx.shadowColor = rgba(palette.primary, 0.7);
    ctx.shadowBlur = useGlow ? 14 + beat * 12 : 0;
    ctx.fillStyle = rgba(palette.highlight, 0.98);
  }
  else {
    ctx.shadowBlur = 0;
    ctx.fillStyle = rgba(pickCycleColor(palette, index), 0.72 + band * 0.25);
  }
  ctx.fillText(word, x, y);
}

function renderLyricOrbit(rc: VisualizerRenderContext, palette: Palette): void {
  const { ctx, width, height, centerRadius, bass, mid, beat, time, logBands } = rc;
  const cx = width / 2;
  const cy = height / 2;
  const minDim = Math.min(width, height);
  const orbitR = centerRadius > 0 ? centerRadius + 46 : minDim * 0.3;
  const outerR = Math.min(minDim * 0.48, orbitR + 58);

  // Concentric harmonic orbital tracks
  for (let r = 0; r < 2; r++) {
    const rad = r === 0 ? orbitR : outerR;
    ctx.beginPath();
    ctx.arc(cx, cy, rad + beat * (6 + r * 4), 0, Math.PI * 2);
    ctx.strokeStyle = rgba(r === 0 ? palette.primary : palette.secondary, 0.26 + bass * 0.24);
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  // Soft radial frequency notches around inner orbit
  const notches = 48;
  for (let i = 0; i < notches; i++) {
    const a = (i / notches) * Math.PI * 2 + time * 0.2;
    const band = sampleLogBand(logBands, i / notches);
    const r0 = orbitR - 8;
    const r1 = r0 + band * (22 + beat * 16);
    ctx.strokeStyle = rgba(pickCycleColor(palette, i), 0.35 + band * 0.45);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }

  const { activeWords, subline, progress } = resolveLyricTokens(rc);
  const count = Math.max(1, activeWords.length);
  const isCompact = rc.variant !== "fullscreen";
  const fontBase = isCompact ? 11 : 17;

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  for (let i = 0; i < count; i++) {
    drawLyricOrbitWord(rc, palette, activeWords[i], i, count, orbitR, progress, fontBase);
  }

  if (subline && !isCompact) {
    ctx.shadowBlur = 0;
    ctx.font = "500 13px system-ui, sans-serif";
    ctx.fillStyle = rgba(palette.highlight, 0.42 + mid * 0.2);
    ctx.fillText(subline.slice(0, 56), cx, Math.min(height - 96, cy + outerR + 34));
  }
  ctx.restore();
}

function drawHarmonicWaveLane(
  rc: VisualizerRenderContext,
  baseY: number,
  color: RgbColor,
  dir: number,
  waveAmp: number,
  isCompact: boolean,
): void {
  const { ctx, width, beat, time, logBands } = rc;
  const steps = 42;
  ctx.beginPath();
  for (let s = 0; s <= steps; s++) {
    const norm = s / steps;
    const band = sampleLogBand(logBands, dir > 0 ? norm : 1 - norm);
    const x = norm * width;
    const y = baseY + Math.sin(norm * Math.PI * 3.5 + time * (dir > 0 ? 2.1 : -1.8)) * (waveAmp * 0.45 + band * waveAmp);
    if (s === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = rgba(color, 0.46 + beat * 0.34);
  ctx.lineWidth = isCompact ? 1.8 : 2.6;
  ctx.stroke();
}

function getWaveWordFill(isNow: boolean, passed: boolean, palette: Palette): string {
  if (isNow) return rgba(palette.highlight, 0.98);
  if (passed) return rgba(palette.secondary, 0.9);
  return rgba(palette.highlight, 0.48);
}

function drawWaveWord(
  rc: VisualizerRenderContext,
  palette: Palette,
  word: string,
  norm: number,
  progress: number,
  x: number,
  crestY: number,
  band: number,
  isCompact: boolean,
): void {
  const { ctx, beat } = rc;
  const isNow = Math.abs(norm - progress) < 0.14;
  const extraScale = isNow ? 6 + beat * 4 : band * 3;
  const fontSize = isCompact ? 11 : Math.round(16 + extraScale);
  const useGlow = !rc.isLightweight && rc.variant === "fullscreen";
  const glowBlur = isNow ? 14 : 4;
  ctx.font = `${isNow ? 800 : 600} ${fontSize}px system-ui, sans-serif`;
  ctx.shadowColor = rgba(palette.primary, isNow ? 0.78 : 0.2);
  ctx.shadowBlur = useGlow ? glowBlur : 0;
  ctx.fillStyle = getWaveWordFill(isNow, norm <= progress + 0.08, palette);
  ctx.fillText(word, x, crestY);
}

function renderLyricWave(rc: VisualizerRenderContext, palette: Palette): void {
  const { ctx, width, height, bass, mid, beat, time, logBands } = rc;
  const isCompact = rc.variant !== "fullscreen";
  const topRibbonY = isCompact ? height * 0.28 : height * 0.16;
  const bottomRibbonY = isCompact ? height * 0.72 : height * 0.83;
  const waveAmp = isCompact ? 14 : 26 + bass * 22 + beat * 14;

  drawHarmonicWaveLane(rc, topRibbonY, palette.primary, 1, waveAmp, isCompact);
  drawHarmonicWaveLane(rc, bottomRibbonY, palette.secondary, -1, waveAmp, isCompact);

  const { activeWords, subline, progress } = resolveLyricTokens(rc);
  const count = Math.max(1, activeWords.length);
  const marginX = isCompact ? 24 : Math.max(64, width * 0.12);
  const usableW = Math.max(80, width - marginX * 2);

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  for (let i = 0; i < count; i++) {
    const norm = count === 1 ? 0.5 : i / (count - 1);
    const band = sampleLogBand(logBands, norm);
    const crestY = topRibbonY
      + Math.sin(norm * Math.PI * 3.5 + time * 2.1) * (waveAmp * 0.45 + band * waveAmp)
      - (isCompact ? 10 : 18);
    drawWaveWord(rc, palette, activeWords[i], norm, progress, marginX + norm * usableW, crestY, band, isCompact);
  }

  if (subline && !isCompact) {
    ctx.shadowBlur = 0;
    ctx.font = "500 13px system-ui, sans-serif";
    ctx.fillStyle = rgba(palette.tertiary, 0.55 + mid * 0.25);
    ctx.fillText(subline.slice(0, 68), width / 2, bottomRibbonY + 18);
  }
  ctx.restore();
}

function drawPrismHexagon(
  rc: VisualizerRenderContext,
  radius: number,
  rot: number,
  color: RgbColor,
  lineWidth: number,
): void {
  const { ctx, width, height, beat, logBands } = rc;
  const cx = width / 2;
  const cy = height / 2;
  const sides = 6;

  ctx.beginPath();
  for (let s = 0; s <= sides; s++) {
    const a = (s / sides) * Math.PI * 2 + rot;
    const band = sampleLogBand(logBands, (s % sides) / sides);
    const r = radius + band * 14;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (s === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = rgba(color, 0.42 + beat * 0.34);
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

function renderLyricPrism(rc: VisualizerRenderContext, palette: Palette): void {
  const { ctx, width, height, centerRadius, bass, mid, beat, time } = rc;
  const cx = width / 2;
  const cy = height / 2;
  const minDim = Math.min(width, height);
  const innerR = centerRadius > 0 ? centerRadius + 24 : minDim * 0.24;
  const prismR = Math.min(minDim * 0.46, innerR + 54);
  const isCompact = rc.variant !== "fullscreen";

  drawPrismHexagon(rc, innerR + beat * 10 + bass * 10, time * 0.22, palette.primary, 2);
  drawPrismHexagon(rc, prismR + beat * 18 + bass * 10, -time * 0.17 + Math.PI / 6, palette.tertiary, 1.5);

  const { headline, subline, progress } = resolveLyricTokens(rc);
  const yTop = isCompact ? Math.max(22, cy - innerR - 6) : Math.max(82, cy - prismR - 22);
  const yBottom = isCompact ? Math.min(height - 20, cy + innerR + 10) : Math.min(height - 110, cy + prismR + 24);
  const text = headline.slice(0, 48);

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const echoOffset = 3 + bass * 7;
  ctx.font = `700 ${isCompact ? 13 : 22}px system-ui, sans-serif`;
  ctx.fillStyle = rgba(palette.secondary, 0.26 + beat * 0.22);
  ctx.fillText(text, cx - echoOffset, yTop - 2);
  ctx.fillStyle = rgba(palette.tertiary, 0.26 + mid * 0.22);
  ctx.fillText(text, cx + echoOffset, yTop + 2);

  const textW = Math.min(width - 48, ctx.measureText(text).width);
  const barY = yTop + (isCompact ? 11 : 17);

  const useGlow = !rc.isLightweight && rc.variant === "fullscreen";
  ctx.shadowColor = rgba(palette.primary, 0.6);
  ctx.shadowBlur = useGlow ? 12 + beat * 10 : 0;
  ctx.fillStyle = rgba(palette.highlight, 0.96);
  ctx.fillText(text, cx, yTop);

  ctx.shadowBlur = 0;
  ctx.fillStyle = rgba(palette.highlight, 0.16);
  ctx.fillRect(cx - textW / 2, barY, textW, 2.5);
  ctx.fillStyle = rgba(palette.primary, 0.9);
  ctx.fillRect(cx - textW / 2, barY, textW * Math.max(0.05, Math.min(1, progress)), 2.5);

  if (subline) {
    ctx.font = `500 ${isCompact ? 10 : 14}px system-ui, sans-serif`;
    ctx.fillStyle = rgba(palette.highlight, 0.56);
    ctx.fillText(subline.slice(0, 56), cx, yBottom);
  }
  ctx.restore();
}

// ============================================================================
// MODERN VISUALIZERS (Sleek Spatial, Minimalist & Frosted Digital Geometry)
// ============================================================================

function renderSpatialEq(rc: VisualizerRenderContext, palette: Palette): void {
  const { ctx, width, height, bass, beat, logBands, peakBands } = rc;
  const isFull = rc.variant === "fullscreen";
  const barCount = isFull ? 44 : 28;
  const marginX = isFull ? Math.max(40, width * 0.08) : 14;
  const stageW = Math.max(60, width - marginX * 2);
  const gap = isFull ? 6 : 3;
  const barW = Math.max(3, (stageW - gap * (barCount - 1)) / barCount);
  const baseY = isFull ? height * 0.86 : height * 0.78;
  const maxBarH = isFull ? height * 0.24 : height * 0.46;
  const half = barCount / 2;

  // Crisp spatial reflection hairline
  ctx.fillStyle = rgba(palette.highlight, 0.14 + bass * 0.12);
  ctx.fillRect(marginX, baseY, stageW, 1.5);

  for (let i = 0; i < barCount; i++) {
    const mirror = Math.abs((i - half + 0.5) / half);
    const band = sampleLogBand(logBands, mirror);
    const peak = sampleLogBand(peakBands, mirror);
    const h = Math.max(6, Math.pow(band, 0.92) * maxBarH * (0.85 + beat * 0.28));
    const peakY = baseY - Math.max(8, Math.pow(peak, 0.92) * maxBarH * (0.85 + beat * 0.28)) - 5;
    const x = marginX + i * (barW + gap);
    const radius = Math.min(barW / 2, 5);
    const color = pickCycleColor(palette, i);

    ctx.fillStyle = rgba(color, 0.82);
    ctx.beginPath();
    ctx.roundRect(x, baseY - h, barW, h, radius);
    ctx.fill();

    // Soft downward spatial reflection
    ctx.fillStyle = rgba(color, 0.16);
    ctx.beginPath();
    ctx.roundRect(x, baseY + 3, barW, Math.min(28, h * 0.28), radius);
    ctx.fill();

    // Floating peak cap
    if (isFull && peak > 0.06) {
      ctx.fillStyle = rgba(palette.highlight, 0.9);
      ctx.beginPath();
      ctx.roundRect(x, peakY, barW, 2.5, 1.25);
      ctx.fill();
    }
  }
}

function renderGlassMorph(rc: VisualizerRenderContext, palette: Palette): void {
  const { ctx, width, height, centerRadius, bass, mid, treble, beat, time, logBands } = rc;
  const cx = width / 2;
  const cy = height / 2;
  const minDim = Math.min(width, height);
  const baseHalf = centerRadius > 0 ? centerRadius + 20 : minDim * 0.22;
  const cards = rc.variant === "fullscreen" ? 5 : 3;

  for (let c = cards - 1; c >= 0; c--) {
    const band = sampleLogBand(logBands, c / Math.max(1, cards - 1));
    const scale = baseHalf + c * (minDim * 0.048) + band * (16 + beat * 16) + bass * 8;
    const w = scale * 2.15;
    const h = scale * 1.68;
    const corner = Math.max(18, scale * 0.28);
    const angle = Math.sin(time * (0.4 + c * 0.09) + c * 0.8) * (0.06 + mid * 0.07 + treble * 0.04);
    const color = pickCycleColor(palette, c);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, corner);
    ctx.fillStyle = rgba(color, 0.045 + band * 0.055);
    ctx.fill();

    ctx.strokeStyle = rgba(c === 0 ? palette.highlight : color, 0.34 + band * 0.42 + beat * 0.2);
    ctx.lineWidth = c === 0 ? 2 : 1.4;
    ctx.stroke();

    // Specular corner highlight arc on top-left corner
    ctx.beginPath();
    ctx.moveTo(-w / 2 + corner * 0.3, -h / 2);
    ctx.lineTo(-w / 2 + w * 0.32, -h / 2);
    ctx.strokeStyle = rgba(palette.highlight, 0.5 + beat * 0.3);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
}

function renderPulseRadar(rc: VisualizerRenderContext, palette: Palette): void {
  const { ctx, width, height, centerRadius, bass, beat, time, logBands } = rc;
  const cx = width / 2;
  const cy = height / 2;
  const minDim = Math.min(width, height);
  const innerR = centerRadius > 0 ? centerRadius + 10 : minDim * 0.12;
  const outerR = minDim * 0.46;
  const sweepAngle = time * (0.85 + bass * 0.4);

  // Concentric range circles
  const rings = 4;
  ctx.strokeStyle = rgba(palette.primary, 0.22 + beat * 0.14);
  ctx.lineWidth = 1.2;
  for (let r = 1; r <= rings; r++) {
    const rad = innerR + ((outerR - innerR) * r) / rings;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Sweeping radar cone
  const coneSpan = 0.55;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, outerR, sweepAngle - coneSpan, sweepAngle);
  ctx.closePath();
  const coneGrad = ctx.createRadialGradient(cx, cy, innerR * 0.5, cx, cy, outerR);
  coneGrad.addColorStop(0, rgba(palette.primary, 0.04));
  coneGrad.addColorStop(1, rgba(palette.secondary, 0.24 + beat * 0.16));
  ctx.fillStyle = coneGrad;
  ctx.fill();

  // Leading radar laser needle
  ctx.beginPath();
  ctx.moveTo(cx + Math.cos(sweepAngle) * innerR, cy + Math.sin(sweepAngle) * innerR);
  ctx.lineTo(cx + Math.cos(sweepAngle) * outerR, cy + Math.sin(sweepAngle) * outerR);
  ctx.strokeStyle = rgba(palette.highlight, 0.72 + beat * 0.25);
  ctx.lineWidth = 2;
  ctx.stroke();

  // Polar frequency blips illuminating near sweep beam
  const blips = rc.variant === "fullscreen" ? 32 : 20;
  for (let i = 0; i < blips; i++) {
    const norm = i / blips;
    const a = norm * Math.PI * 2;
    const band = sampleLogBand(logBands, norm);
    const delta = ((sweepAngle - a) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    const trailFade = Math.max(0.18, 1 - delta / (Math.PI * 1.6));
    const r = innerR + (outerR - innerR) * (0.2 + band * 0.75);
    const bx = cx + Math.cos(a) * r;
    const by = cy + Math.sin(a) * r;

    ctx.fillStyle = rgba(pickCycleColor(palette, i), trailFade * (0.45 + band * 0.55));
    ctx.beginPath();
    ctx.arc(bx, by, 2 + band * 4.5 + beat * 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ============================================================================
// CASUAL VISUALIZERS (Warm, Relaxing & Effortlessly Smooth Ambient Motion)
// ============================================================================

function renderLofiSunset(rc: VisualizerRenderContext, palette: Palette): void {
  const { ctx, width, height, bass, mid, beat, time, logBands } = rc;
  const cx = width / 2;
  const isFull = rc.variant === "fullscreen";
  const horizonY = isFull ? height * 0.68 : height * 0.72;
  const sunR = Math.min(width, height) * (isFull ? 0.24 : 0.34) * (1 + bass * 0.08 + beat * 0.04);
  const sunCy = horizonY - sunR * 0.38;

  // Segmented retro-casual glowing sun disc clipped to horizon
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, horizonY);
  ctx.clip();

  const sunGrad = ctx.createLinearGradient(cx, sunCy - sunR, cx, sunCy + sunR);
  sunGrad.addColorStop(0, rgba(palette.tertiary, 0.75));
  sunGrad.addColorStop(0.6, rgba(palette.secondary, 0.68));
  sunGrad.addColorStop(1, rgba(palette.primary, 0.52));

  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(cx, sunCy, sunR, 0, Math.PI * 2);
  ctx.fill();

  // Horizontal lofi venetian slats cutting softly across lower sun
  const slats = 6;
  ctx.fillStyle = rc.theme === "light" ? "rgba(244, 244, 245, 0.65)" : "rgba(9, 9, 11, 0.68)";
  for (let s = 0; s < slats; s++) {
    const sy = sunCy + s * (sunR * 0.145);
    const sh = 2 + s * 1.35 + bass * 1.6;
    ctx.fillRect(cx - sunR - 4, sy, sunR * 2 + 8, sh);
  }
  ctx.restore();

  // Rolling mist hills below horizon responding calmly to audio
  const hills = 3;
  for (let h = 0; h < hills; h++) {
    const hillY = horizonY + h * (isFull ? 32 : 12);
    ctx.beginPath();
    ctx.moveTo(0, height);
    const steps = 36;
    for (let s = 0; s <= steps; s++) {
      const norm = s / steps;
      const band = sampleLogBand(logBands, (norm + h * 0.25) % 1);
      const y = hillY
        - Math.sin(norm * Math.PI * (2 + h * 0.6) + time * (0.4 + h * 0.12)) * (12 + mid * 18)
        - band * (isFull ? 28 : 14);
      ctx.lineTo(norm * width, y);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fillStyle = rgba(pickCycleColor(palette, h), 0.14 + h * 0.06);
    ctx.fill();
    ctx.strokeStyle = rgba(pickCycleColor(palette, h), 0.42 + beat * 0.2);
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
}

function renderChillRipples(rc: VisualizerRenderContext, palette: Palette): void {
  const { ctx, width, height, bass, mid, beat, time, particles, logBands } = rc;
  const cx = width / 2;
  const cy = height / 2;
  const minDim = Math.min(width, height);
  const sources = rc.variant === "fullscreen" ? 4 : 2;

  for (let s = 0; s < sources; s++) {
    const angle = (s / sources) * Math.PI * 2 + time * 0.14;
    const offsetR = minDim * 0.26;
    const sx = cx + Math.cos(angle) * offsetR;
    const sy = cy + Math.sin(angle) * (offsetR * 0.68);
    const bandsPerSource = sampleLogBand(logBands, s / sources);

    for (let r = 0; r < 3; r++) {
      const phase = (time * (0.28 + bass * 0.18) + r / 3 + s * 0.37) % 1;
      const radius = 14 + phase * minDim * 0.26 * (1 + bandsPerSource * 0.35 + beat * 0.15);
      const fade = Math.sin(phase * Math.PI) * (0.48 + mid * 0.22);
      ctx.beginPath();
      ctx.arc(sx, sy, radius, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(pickCycleColor(palette, s + r), fade);
      ctx.lineWidth = 2.2 - phase;
      ctx.stroke();
    }
  }

  // Soft drifting bokeh fireflies
  const count = Math.min(40, particles.length);
  for (let i = 0; i < count; i++) {
    const p = particles[i];
    const x = ((p.radiusNorm + time * (0.015 + p.speed * 0.08)) % 1) * width;
    const y = (seededFraction(i, 9) + Math.sin(time * 0.6 + i) * 0.05) * height;
    const rad = p.size * (1.1 + bass * 0.9);
    ctx.fillStyle = rgba(pickCycleColor(palette, i), 0.22 + beat * 0.24);
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
}

function renderAmberBars(rc: VisualizerRenderContext, palette: Palette): void {
  const { ctx, width, height, bass, mid, beat, time, logBands } = rc;
  const isFull = rc.variant === "fullscreen";
  const layers = isFull ? 4 : 3;
  const cy = isFull ? height * 0.8 : height * 0.65;
  const maxAmp = isFull ? height * 0.24 : height * 0.42;

  for (let l = 0; l < layers; l++) {
    const pts: { x: number; y: number }[] = [];
    const steps = 28;
    const color = pickCycleColor(palette, l);
    for (let i = 0; i <= steps; i++) {
      const norm = i / steps;
      const mirror = Math.abs(norm * 2 - 1);
      const band = sampleLogBand(logBands, (mirror * 0.85 + l * 0.15) % 1);
      const sway = Math.sin(norm * Math.PI * (2 + l * 0.5) + time * (0.85 + l * 0.2)) * (6 + mid * 10);
      const y = cy - (band * maxAmp * (0.65 + bass * 0.35 + beat * 0.2) + sway) * Math.sin(norm * Math.PI);
      pts.push({ x: norm * width, y });
    }

    ctx.beginPath();
    ctx.moveTo(0, cy + 28);
    for (const pt of pts) ctx.lineTo(pt.x, pt.y);
    ctx.lineTo(width, cy + 28);
    ctx.closePath();

    ctx.fillStyle = rgba(color, 0.12 + beat * 0.08);
    ctx.fill();
    ctx.strokeStyle = rgba(color, 0.55 + beat * 0.25);
    ctx.lineWidth = isFull ? 2.4 : 1.7;
    ctx.stroke();
  }
}

// ============================================================================
// COMPLEX VISUALIZERS (Symmetry Mandalas, 3D Lissajous & Perspective Terrain)
// ============================================================================

function drawMandalaRing(
  rc: VisualizerRenderContext,
  ringIdx: number,
  radius: number,
  symmetry: number,
  rot: number,
  color: RgbColor,
): void {
  const { ctx, width, height, bass, beat, logBands } = rc;
  const cx = width / 2;
  const cy = height / 2;
  const petalReach = radius * 0.32 + beat * 16 + bass * 14;
  const path = new Path2D();

  for (let k = 0; k < symmetry; k++) {
    const a0 = (k / symmetry) * Math.PI * 2 + rot;
    const aMid = a0 + Math.PI / symmetry;
    const a1 = a0 + (Math.PI * 2) / symmetry;
    const band = sampleLogBand(logBands, (k % 6) / 5);
    const tipR = radius + petalReach * (0.45 + band * 0.9);

    const sx = cx + Math.cos(a0) * radius;
    const sy = cy + Math.sin(a0) * radius;
    const ctrlX = cx + Math.cos(aMid) * tipR;
    const ctrlY = cy + Math.sin(aMid) * tipR;
    const ex = cx + Math.cos(a1) * radius;
    const ey = cy + Math.sin(a1) * radius;

    path.moveTo(sx, sy);
    path.quadraticCurveTo(ctrlX, ctrlY, ex, ey);
    if (ringIdx % 2 === 0) {
      path.moveTo(cx + Math.cos(aMid) * (radius * 0.78), cy + Math.sin(aMid) * (radius * 0.78));
      path.lineTo(ctrlX, ctrlY);
    }
  }

  ctx.strokeStyle = rgba(color, 0.44 + beat * 0.34);
  ctx.lineWidth = rc.variant === "fullscreen" ? 1.8 : 1.3;
  ctx.stroke(path);
}

function renderHarmonicMandala(rc: VisualizerRenderContext, palette: Palette): void {
  const { ctx, width, height, centerRadius, beat, time, logBands } = rc;
  const cx = width / 2;
  const cy = height / 2;
  const minDim = Math.min(width, height);
  const innerR = centerRadius > 0 ? centerRadius + 16 : minDim * 0.18;
  const outerR = Math.max(innerR + 36, minDim * 0.45);
  const symmetry = rc.variant === "fullscreen" ? 12 : 8;
  const rings = rc.variant === "fullscreen" ? 4 : 3;

  for (let r = 0; r < rings; r++) {
    const norm = (r + 1) / (rings + 1);
    const band = sampleLogBand(logBands, norm * 0.8);
    const radius = innerR + (outerR - innerR) * norm + band * 14;
    const dir = r % 2 === 0 ? 1 : -1;
    const rot = time * (0.14 + r * 0.06) * dir;
    drawMandalaRing(rc, r, radius, symmetry, rot, pickCycleColor(palette, r));
  }

  // Outer jewel nodes at cardinal symmetry vertices
  if (rc.variant === "fullscreen") {
    ctx.fillStyle = rgba(palette.highlight, 0.7 + beat * 0.25);
    ctx.beginPath();
    for (let k = 0; k < symmetry; k++) {
      const a = (k / symmetry) * Math.PI * 2 + time * 0.14;
      const r = outerR + beat * 12;
      const vx = cx + Math.cos(a) * r;
      const vy = cy + Math.sin(a) * r;
      ctx.moveTo(vx + 2.2, vy);
      ctx.arc(vx, vy, 2.2, 0, Math.PI * 2);
    }
    ctx.fill();
  }
}

function renderLissajousCore(rc: VisualizerRenderContext, palette: Palette): void {
  const { ctx, width, height, bass, mid, treble, beat, time, logBands } = rc;
  const cx = width / 2;
  const cy = height / 2;
  const rx = width * (rc.variant === "fullscreen" ? 0.42 : 0.44);
  const ry = height * (rc.variant === "fullscreen" ? 0.38 : 0.42);
  const loops = rc.variant === "fullscreen" ? 3 : 2;
  const steps = rc.variant === "fullscreen" ? 140 : 88;

  for (let l = 0; l < loops; l++) {
    const fx = 2 + l;
    const fy = 3 + l * 2;
    const phase = time * (0.55 + l * 0.18) + bass * 0.8 + mid * 0.5;
    const pts: { x: number; y: number }[] = [];

    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      const band = sampleLogBand(logBands, Math.abs(((i / steps) * 2) - 1));
      const ampMod = 0.72 + band * 0.34 + beat * 0.16;
      const x = cx + Math.sin(t * fx + phase) * rx * ampMod;
      const y = cy + Math.sin(t * fy + time * 0.4 + treble * 0.6) * ry * ampMod;
      pts.push({ x, y });
    }

    traceClosedSmooth(ctx, pts);
    ctx.strokeStyle = rgba(pickCycleColor(palette, l), 0.48 + beat * 0.32);
    ctx.lineWidth = rc.variant === "fullscreen" ? 2.1 - l * 0.35 : 1.5;
    ctx.stroke();
  }
}

function renderCyberTerrain(rc: VisualizerRenderContext, palette: Palette): void {
  const { ctx, width, height, bass, beat, time, logBands } = rc;
  const isFull = rc.variant === "fullscreen";
  const horizonY = isFull ? height * 0.54 : height * 0.42;
  const bottomY = height;
  const rows = isFull ? 10 : 7;
  const cols = isFull ? 28 : 18;
  const scroll = (time * (0.45 + bass * 0.35)) % 1;

  for (let r = 0; r < rows; r++) {
    const rawDepth = ((r + scroll) / rows);
    const depth = Math.pow(rawDepth, 1.45);
    const yBase = horizonY + depth * (bottomY - horizonY);
    const rowWidth = width * (0.45 + depth * 0.75);
    const xStart = (width - rowWidth) / 2;
    const amp = (isFull ? 56 : 28) * (0.25 + depth * 0.85) * (1 + beat * 0.35);

    ctx.beginPath();
    for (let c = 0; c <= cols; c++) {
      const cNorm = c / cols;
      const valley = Math.abs(cNorm * 2 - 1);
      const ridge = valley < 0.25 ? valley * 0.6 : Math.pow(valley, 1.3);
      const band = sampleLogBand(logBands, (ridge * 0.85 + (1 - rawDepth) * 0.15) % 1);
      const px = xStart + cNorm * rowWidth;
      const py = yBase - band * amp * (0.35 + ridge * 0.95);
      if (c === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }

    ctx.strokeStyle = rgba(pickCycleColor(palette, r), 0.24 + depth * 0.56 + beat * 0.15);
    ctx.lineWidth = 1 + depth * 1.4;
    ctx.stroke();
  }

  // Horizon vanishing beam
  ctx.fillStyle = rgba(palette.highlight, 0.2 + beat * 0.22);
  ctx.fillRect(width * 0.12, horizonY, width * 0.76, 1.2);
}

const RENDERERS: Record<VisualizerModeId, (rc: VisualizerRenderContext, palette: Palette) => void> = {
  "perimeter-ambilight": renderPerimeterAmbilight,
  "corner-shockwave": renderCornerShockwave,
  "curtain-aurora": renderCurtainAurora,
  "horizon-laser": renderHorizonLaser,
  "border-lightning": renderBorderLightning,
  "edge-vortex-ribbons": renderEdgeVortexRibbons,
  "halo-pulse": renderHaloPulse,
  "spectrum-crown": renderSpectrumCrown,
  "prism-wave": renderPrismWave,
  "kinetic-orbit": renderKineticOrbit,
  "aurora-silk": renderAuroraSilk,
  "vinyl-gyro": renderVinylGyro,
  "neural-lattice": renderNeuralLattice,
  "liquid-eclipse": renderLiquidEclipse,
  "spatial-eq": renderSpatialEq,
  "glass-morph": renderGlassMorph,
  "pulse-radar": renderPulseRadar,
  "lofi-sunset": renderLofiSunset,
  "chill-ripples": renderChillRipples,
  "amber-bars": renderAmberBars,
  "harmonic-mandala": renderHarmonicMandala,
  "lissajous-core": renderLissajousCore,
  "cyber-terrain": renderCyberTerrain,
  "lyric-orbit": renderLyricOrbit,
  "lyric-wave": renderLyricWave,
  "lyric-prism": renderLyricPrism,
  "neon-vortex": renderNeonVortex,
  "aurora-waves": renderAuroraWaves,
  "quantum-rings": renderQuantumRings,
  "holographic-matrix": renderHolographicMatrix,
  "stellar-nebula": renderStellarNebula,
  "liquid-plasma": renderLiquidPlasma,
};

export function renderVisualizerFrame(mode: VisualizerModeId, rc: VisualizerRenderContext): void {
  const { ctx, width, height, accentHex, variant, theme } = rc;
  ctx.clearRect(0, 0, width, height);

  const palette = buildPalette(accentHex, theme);

  if (variant === "mini") {
    drawMiniBars(rc, palette);
    return;
  }

  const renderer = RENDERERS[mode];
  if (renderer) {
    renderer(rc, palette);
  }
}

function renderNeonVortex(rc: VisualizerRenderContext, palette: Palette): void {
  const { ctx, width, height, beat, time, logBands } = rc;
  const cx = width / 2;
  const cy = height / 2;
  const arms = 6;
  const maxR = Math.min(width, height) * 0.48;

  for (let a = 0; a < arms; a++) {
    ctx.beginPath();
    const baseAngle = (a / arms) * Math.PI * 2 + time * 0.3;
    for (let i = 0; i < 40; i++) {
      const norm = i / 40;
      const band = sampleLogBand(logBands, norm);
      const r = norm * maxR * (1 + beat * 0.2);
      const angle = baseAngle + norm * Math.PI * 2 + band * 0.8;
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = rgba(pickCycleColor(palette, a), 0.5 + beat * 0.3);
    ctx.lineWidth = rc.variant === "fullscreen" ? 2.2 : 1.5;
    ctx.stroke();
  }
}

function renderAuroraWaves(rc: VisualizerRenderContext, palette: Palette): void {
  const { ctx, width, height, beat, time, timeDomain, zeroCrossing } = rc;
  const layers = 4;
  for (let l = 0; l < layers; l++) {
    ctx.beginPath();
    const yOffset = height * (0.3 + l * 0.15);
    const amp = 30 + l * 12 + beat * 20;
    for (let x = 0; x <= width; x += 4) {
      const norm = x / width;
      const wave = sampleWave(timeDomain, zeroCrossing, norm);
      const y = yOffset + Math.sin(norm * Math.PI * 4 + time * (1 + l * 0.2)) * amp * wave;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = rgba(pickCycleColor(palette, l), 0.4 + beat * 0.3);
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function renderQuantumRings(rc: VisualizerRenderContext, palette: Palette): void {
  const { ctx, width, height, beat, logBands } = rc;
  const cx = width / 2;
  const cy = height / 2;
  const rings = 5;
  const minDim = Math.min(width, height);

  for (let r = 0; r < rings; r++) {
    const norm = (r + 1) / rings;
    const band = sampleLogBand(logBands, norm);
    const radius = minDim * 0.1 + norm * minDim * 0.35 + band * 25 + beat * 15;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = rgba(pickCycleColor(palette, r), 0.35 + beat * 0.4);
    ctx.lineWidth = rc.variant === "fullscreen" ? 2.5 : 1.5;
    ctx.setLineDash([8, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function renderHolographicMatrix(rc: VisualizerRenderContext, palette: Palette): void {
  const { ctx, width, height, beat, logBands } = rc;
  const cols = 20;
  const colWidth = width / cols;

  for (let c = 0; c < cols; c++) {
    const band = sampleLogBand(logBands, c / cols);
    const h = band * height * 0.5 * (1 + beat * 0.4);
    const x = c * colWidth + 4;
    const y = height - h;
    ctx.fillStyle = rgba(pickCycleColor(palette, c), 0.45 + beat * 0.3);
    ctx.fillRect(x, y, colWidth - 8, h);
  }
}

function renderStellarNebula(rc: VisualizerRenderContext, palette: Palette): void {
  const { ctx, width, height, beat, time, particles } = rc;
  const cx = width / 2;
  const cy = height / 2;

  for (const p of particles) {
    const r = p.radiusNorm * Math.max(width, height) * 0.5 * (1 + beat * 0.3);
    const angle = p.angle + time * p.speed;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    ctx.fillStyle = rgba(palette.highlight, p.alpha * (0.6 + beat * 0.4));
    ctx.beginPath();
    ctx.arc(x, y, p.size * (1 + beat * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }
}

function renderLiquidPlasma(rc: VisualizerRenderContext, palette: Palette): void {
  const { ctx, width, height, beat, time, bass } = rc;
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.min(width, height) * 0.3 + bass * 40 + beat * 20;

  ctx.beginPath();
  const points = 16;
  for (let i = 0; i <= points; i++) {
    const angle = (i / points) * Math.PI * 2;
    const distort = Math.sin(angle * 4 + time * 2) * 15 * (1 + beat);
    const r = radius + distort;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = rgba(palette.primary, 0.25 + beat * 0.25);
  ctx.fill();
  ctx.strokeStyle = rgba(palette.secondary, 0.7 + beat * 0.3);
  ctx.lineWidth = 3;
  ctx.stroke();
}
