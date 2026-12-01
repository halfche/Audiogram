import { onMounted, onUnmounted, ref, shallowRef } from "vue";
import { usePlayerStore } from "../store/player.store";

export interface AudioFrameMetrics {
  frequencyData: Uint8Array;
  timeDomainData: Uint8Array;
  bass: number;
  mid: number;
  treble: number;
  energy: number;
  beat: number;
  isPlaying: boolean;
}

const DEFAULT_BINS = 128;

function averageBand(data: Uint8Array, start: number, end: number): number {
  const safeStart = Math.max(0, start);
  const safeEnd = Math.min(data.length, end);
  if (safeEnd <= safeStart) return 0;
  let sum = 0;
  for (let i = safeStart; i < safeEnd; i++) {
    sum += data[i];
  }
  return sum / ((safeEnd - safeStart) * 255);
}

export function useAudioVisualizer() {
  const playerStore = usePlayerStore();

  const bass = ref(0);
  const mid = ref(0);
  const treble = ref(0);
  const energy = ref(0);
  const beat = ref(0);

  const frequencyData = shallowRef<Uint8Array>(new Uint8Array(DEFAULT_BINS));
  const timeDomainData = shallowRef<Uint8Array>(new Uint8Array(DEFAULT_BINS));

  let rafId: number | null = null;
  let prevBass = 0;
  let smoothBass = 0;
  let smoothMid = 0;
  let smoothTreble = 0;
  let beatEnvelope = 0;
  let phase = 0;

  const tick = () => {
    phase += 0.032;
    const graph = playerStore.player?.graph ?? null;
    const playing = playerStore.isPlaying;

    if (graph && playing) {
      const freq = graph.getFrequencyData();
      const time = graph.getTimeDomainData();

      if (freq.length > 0) {
        frequencyData.value = freq;
        timeDomainData.value = time;

        const len = freq.length;
        const rawBass = averageBand(freq, 0, Math.max(4, Math.floor(len * 0.08)));
        const rawMid = averageBand(freq, Math.floor(len * 0.08), Math.floor(len * 0.36));
        const rawTreble = averageBand(freq, Math.floor(len * 0.36), Math.floor(len * 0.85));

        smoothBass = smoothBass * 0.65 + rawBass * 0.35;
        smoothMid = smoothMid * 0.72 + rawMid * 0.28;
        smoothTreble = smoothTreble * 0.72 + rawTreble * 0.28;

        const bassDelta = rawBass - prevBass;
        prevBass = rawBass;

        if (bassDelta > 0.045 || rawBass > 0.68) {
          beatEnvelope = Math.min(1, Math.max(beatEnvelope, rawBass * 1.15 + bassDelta * 2.2));
        }
        else {
          beatEnvelope *= 0.88;
        }
      }
    }
    else {
      // Gentle breathing idle envelope when paused
      const idle = 0.06 + Math.sin(phase) * 0.025;
      smoothBass = smoothBass * 0.9 + idle * 0.1;
      smoothMid = smoothMid * 0.9 + idle * 0.8 * 0.1;
      smoothTreble = smoothTreble * 0.9 + idle * 0.5 * 0.1;
      beatEnvelope *= 0.88;

      const fallbackFreq = frequencyData.value;
      const fallbackTime = timeDomainData.value;
      for (let i = 0; i < fallbackFreq.length; i++) {
        const wave = Math.sin(phase * 1.4 + i * 0.18) * 0.5 + 0.5;
        fallbackFreq[i] = Math.round(wave * (playing ? 42 : 22));
      }
      for (let i = 0; i < fallbackTime.length; i++) {
        fallbackTime[i] = Math.round(128 + Math.sin(phase * 2 + i * 0.14) * 10);
      }
    }

    bass.value = smoothBass;
    mid.value = smoothMid;
    treble.value = smoothTreble;
    energy.value = smoothBass * 0.5 + smoothMid * 0.32 + smoothTreble * 0.18;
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
    bass,
    mid,
    treble,
    energy,
    beat,
  };
}
