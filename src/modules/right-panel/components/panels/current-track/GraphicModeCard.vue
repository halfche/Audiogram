<script setup lang="ts">
import { computed } from "vue";
import { Button } from "@/components/ui/button";
import NuxtImage from "@/components/ui/image/NuxtImage.vue";
import { tintedSurface } from "@/lib/color/tinted-surface";
import AudioVisualizerCanvas from "@/modules/player/components/visualizer/AudioVisualizerCanvas.vue";
import { useCurrentTrackCover } from "@/modules/player/composables/useCurrentTrackCover";
import { VISUALIZER_MODES, type VisualizerModeId } from "@/modules/player/lib/visualizer-modes";
import { usePlayerStore } from "@/modules/player/store/player.store";
import { useVisualizerStore } from "@/modules/player/store/visualizer.store";
import IconMaximize from "~icons/tabler/arrows-maximize";
import IconSparkles from "~icons/tabler/sparkles";

const props = defineProps<{
  coverColor: string;
}>();

const playerStore = usePlayerStore();
const visualizerStore = useVisualizerStore();
const { coverUrl } = useCurrentTrackCover();

const edgeModes = VISUALIZER_MODES.filter(item => item.category === "edge");
const centerModes = VISUALIZER_MODES.filter(item => item.category === "center");
const surface = computed(() => tintedSurface(props.coverColor));
const activeMode = computed(() => visualizerStore.mode);
const isLightTheme = computed(() => visualizerStore.theme === "light");
const accentHex = computed(() => (props.coverColor === "#535353" ? "#8b5cf6" : props.coverColor));
const stageStyle = computed(() => (isLightTheme.value
  ? { background: `radial-gradient(circle at 50% 45%, ${accentHex.value}22 0%, #f8fafc 72%, #eef2f6 100%)` }
  : { backgroundColor: surface.value.background }));

const selectMode = (id: VisualizerModeId) => {
  visualizerStore.setMode(id);
};

const openFullscreen = () => {
  visualizerStore.openFullscreen("graphic");
};
</script>

<template>
  <section
    class="rounded-xl border border-border/60 bg-muted/40 p-3.5 transition-[border-color,background-color] duration-300"
  >
    <div class="flex items-center justify-between gap-2">
      <div class="flex min-w-0 items-center gap-2">
        <IconSparkles class="size-4 shrink-0 text-primary" />
        <h3 class="truncate text-sm font-semibold text-foreground">
          {{ $t("player.graphicMode") }}
        </h3>
      </div>
      <Button
        variant="ghost"
        size="sm"
        class="-mr-1.5 h-7 gap-1.5 rounded-lg px-2 text-xs font-medium text-muted-foreground hover:text-foreground"
        @click="openFullscreen"
      >
        <IconMaximize class="size-3.5" />
        <span>{{ $t("player.fullscreen") }}</span>
      </Button>
    </div>

    <!-- Clickable live rhythm-reactive preview stage with blurred album artwork backdrop -->
    <button
      type="button"
      class="group relative mt-2.5 block h-36 w-full overflow-hidden rounded-lg border text-left transition-transform duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      :class="isLightTheme ? 'border-zinc-900/12' : 'border-white/12'"
      :style="stageStyle"
      :aria-label="$t('player.openGraphicFullscreen')"
      @click="openFullscreen"
    >
      <div
        v-if="coverUrl"
        class="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <NuxtImage
          v-slot="{ imgAttrs, isLoaded, src }"
          :src="coverUrl"
          fallback-src="/img/fallback.svg"
          alt=""
          custom
        >
          <img
            :key="src"
            v-bind="imgAttrs"
            :src="src"
            alt=""
            draggable="false"
            class="size-full scale-125 object-cover blur-2xl saturate-150 transition-opacity duration-500"
            :class="isLoaded
              ? (isLightTheme ? 'opacity-35' : 'opacity-45')
              : 'opacity-0'"
          >
        </NuxtImage>
        <div
          class="absolute inset-0"
          :class="isLightTheme ? 'bg-white/55' : 'bg-zinc-950/55'"
        />
      </div>

      <AudioVisualizerCanvas
        :mode="activeMode"
        variant="preview"
        :accent-color="accentHex"
        class="relative z-10"
      />
      <div
        class="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-center justify-between px-3 py-2 backdrop-blur-md"
        :class="isLightTheme
          ? 'border-t border-white/60 bg-white/55'
          : 'border-t border-white/10 bg-black/35'"
      >
        <span
          class="text-xs font-medium"
          :class="isLightTheme ? 'text-zinc-900' : 'text-white/95'"
        >
          {{ playerStore.isPlaying ? $t("player.liveRhythmSync") : $t("player.readyToSync") }}
        </span>
        <span
          class="inline-flex items-center gap-1 text-[11px] font-medium opacity-90 transition-opacity group-hover:opacity-100"
          :class="isLightTheme ? 'text-zinc-800' : 'text-white/85'"
        >
          <IconMaximize class="size-3" />
          {{ $t("player.clickForFullscreen") }}
        </span>
      </div>
    </button>

    <!-- Rhythm-synced graphic style selector (Edge/Perimeter modes first, then Center modes) -->
    <div class="mt-2.5 grid grid-cols-2 gap-1.5">
      <button
        v-for="item in edgeModes"
        :key="item.id"
        type="button"
        class="flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        :class="activeMode === item.id
          ? 'border-primary/60 bg-primary/15 text-foreground'
          : 'border-border/50 bg-card/60 text-muted-foreground hover:bg-accent hover:text-foreground'"
        @click="selectMode(item.id)"
      >
        <span
          class="size-2 shrink-0 rounded-full"
          :style="{
            background: `linear-gradient(135deg, ${item.previewColors[0]}, ${item.previewColors[1]})`,
          }"
        />
        <span class="truncate">{{ $t(item.labelKey) }}</span>
      </button>
    </div>

    <div class="my-2 h-px w-full bg-border/50" />

    <div class="grid grid-cols-2 gap-1.5">
      <button
        v-for="item in centerModes"
        :key="item.id"
        type="button"
        class="flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        :class="activeMode === item.id
          ? 'border-primary/60 bg-primary/15 text-foreground'
          : 'border-border/50 bg-card/60 text-muted-foreground hover:bg-accent hover:text-foreground'"
        @click="selectMode(item.id)"
      >
        <span
          class="size-2 shrink-0 rounded-full"
          :style="{
            background: `linear-gradient(135deg, ${item.previewColors[0]}, ${item.previewColors[1]})`,
          }"
        />
        <span class="truncate">{{ $t(item.labelKey) }}</span>
      </button>
    </div>
  </section>
</template>
