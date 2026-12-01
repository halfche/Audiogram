<template>
  <div>
    <Button
      class="rounded-full"
      size="icon-lg"
      variant="soft"
      color="neutral"
      :aria-label="$t('player.fullscreen')"
      @click="visualizerStore.toggleFullscreen('graphic')"
    >
      <component
        :is="ScreenIcon"
        class="size-6"
      />
    </Button>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { Button } from "@/components/ui/button";
import { useVisualizerStore } from "@/modules/player/store/visualizer.store";
import IconArrowsMinimize from "~icons/tabler/arrows-minimize";
import IconArrowsDiagonal2 from "~icons/tabler/arrows-diagonal-2";

const visualizerStore = useVisualizerStore();

const ScreenIcon = computed(() => {
  return visualizerStore.isFullscreenOpen ? IconArrowsMinimize : IconArrowsDiagonal2;
});
</script>
