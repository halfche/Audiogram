<script setup lang="ts">
import { computed } from "vue";
import { Button } from "@/components/ui/button";
import { tintedSurface } from "@/lib/color/tinted-surface";
import AudioVisualizerCanvas from "@/modules/player/components/visualizer/AudioVisualizerCanvas.vue";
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

const surface = computed(() => tintedSurface(props.coverColor));
const activeMode = computed(() => visualizerStore.mode);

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
      <div class="flex items-center gap-2 min-w-0">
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

    <!-- Clickable live rhythm-reactive preview stage -->
    <button
      type="button"
      class="group relative mt-2.5 block h-32 w-full overflow-hidden rounded-lg border border-white/10 text-left transition-transform duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      :style="{ backgroundColor: surface.background }"
      :aria-label="$t('player.openGraphicFullscreen')"
      @click="openFullscreen"
    >
      <AudioVisualizerCanvas
        :mode="activeMode"
        variant="preview"
        :accent-color="props.coverColor === '#535353' ? '#8b5cf6' : props.coverColor"
      />
      <div
        class="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/75 via-black/30 to-transparent px-3 py-2"
      >
        <span class="text-xs font-medium text-white/90">
          {{ playerStore.isPlaying ? $t("player.liveRhythmSync") : $t("player.readyToSync") }}
        </span>
        <span class="inline-flex items-center gap-1 text-[11px] font-medium text-white/80 opacity-85 transition-opacity group-hover:opacity-100">
          <IconMaximize class="size-3" />
          {{ $t("player.clickForFullscreen") }}
        </span>
      </div>
    </button>

    <!-- Rhythm-synced graphic style selector (choose before entering fullscreen) -->
    <div class="mt-2.5 grid grid-cols-2 gap-1.5">
      <button
        v-for="item in VISUALIZER_MODES"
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
