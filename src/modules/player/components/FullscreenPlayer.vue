<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, useTemplateRef, watch } from "vue";
import { Button } from "@/components/ui/button";
import NuxtImage from "@/components/ui/image/NuxtImage.vue";
import { Scrollable } from "@/components/ui/scrollable";
import { Spinner } from "@/components/ui/spinner";
import { formatDuration } from "@/lib/format/time";
import { useQueueStore } from "@/modules/queue/store/queue.store";
import { registerOverlayBackHandler } from "@/composables/useOverlayBackButton";
import { usePlayerStore } from "@/modules/player/store/player.store";
import { useVisualizerStore } from "@/modules/player/store/visualizer.store";
import { useAudioVisualizer } from "@/modules/player/composables/useAudioVisualizer";
import { useCurrentLyrics } from "@/modules/player/composables/useCurrentLyrics";
import { useLyricsActions } from "@/modules/player/composables/useLyricsActions";
import { useMobilePlayerColor } from "@/modules/player/composables/useMobilePlayerColor";
import { useDisplayedPlaybackTime } from "@/modules/player/composables/useDisplayedPlaybackTime";
import { usePlayerProgress } from "@/modules/tracks/composables/usePlayerProgress";
import { useCurrentTrackChapters } from "@/modules/tracks/composables/useCurrentTrackChapters";
import { useToggleTrackLike } from "@/modules/tracks/composables/useToggleTrackLike";
import {
  getVisualizerCategory,
  VISUALIZER_CATEGORIES,
  VISUALIZER_MODES,
  type VisualizerCategory,
} from "@/modules/player/lib/visualizer-modes";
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
import IconSubtitles from "~icons/tabler/subtitles";
import IconFeather from "~icons/tabler/feather";
import IconFileUpload from "~icons/tabler/file-upload";
import IconPhotoSearch from "~icons/tabler/photo-search";
import IconWand from "~icons/tabler/wand";
import { useCurrentTrackCover } from "../composables/useCurrentTrackCover";
import PlayButton from "./PlayButton.vue";
import RangeSelector from "./RangeSelector.vue";
import VolumeButton from "./actions/VolumeButton.vue";
import AudioVisualizerCanvas from "./visualizer/AudioVisualizerCanvas.vue";
import FullscreenLyrics from "./lyrics/FullscreenLyrics.vue";

const emit = defineEmits<{
  close: [];
}>();

// Mounted only while open, so the handler's lifetime is the overlay's: the
// Android back button and Escape dismiss it instead of leaving the app.
registerOverlayBackHandler({
  depth: () => 1,
  back: () => emit("close"),
});

const { track, libraryTrack, coverUrl } = useCurrentTrackCover();
const playerStore = usePlayerStore();
const queueStore = useQueueStore();
const visualizerStore = useVisualizerStore();
const { toggleTrackLike } = useToggleTrackLike();
const { color: playerColor } = useMobilePlayerColor();
const { bass, mid, beat, energy } = useAudioVisualizer();
const { lines: syncedLines, plainLines, activeLineIndex, status: lyricsStatus, seekToLine } = useCurrentLyrics();
const {
  attachFile,
  generateLyrics,
  findAndApplyCover,
  isGenerating,
  isFindingCover,
  isPending,
} = useLyricsActions();
const { currentTime: displayedTime, duration: displayedDuration } = useDisplayedPlaybackTime();
const { displayProgress, isTransitionEnabled, onScrubStart, onScrub, onScrubEnd } = usePlayerProgress();
const { chapters } = useCurrentTrackChapters();

const hubRef = useTemplateRef<HTMLElement>("hubRef");
const hubRadius = ref(195);
let hubObserver: ResizeObserver | null = null;

const updateHubRadius = () => {
  const el = hubRef.value;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  hubRadius.value = Math.max(150, Math.min(255, Math.min(rect.width, rect.height) * 0.42));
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

const selectedCategory = ref<VisualizerCategory>(getVisualizerCategory(visualizerStore.mode));

watch(
  () => visualizerStore.mode,
  (mode) => {
    selectedCategory.value = getVisualizerCategory(mode);
  },
);

const filteredModes = computed(() =>
  VISUALIZER_MODES.filter(item => item.category === selectedCategory.value),
);

const effectiveAccent = computed(() =>
  playerColor.value.hex === "#535353" ? "#8b5cf6" : playerColor.value.hex,
);

const isLightGraphic = computed(() =>
  visualizerStore.fullscreenTab === "graphic" && visualizerStore.theme === "light",
);
const isClassic = computed(() => visualizerStore.classicMode);

const backdropBlurScaleStyle = computed(() => {
  if (isClassic.value) return {};
  return {
    transform: `scale(${(1.22 + bass.value * 0.08 + beat.value * 0.04).toFixed(4)})`,
  };
});

const ambientOrbPrimaryStyle = computed(() => ({
  background: `radial-gradient(circle, ${effectiveAccent.value}${isLightGraphic.value ? "44" : "58"} 0%, transparent 70%)`,
  transform: `translate(-18%, -12%) scale(${(1 + bass.value * 0.28 + beat.value * 0.16).toFixed(3)})`,
}));

const ambientOrbSecondaryStyle = computed(() => ({
  background: `radial-gradient(circle, ${effectiveAccent.value}${isLightGraphic.value ? "33" : "46"} 0%, transparent 72%)`,
  transform: `translate(18%, 14%) scale(${(1 + mid.value * 0.25 + energy.value * 0.15).toFixed(3)})`,
}));

const scrimStyle = computed(() => {
  if (isLightGraphic.value) {
    return {
      background: "radial-gradient(circle at 50% 48%, rgba(255,255,255,0.52) 0%, rgba(244,244,245,0.72) 60%, rgba(228,228,231,0.88) 100%)",
    };
  }
  return {
    background: "radial-gradient(circle at 50% 48%, rgba(9,9,11,0.38) 0%, rgba(9,9,11,0.68) 62%, rgba(9,9,11,0.88) 100%)",
  };
});

const coverFrameStyle = computed(() => {
  if (isClassic.value) return {};
  return {
    transform: `scale(${(1 + beat.value * 0.042).toFixed(4)})`,
    boxShadow: isLightGraphic.value
      ? `0 24px 64px -14px ${effectiveAccent.value}44, 0 0 ${Math.round(28 + beat.value * 36)}px ${effectiveAccent.value}28, inset 0 1px 1px rgba(255,255,255,0.85)`
      : `0 28px 80px -12px rgba(0,0,0,0.72), 0 0 ${Math.round(36 + beat.value * 48)}px ${effectiveAccent.value}40, inset 0 1px 1px rgba(255,255,255,0.28)`,
  };
});

const glassPillClass = computed(() => {
  if (isClassic.value) {
    return isLightGraphic.value
      ? "border-zinc-300 bg-white text-zinc-800"
      : "border-zinc-800 bg-zinc-900 text-white";
  }
  return isLightGraphic.value
    ? "border-white/80 bg-white/50 text-zinc-800 backdrop-blur-2xl backdrop-saturate-150 shadow-[0_8px_32px_rgba(15,23,42,0.08),inset_0_1px_0_rgba(255,255,255,0.9)]"
    : "border-white/18 bg-white/[0.09] text-white/90 backdrop-blur-2xl backdrop-saturate-150 shadow-[0_8px_32px_rgba(0,0,0,0.38),inset_0_1px_0_rgba(255,255,255,0.2)]";
});

const activeSyncedLine = computed(() => {
  const idx = activeLineIndex.value;
  if (idx >= 0 && syncedLines.value[idx]) return syncedLines.value[idx];
  return null;
});

const nextSyncedText = computed(() => {
  const idx = activeLineIndex.value;
  if (idx >= 0 && syncedLines.value[idx + 1]) return syncedLines.value[idx + 1].text;
  if (idx < 0 && syncedLines.value[0]) return syncedLines.value[0].text;
  return "";
});

const overlayCurrentText = computed(() => {
  if (activeSyncedLine.value) return activeSyncedLine.value.text;
  if (syncedLines.value.length > 0) return syncedLines.value[0].text;
  if (plainLines.value.length > 0) return plainLines.value[0];
  return "";
});

const hasAnyLyrics = computed(() => syncedLines.value.length > 0 || plainLines.value.length > 0);

const formattedCurrentTime = computed(() => formatDuration(displayedTime.value));
const formattedDuration = computed(() => {
  const dur = displayedDuration.value;
  return dur === null ? "–:––" : formatDuration(dur);
});

const toggleLike = () => {
  if (!libraryTrack.value) return;
  toggleTrackLike(libraryTrack.value).catch(() => {});
};

const handleOverlayGenerate = () => {
  if (!track.value) return;
  generateLyrics(track.value).catch(() => {});
};

const handleOverlayClick = () => {
  if (activeSyncedLine.value) {
    seekToLine(activeSyncedLine.value);
    return;
  }
  visualizerStore.setFullscreenTab("lyrics");
};
</script>

<template>
  <Teleport to="body">
    <section
      class="fixed inset-0 z-(--z-fullscreen) flex h-screen w-screen flex-col overflow-hidden select-none transition-colors duration-500 supports-[height:100dvh]:h-dvh pt-[env(safe-area-inset-top,0px)] pr-[env(safe-area-inset-right,0px)] pb-[env(safe-area-inset-bottom,0px)] pl-[env(safe-area-inset-left,0px)]"
      :class="isLightGraphic ? 'bg-zinc-100 text-zinc-950' : 'bg-zinc-950 text-white'"
      role="dialog"
      aria-modal="true"
      :aria-label="$t('player.fullscreen')"
    >
      <!-- Dynamic Atmospheric Background (omitted in Classic Lightweight Mode) -->
      <div
        v-if="!isClassic"
        class="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div
          v-if="coverUrl"
          class="absolute inset-0 transition-transform duration-150 ease-out will-change-transform motion-reduce:transform-none!"
          :style="backdropBlurScaleStyle"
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
              class="size-full object-cover blur-[64px] saturate-150 transition-opacity duration-700"
              :class="isLoaded
                ? (isLightGraphic ? 'opacity-45' : 'opacity-60')
                : 'opacity-0'"
            >
          </NuxtImage>
        </div>

        <div
          class="absolute -top-24 -left-24 size-[55vw] max-w-[760px] rounded-full blur-[110px] transition-transform duration-150 will-change-transform"
          :style="ambientOrbPrimaryStyle"
        />
        <div
          class="absolute -right-24 -bottom-24 size-[50vw] max-w-[700px] rounded-full blur-[120px] transition-transform duration-200 will-change-transform"
          :style="ambientOrbSecondaryStyle"
        />

        <div
          class="absolute inset-0 backdrop-blur-md transition-colors duration-700"
          :style="scrimStyle"
        />
      </div>

      <!-- Full-Viewport Rhythm Visualizer Layer -->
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

      <!-- Top Bar: Track / Graphic Quick Toggles + Mode Switcher + Exit -->
      <header class="relative z-20 flex shrink-0 flex-wrap items-center justify-between gap-2 px-5 py-4 sm:px-8">
        <div class="flex min-w-0 items-center gap-2">
          <div
            v-if="visualizerStore.fullscreenTab === 'lyrics'"
            class="flex min-w-0 flex-col"
          >
            <span class="truncate text-base font-bold sm:text-lg">
              {{ track?.title }}
            </span>
            <span class="truncate text-xs font-medium text-white/70 sm:text-sm">
              {{ track?.artist }}
            </span>
          </div>
          <template v-else>
            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors"
              :class="[
                glassPillClass,
                visualizerStore.showLyricsOverlay ? 'ring-1 ring-primary/60' : 'opacity-75 hover:opacity-100',
              ]"
              :title="$t('player.lyricsOverlayToggle')"
              @click="visualizerStore.toggleLyricsOverlay()"
            >
              <IconSubtitles class="size-3.5 shrink-0" />
              <span class="hidden whitespace-nowrap sm:inline">{{ $t("player.lyricsOverlay") }}</span>
            </button>

            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors"
              :class="[
                glassPillClass,
                isClassic ? 'ring-1 ring-primary/60' : 'opacity-80 hover:opacity-100',
              ]"
              :title="$t('player.classicModeHint')"
              @click="visualizerStore.toggleClassicMode()"
            >
              <IconFeather class="size-3.5 shrink-0" />
              <span class="hidden whitespace-nowrap sm:inline">{{ $t("player.classicMode") }}</span>
            </button>
          </template>
        </div>

        <div
          class="flex items-center gap-1.5 rounded-full border p-1"
          :class="glassPillClass"
        >
          <button
            type="button"
            class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-all"
            :class="visualizerStore.fullscreenTab === 'graphic'
              ? (isLightGraphic ? 'bg-zinc-950 text-white shadow-sm' : 'bg-white text-zinc-950 shadow-sm')
              : (isLightGraphic ? 'text-zinc-700 hover:bg-white/50 hover:text-zinc-950' : 'text-white/80 hover:bg-white/10 hover:text-white')"
            @click="visualizerStore.setFullscreenTab('graphic')"
          >
            <IconSparkles class="size-3.5 shrink-0" />
            <span>{{ $t("player.graphicMode") }}</span>
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-all"
            :class="visualizerStore.fullscreenTab === 'lyrics'
              ? 'bg-white text-zinc-950 shadow-sm'
              : (isLightGraphic ? 'text-zinc-700 hover:bg-white/50 hover:text-zinc-950' : 'text-white/80 hover:bg-white/10 hover:text-white')"
            @click="visualizerStore.setFullscreenTab('lyrics')"
          >
            <IconMicrophone2 class="size-3.5 shrink-0" />
            <span>{{ $t("player.lyrics") }}</span>
          </button>
        </div>

        <Button
          class="rounded-full border"
          :class="glassPillClass"
          size="icon-lg"
          variant="ghost"
          :aria-label="$t('player.exitFullscreen')"
          @click="emit('close')"
        >
          <IconX class="size-5" />
        </Button>
      </header>

      <!-- Centered Glassmorphic Stage: Cover + Navigation Dock + Universal Liquid Glass Lyric Bar -->
      <div
        v-if="visualizerStore.fullscreenTab === 'graphic'"
        class="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center px-6"
      >
        <div
          ref="hubRef"
          class="flex w-full max-w-md flex-col items-center text-center"
        >
          <!-- Optical Frosted Glass Bezel Holding Album Artwork -->
          <div
            class="rounded-3xl border p-2.5 transition-transform duration-75 ease-out will-change-transform motion-reduce:transform-none!"
            :class="[
              isClassic ? '' : 'backdrop-blur-2xl backdrop-saturate-150',
              isLightGraphic ? 'border-white/80 bg-white/45' : 'border-white/22 bg-white/[0.09]',
            ]"
            :style="coverFrameStyle"
          >
            <div class="aspect-square w-44 overflow-hidden rounded-2xl bg-zinc-900/30 sm:w-52 xl:w-60">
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
          </div>

          <!-- Unified Frosted Glass Track & Navigation Dock -->
          <div
            class="mt-4 w-full max-w-sm rounded-3xl border px-5 py-4"
            :class="[
              isClassic ? '' : 'backdrop-blur-2xl backdrop-saturate-150',
              isLightGraphic
                ? 'border-white/85 bg-white/60 shadow-[0_20px_50px_-14px_rgba(15,23,42,0.16),inset_0_1px_1px_rgba(255,255,255,0.9)]'
                : 'border-white/18 bg-white/[0.09] shadow-[0_24px_60px_-12px_rgba(0,0,0,0.6),inset_0_1px_1px_rgba(255,255,255,0.22)]',
            ]"
          >
            <div class="w-full px-1">
              <h2
                class="truncate text-lg font-bold tracking-tight text-balance sm:text-xl"
                :class="isLightGraphic ? 'text-zinc-950' : 'text-white'"
              >
                {{ track?.title ?? $t("player.nothingPlayingTitle") }}
              </h2>
              <p
                class="mt-0.5 truncate text-xs font-medium sm:text-sm"
                :class="isLightGraphic ? 'text-zinc-700' : 'text-white/75'"
              >
                {{ track?.artist ?? $t("player.nothingPlayingSub") }}
              </p>
            </div>

            <div
              class="mt-3.5 w-full px-0.5"
              :class="[
                isLightGraphic
                  ? '[--range-bg:rgba(24,24,27,0.14)] [--range-bg-hover:rgba(24,24,27,0.22)] [--range-filled:#18181b]'
                  : '[--range-bg:rgba(255,255,255,0.2)] [--range-bg-hover:rgba(255,255,255,0.32)] [--range-filled:#ffffff]',
                { 'pointer-events-none opacity-45': !playerStore.canSeek },
              ]"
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
              <div
                class="mt-1.5 flex items-center justify-between text-xs font-medium tabular-nums"
                :class="isLightGraphic ? 'text-zinc-700' : 'text-white/70'"
              >
                <span>{{ formattedCurrentTime }}</span>
                <span>{{ formattedDuration }}</span>
              </div>
            </div>

            <div class="mt-2.5 flex items-center justify-center gap-2 sm:gap-3">
              <Button
                class="rounded-full"
                size="icon-md"
                variant="ghost"
                :class="[
                  isLightGraphic
                    ? 'text-zinc-700 hover:bg-zinc-900/10 hover:text-zinc-950'
                    : 'text-white/80 hover:bg-white/15 hover:text-white',
                  { 'text-primary!': queueStore.isShuffled },
                ]"
                :aria-label="$t('player.shuffle')"
                @click="queueStore.toggleShuffle()"
              >
                <IconShuffle class="size-4.5" />
              </Button>

              <Button
                class="rounded-full"
                :class="isLightGraphic
                  ? 'text-zinc-800 hover:bg-zinc-900/10 hover:text-zinc-950'
                  : 'text-white/90 hover:bg-white/15 hover:text-white'"
                size="icon-md"
                variant="ghost"
                :disabled="!queueStore.hasPrevious"
                :aria-label="$t('player.previousTrack')"
                @click="queueStore.previous()"
              >
                <IconPlayerTrackPrevFilled class="size-5" />
              </Button>

              <PlayButton
                class="size-11 min-w-11 border shadow-lg"
                :class="isLightGraphic
                  ? 'border-zinc-900/15 bg-zinc-950 text-white hover:bg-zinc-800'
                  : 'border-white/30 bg-white/90 text-zinc-950 hover:bg-white'"
                :icon-size="32"
              />

              <Button
                class="rounded-full"
                :class="isLightGraphic
                  ? 'text-zinc-800 hover:bg-zinc-900/10 hover:text-zinc-950'
                  : 'text-white/90 hover:bg-white/15 hover:text-white'"
                size="icon-md"
                variant="ghost"
                :disabled="!queueStore.hasNext"
                :aria-label="$t('player.nextTrack')"
                @click="queueStore.next()"
              >
                <IconPlayerTrackNextFilled class="size-5" />
              </Button>

              <Button
                class="rounded-full"
                size="icon-md"
                variant="ghost"
                :class="[
                  isLightGraphic
                    ? 'text-zinc-700 hover:bg-zinc-900/10 hover:text-zinc-950'
                    : 'text-white/80 hover:bg-white/15 hover:text-white',
                  { 'text-primary!': queueStore.repeatMode !== 'off' },
                ]"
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
                class="rounded-full"
                :class="isLightGraphic
                  ? 'text-zinc-700 hover:bg-zinc-900/10 hover:text-zinc-950'
                  : 'text-white/80 hover:bg-white/15 hover:text-white'"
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

        <!-- Universal Liquid Glass Lyric Strip (Works with ALL visualizers when toggled ON) -->
        <div
          v-if="visualizerStore.showLyricsOverlay && track"
          class="mt-3.5 flex w-full max-w-xl items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 transition-all duration-300"
          :class="[
            isClassic ? '' : 'backdrop-blur-2xl backdrop-saturate-180',
            isLightGraphic
              ? 'border-white/90 bg-white/58 text-zinc-950 shadow-[0_12px_36px_rgba(15,23,42,0.12),inset_0_1px_1px_rgba(255,255,255,0.95)]'
              : 'border-white/22 bg-white/[0.11] text-white shadow-[0_14px_40px_rgba(0,0,0,0.45),inset_0_1px_1px_rgba(255,255,255,0.28)]',
          ]"
        >
          <button
            v-if="hasAnyLyrics"
            type="button"
            class="min-w-0 flex-1 text-left transition-opacity hover:opacity-90"
            @click="handleOverlayClick"
          >
            <p class="truncate text-sm font-semibold tracking-tight sm:text-base">
              {{ overlayCurrentText }}
            </p>
            <p
              v-if="nextSyncedText"
              class="truncate text-xs opacity-65"
            >
              {{ nextSyncedText }}
            </p>
          </button>

          <div
            v-else
            class="flex min-w-0 flex-1 items-center justify-between gap-2"
          >
            <span class="truncate text-xs font-medium opacity-75">
              {{ lyricsStatus === 'loading' ? $t('player.lyricsLoading') : $t('lyrics.empty') }}
            </span>
            <button
              type="button"
              class="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
              :disabled="isGenerating"
              @click="handleOverlayGenerate"
            >
              <Spinner
                v-if="isGenerating"
                class="size-3"
              />
              <IconWand
                v-else
                class="size-3"
              />
              <span>{{ $t("lyrics.generateLyric") }}</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Existing Audiogram Fullscreen Lyrics View -->
      <div
        v-else
        class="relative z-10 flex min-h-0 flex-1"
      >
        <div class="hidden w-1/2 shrink-0 items-center justify-center p-8 @container-[size] md:flex xl:p-12">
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
            <div
              v-if="track"
              class="mb-6 flex flex-wrap items-center justify-center gap-2"
            >
              <button
                type="button"
                class="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-xl transition-colors hover:bg-white/20 disabled:pointer-events-none disabled:opacity-50"
                :disabled="isPending"
                @click="handleOverlayGenerate"
              >
                <Spinner
                  v-if="isGenerating"
                  class="size-3.5"
                />
                <IconWand
                  v-else
                  class="size-3.5"
                />
                <span>{{ $t("lyrics.generateLyric") }}</span>
              </button>

              <button
                v-if="libraryTrack"
                type="button"
                class="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-xl transition-colors hover:bg-white/20 disabled:pointer-events-none disabled:opacity-50"
                :disabled="isPending"
                @click="attachFile(libraryTrack)"
              >
                <IconFileUpload class="size-3.5" />
                <span>{{ $t("lyrics.importLrc") }}</span>
              </button>

              <button
                v-if="libraryTrack"
                type="button"
                class="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-xl transition-colors hover:bg-white/20 disabled:pointer-events-none disabled:opacity-50"
                :disabled="isPending"
                @click="findAndApplyCover(libraryTrack)"
              >
                <Spinner
                  v-if="isFindingCover"
                  class="size-3.5"
                />
                <IconPhotoSearch
                  v-else
                  class="size-3.5"
                />
                <span>{{ $t("lyrics.findCover") }}</span>
              </button>
            </div>

            <FullscreenLyrics />
          </div>
        </Scrollable>
      </div>

      <!-- Bottom Glassmorphic Mode Switcher (6 Categories + Active Category Modes) + Volume -->
      <footer
        v-if="visualizerStore.fullscreenTab === 'graphic'"
        class="relative z-20 flex shrink-0 flex-wrap items-center justify-center gap-3 px-4 pb-5 pt-2 sm:px-8"
      >
        <div
          class="flex max-w-4xl flex-col items-center gap-1.5 rounded-2xl border p-1.5"
          :class="glassPillClass"
        >
          <div class="flex flex-wrap items-center justify-center gap-1 border-b border-current/10 pb-1">
            <button
              v-for="cat in VISUALIZER_CATEGORIES"
              :key="cat.id"
              type="button"
              class="inline-flex shrink-0 items-center whitespace-nowrap rounded-lg px-2.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase transition-all"
              :class="selectedCategory === cat.id
                ? (isLightGraphic ? 'bg-zinc-900/15 text-zinc-950' : 'bg-white/20 text-white')
                : (isLightGraphic ? 'text-zinc-600 hover:bg-zinc-900/8 hover:text-zinc-900' : 'text-white/60 hover:bg-white/10 hover:text-white/90')"
              @click="selectedCategory = cat.id"
            >
              {{ $t(cat.labelKey) }}
            </button>
          </div>
          <div class="flex flex-wrap items-center justify-center gap-1">
            <button
              v-for="item in filteredModes"
              :key="item.id"
              type="button"
              class="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1 text-[11px] font-medium transition-all"
              :class="visualizerStore.mode === item.id
                ? (isLightGraphic ? 'bg-zinc-950 text-white shadow-sm' : 'bg-white text-zinc-950 shadow-sm')
                : (isLightGraphic ? 'text-zinc-800 hover:bg-white/60 hover:text-zinc-950' : 'text-white/85 hover:bg-white/12 hover:text-white')"
              @click="visualizerStore.setMode(item.id)"
            >
              <span
                class="size-2 shrink-0 rounded-full"
                :style="{
                  background: `linear-gradient(135deg, ${item.previewColors[0]}, ${item.previewColors[1]})`,
                }"
              />
              <span>{{ $t(item.labelKey) }}</span>
            </button>
          </div>
        </div>

        <div
          class="rounded-full border p-1"
          :class="glassPillClass"
        >
          <VolumeButton />
        </div>
      </footer>
    </section>
  </Teleport>
</template>
