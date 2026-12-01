<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, useTemplateRef } from "vue";
import { Button } from "@/components/ui/button";
import NuxtImage from "@/components/ui/image/NuxtImage.vue";
import { Scrollable } from "@/components/ui/scrollable";
import { formatDuration } from "@/lib/format/time";
import { useQueueStore } from "@/modules/queue/store/queue.store";
import { usePlayerStore } from "@/modules/player/store/player.store";
import { useVisualizerStore } from "@/modules/player/store/visualizer.store";
import { useAudioVisualizer } from "@/modules/player/composables/useAudioVisualizer";
import { useMobilePlayerColor } from "@/modules/player/composables/useMobilePlayerColor";
import { useDisplayedPlaybackTime } from "@/modules/player/composables/useDisplayedPlaybackTime";
import { usePlayerProgress } from "@/modules/tracks/composables/usePlayerProgress";
import { useCurrentTrackChapters } from "@/modules/tracks/composables/useCurrentTrackChapters";
import { useToggleTrackLike } from "@/modules/tracks/composables/useToggleTrackLike";
import { VISUALIZER_MODES } from "@/modules/player/lib/visualizer-modes";
import IconX from "~icons/tabler/x";
import IconShuffle from "~icons/tabler/arrows-shuffle-2";
import IconPlayerTrackPrevFilled from "~icons/tabler/player-track-prev-filled";
import IconPlayerTrackNextFilled from "~icons/tabler/player-track-next-filled";
import IconRepeat from "~icons/tabler/repeat";
import IconRepeatOnce from "~icons/tabler/repeat-once";
import IconHeart from "~icons/tabler/heart";
import IconHeartFilled from "~icons/tabler/heart-filled";
import IconSparkles from "~icons/tabler/sparkles";
import IconMicrophone2 from "~icons/tabler/microphone-2";
import { useCurrentTrackCover } from "../composables/useCurrentTrackCover";
import PlayButton from "./PlayButton.vue";
import RangeSelector from "./RangeSelector.vue";
import VolumeButton from "./actions/VolumeButton.vue";
import AudioVisualizerCanvas from "./visualizer/AudioVisualizerCanvas.vue";
import FullscreenLyrics from "./lyrics/FullscreenLyrics.vue";

const emit = defineEmits<{
  close: [];
}>();

const { track, libraryTrack, coverUrl } = useCurrentTrackCover();
const playerStore = usePlayerStore();
const queueStore = useQueueStore();
const visualizerStore = useVisualizerStore();
const { toggleTrackLike } = useToggleTrackLike();
const { color: playerColor } = useMobilePlayerColor();
const { beat } = useAudioVisualizer();
const { currentTime: displayedTime, duration: displayedDuration } = useDisplayedPlaybackTime();
const { displayProgress, isTransitionEnabled, onScrubStart, onScrub, onScrubEnd } = usePlayerProgress();
const { chapters } = useCurrentTrackChapters();

const hubRef = useTemplateRef<HTMLElement>("hubRef");
const hubRadius = ref(190);
let hubObserver: ResizeObserver | null = null;

const updateHubRadius = () => {
  const el = hubRef.value;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  hubRadius.value = Math.max(150, Math.min(250, Math.min(rect.width, rect.height) * 0.44));
};

const handleKeyDown = (event: KeyboardEvent) => {
  if (event.key === "Escape") {
    emit("close");
  }
};

onMounted(() => {
  updateHubRadius();
  if (hubRef.value && typeof ResizeObserver !== "undefined") {
    hubObserver = new ResizeObserver(updateHubRadius);
    hubObserver.observe(hubRef.value);
  }
  window.addEventListener("keydown", handleKeyDown);
});

onUnmounted(() => {
  hubObserver?.disconnect();
  hubObserver = null;
  window.removeEventListener("keydown", handleKeyDown);
});

const effectiveAccent = computed(() =>
  playerColor.value.hex === "#535353" ? "#8b5cf6" : playerColor.value.hex,
);

const coverScaleStyle = computed(() => ({
  transform: `scale(${(1 + beat.value * 0.045).toFixed(4)})`,
  boxShadow: `0 24px 72px -12px ${effectiveAccent.value}55, 0 0 ${Math.round(32 + beat.value * 48)}px ${effectiveAccent.value}33`,
}));

const formattedCurrentTime = computed(() => formatDuration(displayedTime.value));
const formattedDuration = computed(() => {
  const dur = displayedDuration.value;
  return dur === null ? "–:––" : formatDuration(dur);
});

const toggleLike = () => {
  if (!libraryTrack.value) return;
  toggleTrackLike(libraryTrack.value).catch(() => {});
};
</script>

<template>
  <Teleport to="body">
    <section
      class="fixed inset-0 z-(--z-fullscreen) flex h-screen w-screen flex-col overflow-hidden bg-zinc-950 text-white select-none"
      role="dialog"
      aria-modal="true"
      :aria-label="$t('player.fullscreen')"
    >
      <!-- Ambient color backdrop + Full-viewport rhythm visualizer -->
      <div
        class="pointer-events-none absolute inset-0 transition-colors duration-700"
        :style="{
          background: `radial-gradient(circle at 50% 48%, ${effectiveAccent}24 0%, rgba(9,9,11,0.92) 62%, #09090b 100%)`,
        }"
      />

      <div
        v-if="visualizerStore.fullscreenTab === 'graphic'"
        class="pointer-events-none absolute inset-0"
      >
        <AudioVisualizerCanvas
          :mode="visualizerStore.mode"
          variant="fullscreen"
          :accent-color="effectiveAccent"
          :center-radius="hubRadius"
        />
      </div>

      <!-- Top controls: Mode tab switcher (Graphic / Lyrics) + Exit Fullscreen -->
      <header class="relative z-20 flex shrink-0 items-center justify-between px-5 py-4 sm:px-8">
        <div class="flex min-w-0 items-center gap-3">
          <div
            v-if="visualizerStore.fullscreenTab === 'lyrics'"
            class="flex min-w-0 flex-col"
          >
            <span class="truncate text-base font-bold sm:text-lg">
              {{ track?.title }}
            </span>
            <span class="truncate text-xs font-medium text-white/65 sm:text-sm">
              {{ track?.artist }}
            </span>
          </div>
          <div
            v-else
            class="flex items-center gap-2 text-xs font-medium text-white/70"
          >
            <IconSparkles class="size-4 text-white/90" />
            <span>{{ $t("player.graphicMode") }}</span>
          </div>
        </div>

        <div class="flex items-center gap-2 rounded-full border border-white/12 bg-black/35 p-1 backdrop-blur-md">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors"
            :class="visualizerStore.fullscreenTab === 'graphic'
              ? 'bg-white text-zinc-950'
              : 'text-white/75 hover:text-white'"
            @click="visualizerStore.setFullscreenTab('graphic')"
          >
            <IconSparkles class="size-3.5" />
            <span>{{ $t("player.graphicMode") }}</span>
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors"
            :class="visualizerStore.fullscreenTab === 'lyrics'
              ? 'bg-white text-zinc-950'
              : 'text-white/75 hover:text-white'"
            @click="visualizerStore.setFullscreenTab('lyrics')"
          >
            <IconMicrophone2 class="size-3.5" />
            <span>{{ $t("player.lyrics") }}</span>
          </button>
        </div>

        <Button
          class="rounded-full text-white/80 hover:bg-white/10 hover:text-white"
          size="icon-lg"
          variant="ghost"
          :aria-label="$t('player.exitFullscreen')"
          @click="emit('close')"
        >
          <IconX class="size-6" />
        </Button>
      </header>

      <!-- Centered Graphic Stage: Cover & Playback Navigation at Desktop Center, Graphic Modes Surrounding -->
      <div
        v-if="visualizerStore.fullscreenTab === 'graphic'"
        class="relative z-10 flex min-h-0 flex-1 items-center justify-center px-6"
      >
        <div
          ref="hubRef"
          class="flex w-full max-w-md flex-col items-center text-center"
        >
          <!-- Centered Album Cover with Beat-Synced Pulse -->
          <div
            class="aspect-square w-52 overflow-hidden rounded-2xl border border-white/15 bg-zinc-900/80 transition-transform duration-75 ease-out sm:w-64 xl:w-72"
            :style="coverScaleStyle"
          >
            <NuxtImage
              v-slot="{ imgAttrs, isLoaded, src }"
              :src="coverUrl"
              fallback-src="/img/fallback.svg"
              :alt="track?.title ?? ''"
              custom
            >
              <img
                :key="src"
                v-bind="imgAttrs"
                :src="src"
                :alt="track?.title ?? ''"
                draggable="false"
                class="size-full object-cover transition-[transform,opacity] duration-180 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:scale-100"
                :class="isLoaded ? 'scale-100 opacity-100' : 'scale-[1.02] opacity-0'"
              >
            </NuxtImage>
          </div>

          <!-- Centered Track Title & Artist -->
          <div class="mt-6 w-full max-w-sm px-2">
            <h2 class="truncate text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {{ track?.title ?? $t("player.nothingPlayingTitle") }}
            </h2>
            <p class="mt-1 truncate text-sm font-medium text-white/70 sm:text-base">
              {{ track?.artist ?? $t("player.nothingPlayingSub") }}
            </p>
          </div>

          <!-- Centered Scrubber & Time -->
          <div
            class="mt-5 w-full max-w-sm px-2"
            :class="{ 'pointer-events-none opacity-45': !playerStore.canSeek }"
          >
            <RangeSelector
              :model-value="displayProgress"
              :step="1000 / 60 / 1000"
              :keyboard-step="5"
              :min="0"
              :max="100"
              :duration="playerStore.duration ?? 0"
              :chapters="chapters"
              :use-transform="true"
              :with-transition="false"
              :disable-transition="!isTransitionEnabled"
              :disabled="!playerStore.canSeek"
              @mousedown="onScrubStart"
              @scrub="onScrub"
              @mouseup="onScrubEnd"
            />
            <div class="mt-1.5 flex items-center justify-between text-xs font-medium tabular-nums text-white/65">
              <span>{{ formattedCurrentTime }}</span>
              <span>{{ formattedDuration }}</span>
            </div>
          </div>

          <!-- Centered Playback Navigation Buttons -->
          <div class="mt-4 flex items-center justify-center gap-3 rounded-full border border-white/12 bg-black/40 px-5 py-2.5 shadow-2xl backdrop-blur-xl sm:gap-4">
            <Button
              class="rounded-full text-white/75 hover:bg-white/10 hover:text-white"
              size="icon-md"
              variant="ghost"
              :class="{ 'text-primary!': queueStore.isShuffled }"
              :aria-label="$t('player.shuffle')"
              @click="queueStore.toggleShuffle()"
            >
              <IconShuffle class="size-4.5" />
            </Button>

            <Button
              class="rounded-full text-white/90 hover:bg-white/10 hover:text-white"
              size="icon-md"
              variant="ghost"
              :disabled="!queueStore.hasPrevious"
              :aria-label="$t('player.previousTrack')"
              @click="queueStore.previous()"
            >
              <IconPlayerTrackPrevFilled class="size-5" />
            </Button>

            <PlayButton
              class="size-12 min-w-12 bg-white text-zinc-950 shadow-lg hover:bg-white/90"
              :icon-size="34"
            />

            <Button
              class="rounded-full text-white/90 hover:bg-white/10 hover:text-white"
              size="icon-md"
              variant="ghost"
              :disabled="!queueStore.hasNext"
              :aria-label="$t('player.nextTrack')"
              @click="queueStore.next()"
            >
              <IconPlayerTrackNextFilled class="size-5" />
            </Button>

            <Button
              class="rounded-full text-white/75 hover:bg-white/10 hover:text-white"
              size="icon-md"
              variant="ghost"
              :class="{ 'text-primary!': queueStore.repeatMode !== 'off' }"
              :aria-label="$t('player.repeat')"
              @click="queueStore.toggleRepeat()"
            >
              <IconRepeatOnce
                v-if="queueStore.repeatMode === 'one'"
                class="size-4.5"
              />
              <IconRepeat
                v-else
                class="size-4.5"
              />
            </Button>

            <Button
              v-if="libraryTrack"
              class="rounded-full text-white/75 hover:bg-white/10 hover:text-white"
              size="icon-md"
              variant="ghost"
              :aria-label="libraryTrack.isLiked ? $t('player.unlike') : $t('player.like')"
              @click="toggleLike"
            >
              <IconHeartFilled
                v-if="libraryTrack.isLiked"
                class="size-4.5 text-primary"
              />
              <IconHeart
                v-else
                class="size-4.5"
              />
            </Button>
          </div>
        </div>
      </div>

      <!-- Existing Audiogram Fullscreen Lyrics View -->
      <div
        v-else
        class="relative z-10 flex min-h-0 flex-1"
      >
        <div class="flex w-1/2 shrink-0 items-center justify-center p-8 @container-[size] xl:p-12">
          <div class="aspect-square w-[min(100cqw,100cqh)] select-none overflow-hidden rounded-2xl bg-muted shadow-2xl">
            <NuxtImage
              v-slot="{ imgAttrs, isLoaded, src }"
              :src="coverUrl"
              fallback-src="/img/fallback.svg"
              :alt="track?.title ?? ''"
              custom
            >
              <img
                :key="src"
                v-bind="imgAttrs"
                :src="src"
                :alt="track?.title ?? ''"
                draggable="false"
                class="size-full object-cover transition-[transform,opacity] duration-180 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:scale-100 motion-reduce:transition-opacity motion-reduce:duration-150"
                :class="isLoaded ? 'scale-100 opacity-100' : 'scale-[1.02] opacity-0 motion-reduce:scale-100'"
              >
            </NuxtImage>
          </div>
        </div>
        <Scrollable class="min-h-0 min-w-0 flex-1">
          <div class="mx-auto flex min-h-full max-w-3xl flex-col items-center justify-center px-6 pb-12 pt-4 xl:px-10">
            <FullscreenLyrics />
          </div>
        </Scrollable>
      </div>

      <!-- Bottom Graphic Mode Switcher + Volume -->
      <footer
        v-if="visualizerStore.fullscreenTab === 'graphic'"
        class="relative z-20 flex shrink-0 flex-wrap items-center justify-center gap-3 px-5 pb-5 pt-2 sm:px-8"
      >
        <div class="flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-white/12 bg-black/40 p-1.5 backdrop-blur-xl">
          <button
            v-for="item in VISUALIZER_MODES"
            :key="item.id"
            type="button"
            class="inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all"
            :class="visualizerStore.mode === item.id
              ? 'bg-white text-zinc-950 shadow-sm'
              : 'text-white/75 hover:bg-white/10 hover:text-white'"
            @click="visualizerStore.setMode(item.id)"
          >
            <span
              class="size-2 rounded-full"
              :style="{
                background: `linear-gradient(135deg, ${item.previewColors[0]}, ${item.previewColors[1]})`,
              }"
            />
            <span>{{ $t(item.labelKey) }}</span>
          </button>
        </div>

        <div class="rounded-full border border-white/12 bg-black/40 p-1 text-white backdrop-blur-xl">
          <VolumeButton />
        </div>
      </footer>
    </section>
  </Teleport>
</template>
