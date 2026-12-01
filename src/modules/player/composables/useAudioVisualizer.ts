import { onMounted, onUnmounted, ref, shallowRef } from "vue";
import { usePlayerStore } from "../store/player.store";

export const LOG_BAND_COUNT = 64;
const DEFAULT_BINS = 2048;
const FLUX_HISTORY_SIZE = 24;
const MIN_HZ = 28;
const MAX_HZ = 14500;
const LOG_RATIO = MAX_HZ / MIN_HZ;

function freqToBin(hz: number, sampleRate: number, fftSize: number): number {
  return (hz * fftSize) / sampleRate;
}

function sampleHzBand(
  freq: Uint8Array,
  lowHz: number,
  highHz: number,
  sampleRate: number,
  fftSize: number,
): number {
  if (freq.length === 0) return 0;
  const maxBin = freq.length - 1;
  const startBin = Math.max(0, Math.floor(freqToBin(lowHz, sampleRate, fftSize)));
  const endBin = Math.min(maxBin, Math.max(startBin + 1, Math.ceil(freqToBin(highHz, sampleRate, fftSize))));

  let sum = 0;
  let peak = 0;
  let count = 0;
  for (let i = startBin; i <= endBin; i++) {
    const val = freq[i] / 255;
    sum += val;
    if (val > peak) peak = val;
    count++;
  }
  if (count === 0) return 0;
  const avg = sum / count;
  return avg * 0.55 + peak * 0.45;
}

function findRisingZeroCrossing(timeDomain: Uint8Array): number {
  const limit = Math.floor(timeDomain.length * 0.45);
  for (let i = 1; i < limit; i++) {
    if (timeDomain[i - 1] < 128 && timeDomain[i] >= 128) {
      return i;
    }
  }
  return 0;
}

function configureAnalyserNode(analyser: AnalyserNode): void {
  try {
    analyser.fftSize = 4096;
    analyser.smoothingTimeConstant = 0.64;
    analyser.minDecibels = -88;
    analyser.maxDecibels = -10;
  }
  catch {
    // Keep current analyser settings if browser rejects reassignment
  }
}

function updateLogBandsFromFreq(
  freq: Uint8Array,
  sampleRate: number,
  fftSize: number,
  dt: number,
  bands: Float32Array,
  peaks: Float32Array,
  prevBandRaw: Float32Array,
): { lowFlux: number; highFlux: number } {
  let lowFlux = 0;
  let highFlux = 0;

  for (let b = 0; b < LOG_BAND_COUNT; b++) {
    const hzLow = MIN_HZ * Math.pow(LOG_RATIO, b / LOG_BAND_COUNT);
    const hzHigh = MIN_HZ * Math.pow(LOG_RATIO, (b + 1) / LOG_BAND_COUNT);
    const raw = sampleHzBand(freq, hzLow, hzHigh, sampleRate, fftSize);
    const tilt = 0.92 + (b / LOG_BAND_COUNT) * 0.28;
    const shaped = Math.min(1, Math.pow(raw * tilt, 1.06));

    const diff = shaped - prevBandRaw[b];
    if (diff > 0) {
      if (b < 16) lowFlux += diff * 1.4;
      else if (b < 48) highFlux += diff * 0.7;
    }
    prevBandRaw[b] = shaped;

    const alpha = shaped > bands[b] ? 0.74 : 0.26;
    bands[b] = bands[b] * (1 - alpha) + shaped * alpha;
    peaks[b] = bands[b] >= peaks[b] ? bands[b] : Math.max(bands[b], peaks[b] - dt * 0.48);
  }

  return { lowFlux, highFlux };
}

function fillIdleFallback(
  phase: number,
  dt: number,
  playing: boolean,
  bands: Float32Array,
  peaks: Float32Array,
  freq: Uint8Array,
  time: Uint8Array,
): void {
  for (let b = 0; b < LOG_BAND_COUNT; b++) {
    const wave = Math.sin(phase * 1.4 + b * 0.22) * 0.5 + 0.5;
    const target = wave * (playing ? 0.22 : 0.09);
    bands[b] = bands[b] * 0.86 + target * 0.14;
    peaks[b] = Math.max(bands[b], peaks[b] - dt * 0.35);
  }

  const limit = Math.min(256, freq.length);
  for (let i = 0; i < limit; i++) {
    const wave = Math.sin(phase * 1.4 + i * 0.18) * 0.5 + 0.5;
    freq[i] = Math.round(wave * (playing ? 40 : 18));
    time[i] = Math.round(128 + Math.sin(phase * 2 + i * 0.12) * (playing ? 16 : 8));
  }
}

export function useAudioVisualizer() {
  const playerStore = usePlayerStore();

  const bass = ref(0);
  const mid = ref(0);
  const treble = ref(0);
  const presence = ref(0);
  const energy = ref(0);
  const beat = ref(0);
  const zeroCrossing = ref(0);

  const frequencyData = shallowRef<Uint8Array<ArrayBuffer>>(new Uint8Array(DEFAULT_BINS));
  const timeDomainData = shallowRef<Uint8Array<ArrayBuffer>>(new Uint8Array(DEFAULT_BINS));
  const logBands = shallowRef<Float32Array<ArrayBuffer>>(new Float32Array(LOG_BAND_COUNT));
  const peakBands = shallowRef<Float32Array<ArrayBuffer>>(new Float32Array(LOG_BAND_COUNT));

  let rafId: number | null = null;
  let smoothSubBass = 0;
  let smoothBass = 0;
  let smoothMid = 0;
  let smoothPresence = 0;
  let smoothTreble = 0;
  let beatEnvelope = 0;
  let phase = 0;
  let lastNow = 0;
  let configuredAnalyser: AnalyserNode | null = null;

  const prevBandRaw = new Float32Array(LOG_BAND_COUNT);
  const fluxHistory = new Float32Array(FLUX_HISTORY_SIZE);
  let fluxIndex = 0;

  const processLiveFrame = (analyser: AnalyserNode, dt: number) => {
    if (configuredAnalyser !== analyser) {
      configuredAnalyser = analyser;
      configureAnalyserNode(analyser);
    }

    const binCount = analyser.frequencyBinCount;
    if (frequencyData.value.length !== binCount) {
      frequencyData.value = new Uint8Array(binCount);
      timeDomainData.value = new Uint8Array(binCount);
    }

    const freq = frequencyData.value;
    const time = timeDomainData.value;
    analyser.getByteFrequencyData(freq);
    analyser.getByteTimeDomainData(time);

    const sampleRate = analyser.context.sampleRate || 48000;
    const fftSize = analyser.fftSize || binCount * 2;
    const { lowFlux, highFlux } = updateLogBandsFromFreq(
      freq,
      sampleRate,
      fftSize,
      dt,
      logBands.value,
      peakBands.value,
      prevBandRaw,
    );

    smoothSubBass = smoothSubBass * 0.56 + sampleHzBand(freq, 24, 85, sampleRate, fftSize) * 0.44;
    smoothBass = smoothBass * 0.54 + sampleHzBand(freq, 85, 220, sampleRate, fftSize) * 0.46;
    smoothMid = smoothMid * 0.62 + sampleHzBand(freq, 250, 2200, sampleRate, fftSize) * 0.38;
    smoothPresence = smoothPresence * 0.64 + sampleHzBand(freq, 2200, 6000, sampleRate, fftSize) * 0.36;
    smoothTreble = smoothTreble * 0.64 + sampleHzBand(freq, 6000, 15000, sampleRate, fftSize) * 0.36;

    const totalFlux = lowFlux * 0.085 + highFlux * 0.028;
    let histSum = 0;
    for (let h = 0; h < FLUX_HISTORY_SIZE; h++) histSum += fluxHistory[h];
    const avgFlux = histSum / FLUX_HISTORY_SIZE;
    fluxHistory[fluxIndex] = totalFlux;
    fluxIndex = (fluxIndex + 1) % FLUX_HISTORY_SIZE;

    const onset = Math.max(0, totalFlux - avgFlux * 1.28);
    if (onset > 0.035) {
      const punch = Math.min(1, 0.35 + onset * 3.4 + smoothSubBass * 0.35);
      beatEnvelope = Math.max(beatEnvelope, punch);
    }
    else {
      beatEnvelope *= Math.pow(0.06, dt);
    }

    zeroCrossing.value = findRisingZeroCrossing(time);
  };

  const processIdleFrame = (dt: number, playing: boolean) => {
    configuredAnalyser = null;
    const idleBase = playing ? 0.14 : 0.055;
    smoothSubBass = smoothSubBass * 0.88 + (idleBase + Math.sin(phase) * 0.02) * 0.12;
    smoothBass = smoothBass * 0.88 + (idleBase + Math.sin(phase * 1.1) * 0.025) * 0.12;
    smoothMid = smoothMid * 0.88 + (idleBase * 0.85 + Math.cos(phase * 0.9) * 0.02) * 0.12;
    smoothPresence = smoothPresence * 0.88 + idleBase * 0.65 * 0.12;
    smoothTreble = smoothTreble * 0.88 + idleBase * 0.5 * 0.12;
    beatEnvelope *= Math.pow(0.04, dt);

    fillIdleFallback(phase, dt, playing, logBands.value, peakBands.value, frequencyData.value, timeDomainData.value);
    zeroCrossing.value = 0;
  };

  const tick = (now: number) => {
    const dt = lastNow > 0 ? Math.min(0.05, Math.max(0.004, (now - lastNow) / 1000)) : 1 / 60;
    lastNow = now;
    phase += dt * 2.1;

    const graph = playerStore.player?.graph ?? null;
    const playing = playerStore.isPlaying;

    if (graph && playing) {
      processLiveFrame(graph.analyzer, dt);
    }
    else {
      processIdleFrame(dt, playing);
    }

    bass.value = smoothSubBass * 0.45 + smoothBass * 0.55;
    mid.value = smoothMid;
    treble.value = smoothTreble;
    presence.value = smoothPresence;
    energy.value = bass.value * 0.44 + smoothMid * 0.34 + smoothPresence * 0.12 + smoothTreble * 0.1;
    beat.value = beatEnvelope;

    rafId = requestAnimationFrame(tick);
  };

  onMounted(() => {
    rafId = requestAnimationFrame(tick);
  });

  onUnmounted(() => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  });

  return {
    frequencyData,
    timeDomainData,
    logBands,
    peakBands,
    bass,
    mid,
    treble,
    presence,
    energy,
    beat,
    zeroCrossing,
  };
}
