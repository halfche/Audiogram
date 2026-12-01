<script setup lang="ts">
import { onMounted, onUnmounted, ref, useTemplateRef } from "vue";
import { usePlayerStore } from "@/modules/player/store/player.store";
import { useAudioVisualizer } from "@/modules/player/composables/useAudioVisualizer";
import {
  createOrbitParticles,
  renderVisualizerFrame,
  type VisualizerVariant,
} from "@/modules/player/lib/visualizer-renderers";
import type { VisualizerModeId } from "@/modules/player/lib/visualizer-modes";

interface Props {
  mode: VisualizerModeId;
  variant?: VisualizerVariant;
  accentColor?: string;
  centerRadius?: number;
}

const props = withDefaults(defineProps<Props>(), {
  variant: "preview",
  accentColor: "#8b5cf6",
  centerRadius: 0,
});

const canvasRef = useTemplateRef<HTMLCanvasElement>("canvasRef");
const playerStore = usePlayerStore();
const { frequencyData, timeDomainData, bass, mid, treble, energy, beat } = useAudioVisualizer();

const particles = createOrbitParticles(96);
const size = ref({ width: 320, height: 180 });

let observer: ResizeObserver | null = null;
let drawRaf: number | null = null;
let startTime = performance.now();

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
        centerRadius: props.centerRadius,
        freq: frequencyData.value,
        timeDomain: timeDomainData.value,
        bass: bass.value,
        mid: mid.value,
        treble: treble.value,
        energy: energy.value,
        beat: beat.value,
        time: (now - startTime) / 1000,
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
