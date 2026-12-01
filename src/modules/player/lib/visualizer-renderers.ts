import type { VisualizerModeId } from "./visualizer-modes";

export type VisualizerVariant = "fullscreen" | "preview" | "mini";

export interface VisualizerRenderContext {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  variant: VisualizerVariant;
  centerRadius: number;
  freq: Uint8Array;
  timeDomain: Uint8Array;
  bass: number;
  mid: number;
  treble: number;
  energy: number;
  beat: number;
  time: number;
  accentHex: string;
  isPlaying: boolean;
  particles: OrbitParticle[];
}

export interface OrbitParticle {
  angle: number;
  radiusNorm: number;
  speed: number;
  size: number;
  hueShift: number;
  alpha: number;
}

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

function seededFraction(index: number, salt: number): number {
  const x = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function createOrbitParticles(count = 96): OrbitParticle[] {
  const list: OrbitParticle[] = [];
  for (let i = 0; i < count; i++) {
    list.push({
      angle: (i / count) * Math.PI * 2 + seededFraction(i, 1) * 0.25,
      radiusNorm: seededFraction(i, 2),
      speed: 0.0018 + seededFraction(i, 3) * 0.0045,
      size: 1.2 + seededFraction(i, 4) * 2.6,
      hueShift: (seededFraction(i, 5) - 0.5) * 40,
      alpha: 0.35 + seededFraction(i, 6) * 0.65,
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
    r: Math.max(20, Math.min(255, Math.round(c.r + dr))),
    g: Math.max(20, Math.min(255, Math.round(c.g + dg))),
    b: Math.max(20, Math.min(255, Math.round(c.b + db))),
  };
}

function sampleFreq(freq: Uint8Array, indexNorm: number): number {
  if (freq.length === 0) return 0;
  const idx = Math.min(freq.length - 1, Math.max(0, Math.floor(indexNorm * (freq.length * 0.72))));
  return freq[idx] / 255;
}

function drawMiniBars(rc: VisualizerRenderContext, primary: RgbColor, secondary: RgbColor): void {
  const { ctx, width, height, time, beat, isPlaying, freq } = rc;
  const bars = 5;
  const gap = 2.5;
  const barWidth = Math.max(2, (width - gap * (bars - 1)) / bars);

  for (let i = 0; i < bars; i++) {
    const norm = sampleFreq(freq, (i + 0.5) / bars);
    const idleWave = 0.25 + 0.16 * Math.sin(time * 3.2 + i * 0.9);
    const level = isPlaying ? Math.max(0.18, norm * 0.95 + beat * 0.2) : idleWave;
    const barH = Math.max(3, height * level);
    const x = i * (barWidth + gap);
    const y = (height - barH) / 2;

    const grad = ctx.createLinearGradient(0, y, 0, y + barH);
    grad.addColorStop(0, rgba(secondary, 0.95));
    grad.addColorStop(1, rgba(primary, 0.9));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(x, y, barWidth, barH, barWidth / 2);
    ctx.fill();
  }
}

function renderHaloPulse(rc: VisualizerRenderContext, primary: RgbColor, secondary: RgbColor): void {
  const { ctx, width, height, centerRadius, bass, mid, beat, time, freq } = rc;
  const cx = width / 2;
  const cy = height / 2;
  const maxR = Math.min(width, height) * 0.48;
  const baseR = centerRadius > 0 ? centerRadius : Math.min(width, height) * 0.18;

  // Soft radial ambient glow behind center
  const glowR = baseR + (maxR - baseR) * (0.45 + bass * 0.45 + beat * 0.25);
  const ambient = ctx.createRadialGradient(cx, cy, baseR * 0.5, cx, cy, glowR);
  ambient.addColorStop(0, rgba(primary, 0.26 + beat * 0.2));
  ambient.addColorStop(0.55, rgba(secondary, 0.12 + mid * 0.12));
  ambient.addColorStop(1, rgba(primary, 0));
  ctx.fillStyle = ambient;
  ctx.beginPath();
  ctx.arc(cx, cy, glowR, 0, Math.PI * 2);
  ctx.fill();

  // Concentric harmonic pulsing rings
  const ringCount = rc.variant === "fullscreen" ? 6 : 4;
  for (let r = 0; r < ringCount; r++) {
    const progress = r / ringCount;
    const bandVal = sampleFreq(freq, progress * 0.7);
    const ringRadius = baseR + 14 + progress * (maxR - baseR - 14) * (0.72 + bass * 0.25 + beat * 0.14);

    ctx.beginPath();
    const points = 96;
    for (let i = 0; i <= points; i++) {
      const a = (i / points) * Math.PI * 2;
      const harmonic = Math.sin(a * (3 + r) + time * (1.2 + r * 0.35)) * (4 + bandVal * 26 + beat * 12);
      const rad = ringRadius + harmonic;
      const x = cx + Math.cos(a) * rad;
      const y = cy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();

    const color = r % 2 === 0 ? primary : secondary;
    ctx.strokeStyle = rgba(color, (1 - progress * 0.65) * (0.35 + bandVal * 0.55 + beat * 0.25));
    ctx.lineWidth = rc.variant === "fullscreen" ? 2.2 - progress * 0.8 : 1.6;
    ctx.stroke();
  }
}

function renderSpectrumCrown(rc: VisualizerRenderContext, primary: RgbColor, secondary: RgbColor): void {
  const { ctx, width, height, centerRadius, bass, beat, time, freq } = rc;
  const cx = width / 2;
  const cy = height / 2;
  const minDim = Math.min(width, height);
  const innerR = centerRadius > 0 ? centerRadius + 10 + beat * 10 : minDim * 0.21;
  const maxBarLen = Math.max(24, minDim * 0.46 - innerR);
  const barCount = rc.variant === "fullscreen" ? 96 : 56;

  // Inner bass pulse ring
  ctx.beginPath();
  ctx.arc(cx, cy, innerR - 4, 0, Math.PI * 2);
  ctx.strokeStyle = rgba(primary, 0.35 + beat * 0.45);
  ctx.lineWidth = 2 + bass * 3;
  ctx.stroke();

  const rotation = time * 0.16;
  for (let i = 0; i < barCount; i++) {
    // Mirror symmetry left & right for crown aesthetic
    const half = barCount / 2;
    const mirrorIdx = i < half ? i : barCount - 1 - i;
    const binNorm = mirrorIdx / half;
    const mag = sampleFreq(freq, binNorm);
    const barLen = 6 + Math.pow(mag, 1.15) * maxBarLen * (0.85 + beat * 0.35);

    const angle = (i / barCount) * Math.PI * 2 - Math.PI / 2 + rotation;
    const x1 = cx + Math.cos(angle) * innerR;
    const y1 = cy + Math.sin(angle) * innerR;
    const x2 = cx + Math.cos(angle) * (innerR + barLen);
    const y2 = cy + Math.sin(angle) * (innerR + barLen);

    const grad = ctx.createLinearGradient(x1, y1, x2, y2);
    grad.addColorStop(0, rgba(primary, 0.88));
    grad.addColorStop(1, rgba(secondary, 0.95));

    ctx.strokeStyle = grad;
    ctx.lineWidth = rc.variant === "fullscreen" ? 3.5 : 2.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
}

function drawPrismWaveLayer(
  rc: VisualizerRenderContext,
  layer: number,
  layers: number,
  ampScale: number,
  primary: RgbColor,
  secondary: RgbColor,
): void {
  const { ctx, width, height, centerRadius, mid, treble, beat, time, timeDomain, freq } = rc;
  const cy = height / 2;
  const layerNorm = layer / layers;
  const color = layer % 2 === 0 ? primary : secondary;
  const points = 72;
  const dir = layer % 2 === 0 ? 1 : -1;

  ctx.beginPath();
  for (let i = 0; i <= points; i++) {
    const xNorm = i / points;
    const x = xNorm * width;
    const tdIdx = Math.min(timeDomain.length - 1, Math.floor(xNorm * (timeDomain.length - 1)));
    const waveVal = timeDomain.length > 0 ? (timeDomain[tdIdx] - 128) / 128 : 0;
    const freqBoost = sampleFreq(freq, Math.abs(xNorm - 0.5) * 1.6);

    const edgeTaper = Math.sin(xNorm * Math.PI);
    const distFromCenter = Math.abs(x - width / 2);
    const flankBoost = centerRadius > 0 && distFromCenter < centerRadius * 0.9 ? 0.45 : 1.0;

    const phaseOffset = time * (1.5 + layer * 0.45) + layer * 1.1;
    const harmonic = Math.sin(xNorm * Math.PI * (3 + layer) + phaseOffset) * (0.35 + mid * 0.65);
    const y = cy + (waveVal * 0.9 + harmonic * 0.5 + freqBoost * 0.3 * dir) * ampScale * edgeTaper * flankBoost;

    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }

  ctx.strokeStyle = rgba(color, 0.28 + (1 - layerNorm) * (0.45 + treble * 0.3));
  ctx.lineWidth = rc.variant === "fullscreen" ? 3 - layer * 0.35 : 2;
  ctx.stroke();

  ctx.lineTo(width, cy);
  ctx.lineTo(0, cy);
  ctx.closePath();
  ctx.fillStyle = rgba(color, 0.04 + beat * 0.04);
  ctx.fill();
}

function renderPrismWave(rc: VisualizerRenderContext, primary: RgbColor, secondary: RgbColor): void {
  const { height, bass, beat } = rc;
  const layers = rc.variant === "fullscreen" ? 5 : 3;
  const ampScale = (height * 0.24) * (0.55 + bass * 0.7 + beat * 0.45);

  for (let layer = 0; layer < layers; layer++) {
    drawPrismWaveLayer(rc, layer, layers, ampScale, primary, secondary);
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
  secondary: RgbColor,
): void {
  const { ctx, width, height, beat } = rc;
  const cx = width / 2;
  const cy = height / 2;
  const prev = particles[(index + 5) % particles.length];
  const pr = minR + prev.radiusNorm * (maxR - minR);
  const px = cx + Math.cos(prev.angle) * pr;
  const py = cy + Math.sin(prev.angle) * pr;
  const dist = Math.hypot(x - px, y - py);
  if (dist >= 140) return;

  ctx.strokeStyle = rgba(secondary, (1 - dist / 140) * 0.22 * (0.5 + beat));
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(px, py);
  ctx.stroke();
}

function renderKineticOrbit(rc: VisualizerRenderContext, primary: RgbColor, secondary: RgbColor): void {
  const { ctx, width, height, centerRadius, bass, mid, beat, energy, particles } = rc;
  const cx = width / 2;
  const cy = height / 2;
  const minR = centerRadius > 0 ? centerRadius + 12 : Math.min(width, height) * 0.14;
  const maxR = Math.hypot(cx, cy) * 0.96;
  const stepSpeed = 0.35 + energy * 1.8 + beat * 2.2;

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    p.radiusNorm += p.speed * stepSpeed;
    p.angle += 0.002 + mid * 0.008;
    if (p.radiusNorm > 1) p.radiusNorm = 0.02;

    const r = minR + p.radiusNorm * (maxR - minR);
    const x = cx + Math.cos(p.angle) * r;
    const y = cy + Math.sin(p.angle) * r;
    const size = p.size * (0.85 + beat * 0.95 + bass * 0.5);
    const fade = Math.sin(p.radiusNorm * Math.PI);
    const color = i % 2 === 0 ? primary : secondary;

    ctx.fillStyle = rgba(color, p.alpha * fade * (0.55 + energy * 0.55));
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();

    if (rc.variant === "fullscreen" && i % 3 === 0) {
      drawConstellationLink(rc, particles, i, x, y, minR, maxR, secondary);
    }
  }
}

function renderAuroraSilk(rc: VisualizerRenderContext, primary: RgbColor, secondary: RgbColor): void {
  const { ctx, width, height, centerRadius, bass, mid, treble, beat, time, freq } = rc;
  const cx = width / 2;
  const cy = height / 2;
  const minDim = Math.min(width, height);
  const baseR = centerRadius > 0 ? centerRadius + 16 : minDim * 0.2;
  const reach = minDim * 0.48 - baseR;
  const petals = rc.variant === "fullscreen" ? 5 : 3;

  for (let p = 0; p < petals; p++) {
    const pNorm = p / petals;
    const color = p % 2 === 0 ? primary : secondary;
    const points = 84;

    ctx.beginPath();
    for (let i = 0; i <= points; i++) {
      const a = (i / points) * Math.PI * 2;
      const fVal = sampleFreq(freq, (i % (points / 2)) / (points / 2));
      const lobe = Math.sin(a * (3 + (p % 3)) + time * (0.65 + p * 0.18) * (p % 2 === 0 ? 1 : -1));
      const wave = Math.cos(a * 5 - time * 1.1) * (0.3 + treble * 0.7);
      const r = baseR + reach * (0.35 + pNorm * 0.55)
        + lobe * (18 + bass * 42 + beat * 24)
        + wave * (10 + fVal * 32 + mid * 20);

      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();

    const grad = ctx.createRadialGradient(cx, cy, baseR * 0.7, cx, cy, baseR + reach);
    grad.addColorStop(0, rgba(color, 0.04));
    grad.addColorStop(0.7, rgba(color, 0.14 + beat * 0.1));
    grad.addColorStop(1, rgba(color, 0.02));
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.strokeStyle = rgba(color, 0.35 + (1 - pNorm) * 0.35 + beat * 0.2);
    ctx.lineWidth = rc.variant === "fullscreen" ? 1.8 : 1.3;
    ctx.stroke();
  }
}

export function renderVisualizerFrame(mode: VisualizerModeId, rc: VisualizerRenderContext): void {
  const { ctx, width, height, accentHex, variant } = rc;
  ctx.clearRect(0, 0, width, height);

  const primary = hexToRgb(accentHex);
  const secondary = shiftColor(primary, 38, 65, 85);

  if (variant === "mini") {
    drawMiniBars(rc, primary, secondary);
    return;
  }

  switch (mode) {
    case "halo-pulse":
      renderHaloPulse(rc, primary, secondary);
      break;
    case "spectrum-crown":
      renderSpectrumCrown(rc, primary, secondary);
      break;
    case "prism-wave":
      renderPrismWave(rc, primary, secondary);
      break;
    case "kinetic-orbit":
      renderKineticOrbit(rc, primary, secondary);
      break;
    case "aurora-silk":
      renderAuroraSilk(rc, primary, secondary);
      break;
  }
}
