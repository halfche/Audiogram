<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, useTemplateRef } from "vue";
import { usePlayerStore } from "@/modules/player/store/player.store";
import { useVisualizerStore } from "@/modules/player/store/visualizer.store";
import { useAudioVisualizer } from "@/modules/player/composables/useAudioVisualizer";
import {
  createOrbitParticles,
  renderVisualizerFrame,
  type VisualizerVariant,
} from "@/modules/player/lib/visualizer-renderers";
import type { VisualizerModeId, VisualizerTheme } from "@/modules/player/lib/visualizer-modes";

interface Props {
  mode: VisualizerModeId;
  variant?: VisualizerVariant;
  theme?: VisualizerTheme;
  accentColor?: string;
  centerRadius?: number;
}

const props = withDefaults(defineProps<Props>(), {
  variant: "preview",
  theme: undefined,
  accentColor: "#8b5cf6",
  centerRadius: 0,
});

const canvasRef = useTemplateRef<HTMLCanvasElement>("canvasRef");
const playerStore = usePlayerStore();
const visualizerStore = useVisualizerStore();
const resolvedTheme = computed(() => props.theme ?? visualizerStore.theme);
const {
  frequencyData,
  timeDomainData,
  logBands,
  peakBands,
  bass,
  mid,
  presence,
  treble,
  energy,
  beat,
  zeroCrossing,
} = useAudioVisualizer();

const particles = createOrbitParticles(128);
const size = ref({ width: 320, height: 180 });

let observer: ResizeObserver | null = null;
let drawRaf: number | null = null;
let startTime = performance.now();
let prevFrameTime = startTime;

const syncSize = () => {
  const canvas = canvasRef.value;
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.floor(rect.width));
  const h = Math.max(1, Math.floor(rect.height));
  size.value = { width: w, height: h };

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
  }
};

const drawLoop = (now: number) => {
  const dt = Math.min(0.05, Math.max(0.004, (now - prevFrameTime) / 1000));
  prevFrameTime = now;

  const canvas = canvasRef.value;
  if (canvas) {
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ctx.save();
      ctx.scale(dpr, dpr);
      renderVisualizerFrame(props.mode, {
        ctx,
        width: size.value.width,
        height: size.value.height,
        variant: props.variant,
        theme: resolvedTheme.value,
        centerRadius: props.centerRadius,
        freq: frequencyData.value,
        timeDomain: timeDomainData.value,
        logBands: logBands.value,
        peakBands: peakBands.value,
        bass: bass.value,
        mid: mid.value,
        presence: presence.value,
        treble: treble.value,
        energy: energy.value,
        beat: beat.value,
        zeroCrossing: zeroCrossing.value,
        time: (now - startTime) / 1000,
        dt,
        accentHex: props.accentColor,
        isPlaying: playerStore.isPlaying,
        particles,
      });
      ctx.restore();
    }
  }
  drawRaf = requestAnimationFrame(drawLoop);
};

onMounted(() => {
  startTime = performance.now();
  prevFrameTime = startTime;
  syncSize();
  if (canvasRef.value && typeof ResizeObserver !== "undefined") {
    observer = new ResizeObserver(syncSize);
    observer.observe(canvasRef.value);
  }
  drawRaf = requestAnimationFrame(drawLoop);
});

onUnmounted(() => {
  observer?.disconnect();
  observer = null;
  if (drawRaf !== null) {
    cancelAnimationFrame(drawRaf);
    drawRaf = null;
  }
});
</script>

<template>
  <canvas
    ref="canvasRef"
    class="block size-full pointer-events-none select-none"
    aria-hidden="true"
  />
</template>
