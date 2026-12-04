<template>
  <div class="flex min-w-[180px] w-[30%] justify-end pr-1">
    <div class="flex w-full gap-0.5 justify-end items-center grow">
      <Button
        v-if="playerStore.currentTrack?.kind === 'library'"
        variant="ghost"
        color="muted"
        class="mr-1 hidden h-auto w-auto min-w-0 rounded-full py-1 pr-1.5! gap-0.5 text-sm font-medium text-muted-foreground select-none overflow-hidden xl:inline-flex"
        :aria-label="$t('player.chapters')"
        :title="$t('player.chapters')"
        @click="toggleChaptersPanel"
      >
        <AnimatePresence mode="wait">
          <motion.span
            :key="activeChapterSegment?.title ?? 'empty'"
            :initial="{ opacity: 0, y: -10, filter: 'blur(4px)' }"
            :animate="{ opacity: 1, y: 0, filter: 'blur(0px)' }"
            :exit="{ opacity: 0, y: 10, filter: 'blur(4px)' }"
            :transition="{ duration: 0.15, ease: 'easeInOut' }"
            class="block truncate"
          >
            {{ activeChapterSegment?.title ?? $t("player.chapters") }}
          </motion.span>
        </AnimatePresence>
        <IconChevronRight class="size-5 shrink-0" />
      </Button>

      <Button
        variant="ghost"
        color="muted"
        class="mr-1 h-auto rounded-full px-1.5 gap-0.5 py-1 text-xs font-medium text-muted-foreground select-none whitespace-nowrap xl:mr-2 xl:px-2 xl:text-sm"
        @click="toggleTimeDisplayMode"
      >
        <span>{{ timeDisplay.current }}</span>
        <span class="mx-0.5">/</span>
        <span :class="{ 'text-red-500 font-semibold': playerStore.isLiveStream }">
          {{ timeDisplay.duration }}
        </span>
      </Button>

      <VolumeButton />

      <div
        class="mx-0.5 inline-flex shrink-0 items-center rounded-full border p-0.5 transition-colors"
        :class="visualizerStore.isFullscreenOpen || visualizerStore.isPickerOpen
          ? 'border-primary/50 bg-primary/12 text-primary'
          : 'border-border/70 bg-muted/50 text-muted-foreground hover:border-border hover:text-foreground'"
      >
        <button
          type="button"
          class="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full px-2 text-xs font-medium transition-colors hover:bg-accent/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          :aria-label="$t('player.openGraphicFullscreen')"
          :title="`${$t('player.openGraphicFullscreen')} (V)`"
          @click="visualizerStore.openFullscreen('graphic')"
        >
          <span class="relative flex size-4.5 shrink-0 items-center justify-center overflow-hidden rounded-sm">
            <AudioVisualizerCanvas
              v-if="playerStore.isPlaying"
              :mode="visualizerStore.mode"
              variant="mini"
              :accent-color="playerColor.hex === '#535353' ? '#8b5cf6' : playerColor.hex"
            />
            <IconSparkles
              v-else
              class="size-4 text-primary"
            />
          </span>
          <span class="hidden whitespace-nowrap 2xl:inline">{{ $t("nav.visualizer") }}</span>
        </button>
        <span
          class="h-3.5 w-px bg-border/70"
          aria-hidden="true"
        />
        <button
          type="button"
          class="inline-flex size-7 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-accent/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          :aria-label="$t('player.chooseVisualizer')"
          :title="`${$t('player.chooseVisualizer')} (G)`"
          @click="visualizerStore.openPicker()"
        >
          <IconChevronUp class="size-3.5" />
        </button>
      </div>

      <Button
        size="icon-sm"
        variant="ghost"
        color="muted"
        :class="{ 'text-primary': isQueueOpen }"
        :aria-label="$t('queue.title')"
        :title="$t('queue.title')"
        @click="toggleQueuePanel"
      >
        <IconPlaylist class="size-4.5" />
      </Button>

      <MenuTrigger as-child>
        <Button
          class=" relative"
          size="icon-sm"
          variant="ghost"
          color="muted"
        >
          <IconCategory class="size-4.5" />

          <AnimatePresence>
            <motion.div
              v-if="playerStore.playbackRate !== 1"
              key="rate-badge"
              class="absolute top-0 -right-1 border-card border-2 bg-foreground text-card rounded-full h-3.5 flex items-center justify-center border-full"
              :initial="{ opacity: 0, scale: 0.5 }"
              :animate="{ opacity: 1, scale: 1 }"
              :exit="{ opacity: 0, scale: 0.5 }"
              :transition="{ duration: 0.10 }"
              layout
            >
              <span class="text-[8px] font-bold leading-none px-0.5 whitespace-nowrap">
                {{ formatPlaybackRate(playerStore.playbackRate) }}
              </span>
            </motion.div>
          </AnimatePresence>
        </Button>
      </MenuTrigger>

      <Menu
        class="w-52"
        anchor="bottom end"
        self="top end"
      >
        <MenuSub>
          <MenuSubTrigger>
            <IconMoonStars
              class="size-5"
            />
            <span>
              {{ $t("player.sleepTimer") }}
            </span>
            <span
              v-if="isSleepTimerActive"
              class="ml-auto text-xs text-muted-foreground"
            >
              {{ remainingText }}
            </span>
          </MenuSubTrigger>

          <MenuSubContent>
            <MenuLabel class="text-xs text-muted-foreground font-normal">
              {{ statusText }}
            </MenuLabel>
            <MenuSeparator />

            <MenuItem
              v-for="preset in presets"
              :key="preset.minutes"
              @click="setTimer(preset.minutes)"
            >
              <IconClockHour4 class="size-5 " />
              {{ t("common.minutesShort", { count: preset.minutes }) }}
            </MenuItem>

            <template v-if="isSleepTimerActive">
              <MenuSeparator />
              <MenuItem
                color="destructive"
                @click="cancelSleepTimer()"
              >
                <IconPlayerStop class="size-5" />
                {{ $t("player.cancelSleepTimer") }}
              </MenuItem>
            </template>
          </MenuSubContent>
        </MenuSub>
        <MenuSub>
          <MenuSubTrigger>
            <IconGauge class="size-5" />
            <span>
              {{ $t("player.playbackSpeed") }}
            </span>
            <span class="ml-auto text-xs text-muted-foreground">
              {{ formattedPlaybackRate }}
            </span>
          </MenuSubTrigger>

          <MenuSubContent>
            <MenuRadioGroup
              :model-value="String(playerStore.playbackRate)"
              @update:model-value="handlePlaybackRateChange"
            >
              <MenuRadioItem
                v-for="rate in playbackRatePresets"
                :key="rate"
                :value="String(rate)"
              >
                {{ formatPlaybackRate(rate) }}
              </MenuRadioItem>
            </MenuRadioGroup>
          </MenuSubContent>
        </MenuSub>
        <MenuSub>
          <MenuSubTrigger>
            <IconSparkles class="size-5" />
            <span>
              {{ $t("player.graphicMode") }}
            </span>
          </MenuSubTrigger>

          <MenuSubContent class="w-56">
            <MenuItem @click="visualizerStore.openFullscreen('graphic')">
              <IconMaximize class="size-4.5" />
              {{ $t("player.fullscreen") }}
            </MenuItem>
            <MenuItem @click="visualizerStore.openPicker()">
              <IconSparkles class="size-4.5" />
              {{ $t("player.chooseVisualizer") }}
            </MenuItem>
            <MenuSeparator />
            <div class="max-h-64 overflow-y-auto">
              <MenuRadioGroup
                :model-value="visualizerStore.mode"
                @update:model-value="handleVisualizerModeChange"
              >
                <MenuRadioItem
                  v-for="item in VISUALIZER_MODES"
                  :key="item.id"
                  :value="item.id"
                >
                  {{ $t(item.labelKey) }}
                </MenuRadioItem>
              </MenuRadioGroup>
            </div>
          </MenuSubContent>
        </MenuSub>

        <MenuItem @click="router.push(routeLocation.settingsAudio())">
          <IconEqualizer class="size-5" />
          {{ $t("player.equalizer") }}
        </MenuItem>
        <MenuItem
          v-if="pip.PIP_SUPPORTED"
          :class="{ 'text-primary': pip.isPipOpen.value }"
          @click="handlePipToggle"
        >
          <IconPIP class="size-5" />
          {{ $t("player.pip") }}
        </MenuItem>
      </Menu>
    </div>
  </div>
</template>

<script setup lang="ts">
import { AnimatePresence, motion } from "motion-v";
import type { App } from "vue";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { usePlayerStore } from "@/modules/player/store/player.store";
import { formatDuration } from "@/lib/format/time";
import { Button } from "@/components/ui/button";
import {
  Menu,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuTrigger,
} from "@/components/ui/menu";
import IconCategory from "~icons/tabler/category";
import IconMoonStars from "~icons/tabler/moon-stars";
import IconClockHour4 from "~icons/tabler/clock-hour-4";
import IconPlayerStop from "~icons/tabler/circle-minus";
import IconEqualizer from "~icons/tabler/adjustments-horizontal";
import IconPIP from "~icons/tabler/picture-in-picture";
import IconGauge from "~icons/tabler/gauge";
import IconChevronRight from "~icons/tabler/chevron-right";
import IconChevronUp from "~icons/tabler/chevron-up";
import IconSparkles from "~icons/tabler/sparkles";
import IconMaximize from "~icons/tabler/arrows-maximize";

import VolumeButton from "./actions/VolumeButton.vue";
import AudioVisualizerCanvas from "./visualizer/AudioVisualizerCanvas.vue";
import { useVisualizerStore } from "@/modules/player/store/visualizer.store";
import { useMobilePlayerColor } from "@/modules/player/composables/useMobilePlayerColor";
import { isVisualizerModeId, VISUALIZER_MODES } from "@/modules/player/lib/visualizer-modes";
import { useRouter } from "vue-router";
import { routeLocation } from "@/app/router/route-locations";
import type { Pinia } from "pinia";
import { getActivePinia } from "pinia";
import { usePictureInPicture } from "@/composables/usePictureInPicture";
import { i18n } from "@/app/i18n";
import { useRightPanelStore } from "@/modules/right-panel/store/right-panel.store";
import IconPlaylist from "~icons/tabler/playlist";

import PIPContent from "./pip/PIPContent.vue";
import { useQueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { useSleepTimer } from "../composables/useSleepTimer";
import { useDisplayedPlaybackTime } from "../composables/useDisplayedPlaybackTime";
import { useTrackChapters } from "@/modules/tracks/composables/useTrackChapters";
import { isLibraryTrack } from "@/types/track";
import type { TrackId } from "@/types/ids";
const router = useRouter();

const playbackRatePresets = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;

const { t } = useI18n();
const playerStore = usePlayerStore();
const visualizerStore = useVisualizerStore();
const { color: playerColor } = useMobilePlayerColor();
const rightPanelStore = useRightPanelStore();
const { presets, isActive: isSleepTimerActive, remainingText, statusText, setTimer, cancel: cancelSleepTimer } = useSleepTimer();

const handleVisualizerModeChange = (value: unknown) => {
  const str = String(value);
  if (isVisualizerModeId(str)) {
    visualizerStore.setMode(str);
  }
};

const timeDisplayMode = ref<"total" | "remaining">("total");

const isQueueOpen = computed(() =>
  rightPanelStore.isOpen && rightPanelStore.view === "queue",
);

const formattedPlaybackRate = computed(() => formatPlaybackRate(playerStore.playbackRate));

const pinia = getActivePinia();
const pip = usePictureInPicture();
const queryClient = useQueryClient();

const getPipOptions = () => ({
  component: PIPContent,
  width: 400,
  height: 280,
  plugins: [
    pinia as Pinia,
    i18n,
    { install: (app: App) => app.use(VueQueryPlugin, { queryClient }) },
  ],
});

const handlePipToggle = async () => {
  await pip.toggle(getPipOptions());
};

const formatPlaybackRate = (rate: number) => `${rate.toFixed(2).replace(/\.00$/, "").replace(/0$/, "")}x`;

const handlePlaybackRateChange = (value: unknown) => {
  playerStore.setPlaybackRate(Number(value));
};

const toggleQueuePanel = () => {
  if (isQueueOpen.value) {
    rightPanelStore.close();
    return;
  }
  rightPanelStore.openQueue();
};

const toggleTimeDisplayMode = () => {
  if (playerStore.isLiveStream) return;
  timeDisplayMode.value = timeDisplayMode.value === "total" ? "remaining" : "total";
};

const { currentTime: displayedTime, duration: displayedDuration } = useDisplayedPlaybackTime();

const timeDisplay = computed(() => {
  if (playerStore.isLiveStream) return { current: "🔴", duration: "LIVE" };

  const duration = displayedDuration.value;
  if (duration === null) return { current: formatDuration(0), duration: "–:––" };

  const remainingTime = Math.max(duration - displayedTime.value, 0);

  return {
    current: timeDisplayMode.value === "remaining"
      ? `-${formatDuration(remainingTime)}`
      : formatDuration(displayedTime.value),
    duration: formatDuration(duration),
  };
});

const trackChaptersId = computed<TrackId>(() => {
  const track = playerStore.currentTrack;
  if (!track || !isLibraryTrack(track)) return "" as TrackId;
  return track.id;
});

const { data: chaptersData } = useTrackChapters(trackChaptersId);

const sortedChapters = computed(() => {
  const list = chaptersData.value ?? [];
  return [...list].sort((a, b) => a.time - b.time);
});

const activeChapterSegment = computed<{ title: string; time: string } | null>(() => {
  const chapters = sortedChapters.value;
  const currentTime = playerStore.currentTime;
  if (chapters.length === 0) return null;

  if (currentTime < chapters[0].time) {
    return { title: t("player.chapterIntro"), time: formatDuration(chapters[0].time) };
  }

  for (let i = chapters.length - 1; i >= 0; i--) {
    if (currentTime >= chapters[i].time) {
      return {
        title: chapters[i].title || t("chapters.untitled"),
        time: formatDuration(chapters[i].time),
      };
    }
  }

  return null;
});

const isChaptersOpen = computed(() =>
  rightPanelStore.isOpen && rightPanelStore.view === "chapters",
);

const toggleChaptersPanel = () => {
  const track = playerStore.currentTrack;
  if (!track || track.kind !== "library") return;

  if (isChaptersOpen.value) {
    rightPanelStore.close();
    return;
  }
  rightPanelStore.openChapters({ track });
};

</script>
