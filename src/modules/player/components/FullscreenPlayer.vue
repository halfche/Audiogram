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
import IconMenu2 from "~icons/tabler/menu-2";
import IconChevronDown from "~icons/tabler/chevron-down";
import IconChevronLeft from "~icons/tabler/chevron-left";
import IconChevronRight from "~icons/tabler/chevron-right";
import IconDice5 from "~icons/tabler/dice-5";
import IconSun from "~icons/tabler/sun";
import IconMoon from "~icons/tabler/moon";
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

const isModeMenuOpen = ref(false);
const isMinimalPlayer = ref(false);
const spinnerTurns = ref(0);
const modeMenuContainerRef = useTemplateRef<HTMLElement>("modeMenuContainerRef");

const toggleModeMenu = () => {
  isModeMenuOpen.value = !isModeMenuOpen.value;
};

const closeModeMenu = () => {
  isModeMenuOpen.value = false;
};

const toggleMinimalPlayer = () => {
  isMinimalPlayer.value = !isMinimalPlayer.value;
  spinnerTurns.value += 1;
};

// Mounted only while open, so the handler's lifetime is the overlay's: the
// Android back button and Escape dismiss the open menu first, then the overlay.
registerOverlayBackHandler({
  depth: () => 1,
  back: () => {
    if (isModeMenuOpen.value) {
      closeModeMenu();
      return;
    }
    emit("close");
  },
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
const effectiveCenterRadius = computed(() => (isMinimalPlayer.value ? 120 : hubRadius.value));
const spinnerRingStyle = computed(() => ({
  transform: `rotate(${spinnerTurns.value * 360}deg)`,
}));
let hubObserver: ResizeObserver | null = null;

const updateHubRadius = () => {
  const el = hubRef.value;
  if (!el || isMinimalPlayer.value) return;
  const rect = el.getBoundingClientRect();
  hubRadius.value = Math.max(150, Math.min(255, Math.min(rect.width, rect.height) * 0.42));
};

const handleKeyDown = (event: KeyboardEvent) => {
  if (event.key === "Escape") {
    if (isModeMenuOpen.value) {
      closeModeMenu();
      return;
    }
    emit("close");
  }
};

const handleDocumentPointerDown = (event: PointerEvent) => {
  if (!isModeMenuOpen.value) return;
  const container = modeMenuContainerRef.value;
  const target = event.target as Node | null;
  if (container && target && !container.contains(target)) {
    closeModeMenu();
  }
};

onMounted(() => {
  updateHubRadius();
  if (hubRef.value && typeof ResizeObserver !== "undefined") {
    hubObserver = new ResizeObserver(updateHubRadius);
    hubObserver.observe(hubRef.value);
  }
  window.addEventListener("keydown", handleKeyDown);
  document.addEventListener("pointerdown", handleDocumentPointerDown);
});

onUnmounted(() => {
  hubObserver?.disconnect();
  hubObserver = null;
  window.removeEventListener("keydown", handleKeyDown);
  document.removeEventListener("pointerdown", handleDocumentPointerDown);
});

const selectedCategory = ref<VisualizerCategory>(getVisualizerCategory(visualizerStore.mode));

watch(
  () => visualizerStore.mode,
  (mode) => {
    selectedCategory.value = getVisualizerCategory(mode);
  },
);

watch(
  () => visualizerStore.fullscreenTab,
  (tab) => {
    if (tab !== "graphic") {
      closeModeMenu();
    }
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

const menuPanelClass = computed(() => {
  if (isClassic.value) {
    return isLightGraphic.value
      ? "border-zinc-300 bg-white text-zinc-900 shadow-lg"
      : "border-zinc-800 bg-zinc-900 text-white shadow-xl";
  }
  return isLightGraphic.value
    ? "border-white/85 bg-white/78 text-zinc-900 backdrop-blur-2xl backdrop-saturate-180 shadow-[0_20px_56px_-12px_rgba(15,23,42,0.22),inset_0_1px_0_rgba(255,255,255,0.95)]"
    : "border-white/20 bg-zinc-950/75 text-white/95 backdrop-blur-2xl backdrop-saturate-180 shadow-[0_24px_64px_-12px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,255,255,0.22)]";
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
          :center-radius="effectiveCenterRadius"
        />
      </div>

      <!-- Top Bar: Track / Graphic Quick Toggles + Mode Switcher + Exit -->
      <header class="relative z-20 flex shrink-0 flex-nowrap items-center justify-between gap-1.5 px-3 py-2.5 sm:gap-2 sm:px-6 sm:py-3.5 md:px-8 md:py-4">
        <div class="flex min-w-0 items-center gap-1 sm:gap-2">
          <div
            v-if="visualizerStore.fullscreenTab === 'lyrics'"
            class="flex min-w-0 flex-col"
          >
            <span class="truncate text-sm font-bold sm:text-lg">
              {{ track?.title }}
            </span>
            <span class="truncate text-xs font-medium text-white/70 sm:text-sm">
              {{ track?.artist }}
            </span>
          </div>
          <template v-else>
            <button
              type="button"
              class="inline-flex size-8 cursor-pointer items-center justify-center gap-1.5 rounded-full border text-xs font-medium transition-colors sm:h-auto sm:w-auto sm:px-3 sm:py-1.5"
              :class="[
                glassPillClass,
                visualizerStore.showLyricsOverlay ? 'ring-1 ring-primary/60' : 'opacity-75 hover:opacity-100',
              ]"
              :aria-label="$t('player.lyricsOverlay')"
              :title="$t('player.lyricsOverlayToggle')"
              @click="visualizerStore.toggleLyricsOverlay()"
            >
              <IconSubtitles class="size-3.5 shrink-0" />
              <span class="hidden whitespace-nowrap md:inline">{{ $t("player.lyricsOverlay") }}</span>
            </button>

            <button
              type="button"
              class="inline-flex size-8 cursor-pointer items-center justify-center gap-1.5 rounded-full border text-xs font-medium transition-colors sm:h-auto sm:w-auto sm:px-3 sm:py-1.5"
              :class="[
                glassPillClass,
                isClassic ? 'ring-1 ring-primary/60' : 'opacity-80 hover:opacity-100',
              ]"
              :aria-label="$t('player.classicMode')"
              :title="$t('player.classicModeHint')"
              @click="visualizerStore.toggleClassicMode()"
            >
              <IconFeather class="size-3.5 shrink-0" />
              <span class="hidden whitespace-nowrap md:inline">{{ $t("player.classicMode") }}</span>
            </button>

            <button
              type="button"
              class="inline-flex size-8 cursor-pointer items-center justify-center gap-1.5 rounded-full border text-xs font-medium opacity-80 transition-colors hover:opacity-100 sm:h-auto sm:w-auto sm:px-2.5 sm:py-1.5"
              :class="glassPillClass"
              :aria-label="$t('player.visualizerThemeToggle')"
              :title="$t('player.visualizerThemeToggle')"
              @click="visualizerStore.toggleTheme()"
            >
              <IconSun
                v-if="isLightGraphic"
                class="size-3.5 shrink-0"
              />
              <IconMoon
                v-else
                class="size-3.5 shrink-0"
              />
              <span class="hidden whitespace-nowrap lg:inline">
                {{ isLightGraphic ? $t("player.visualizerLight") : $t("player.visualizerDark") }}
              </span>
            </button>
          </template>
        </div>

        <div
          class="flex shrink-0 items-center gap-1 rounded-full border p-0.5 sm:gap-1.5 sm:p-1"
          :class="glassPillClass"
        >
          <button
            type="button"
            class="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[11px] font-medium transition-all sm:gap-1.5 sm:px-3.5 sm:text-xs"
            :class="visualizerStore.fullscreenTab === 'graphic'
              ? (isLightGraphic ? 'bg-zinc-950 text-white shadow-sm' : 'bg-white text-zinc-950 shadow-sm')
              : (isLightGraphic ? 'text-zinc-700 hover:bg-white/50 hover:text-zinc-950' : 'text-white/80 hover:bg-white/10 hover:text-white')"
            @click="visualizerStore.setFullscreenTab('graphic')"
          >
            <IconSparkles class="size-3.5 shrink-0" />
            <span class="hidden min-[380px]:inline">{{ $t("player.graphicMode") }}</span>
          </button>
          <button
            type="button"
            class="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[11px] font-medium transition-all sm:gap-1.5 sm:px-3.5 sm:text-xs"
            :class="visualizerStore.fullscreenTab === 'lyrics'
              ? 'bg-white text-zinc-950 shadow-sm'
              : (isLightGraphic ? 'text-zinc-700 hover:bg-white/50 hover:text-zinc-950' : 'text-white/80 hover:bg-white/10 hover:text-white')"
            @click="visualizerStore.setFullscreenTab('lyrics')"
          >
            <IconMicrophone2 class="size-3.5 shrink-0" />
            <span class="hidden min-[380px]:inline">{{ $t("player.lyrics") }}</span>
          </button>
        </div>

        <Button
          class="size-9 shrink-0 rounded-full border sm:size-10"
          :class="glassPillClass"
          size="icon-md"
          variant="ghost"
          :aria-label="$t('player.exitFullscreen')"
          @click="emit('close')"
        >
          <IconX class="size-4.5 sm:size-5" />
        </Button>
      </header>

      <!-- Centered Glassmorphic Stage: Cover + Navigation Dock + Universal Liquid Glass Lyric Bar -->
      <div
        v-if="visualizerStore.fullscreenTab === 'graphic'"
        class="relative z-10 flex min-h-0 flex-1 flex-col items-center px-3 transition-[padding] duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none sm:px-6"
        :class="isMinimalPlayer ? 'pb-1.5 sm:pb-2' : 'pb-0'"
      >
        <div
          class="basis-0 grow"
          aria-hidden="true"
        />

        <!-- Universal Liquid Glass Lyric Strip (above dock in minimal mode) -->
        <div
          v-if="visualizerStore.showLyricsOverlay && track"
          class="flex w-full max-w-xl items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 transition-[margin,opacity,background-color] duration-350 ease-[cubic-bezier(0.22,1,0.36,1)]"
          :class="[
            isMinimalPlayer ? 'order-1 mb-3 mt-0' : 'order-3 mt-3.5 mb-0',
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

        <div
          ref="hubRef"
          class="order-2 flex w-full max-w-md flex-col items-center text-center"
        >
          <!-- Optical Frosted Glass Bezel Holding Album Artwork (smooth fade & collapse) -->
          <div
            class="grid w-full justify-items-center transition-[grid-template-rows,opacity,transform,margin] duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-opacity landscape-short:hidden"
            :class="isMinimalPlayer
              ? 'pointer-events-none mt-0 grid-rows-[0fr] scale-90 opacity-0'
              : '-mt-8 grid-rows-[1fr] scale-100 opacity-100'"
            :aria-hidden="isMinimalPlayer"
          >
            <div class="min-h-0 overflow-hidden px-8 sm:px-12">
              <div class="pt-6 pb-3 sm:pt-8 sm:pb-4 [@media(max-height:560px)]:pt-4 [@media(max-height:560px)]:pb-2">
                <div
                  class="rounded-3xl border p-2 transition-transform duration-75 ease-out will-change-transform motion-reduce:transform-none! sm:p-2.5"
                  :class="[
                    isClassic ? '' : 'backdrop-blur-2xl backdrop-saturate-150',
                    isLightGraphic ? 'border-white/80 bg-white/45' : 'border-white/22 bg-white/[0.09]',
                  ]"
                  :style="coverFrameStyle"
                >
                  <div class="aspect-square w-36 overflow-hidden rounded-2xl bg-zinc-900/30 sm:w-48 md:w-52 xl:w-60 [@media(max-height:700px)]:w-32 [@media(max-height:560px)]:w-24">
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
              </div>
            </div>
          </div>

          <!-- Unified Frosted Glass Track & Navigation Dock (pixel-matched radius 28px <-> 24px avoids 9999px snap) -->
          <div
            class="relative w-full overflow-hidden border transition-[max-width,border-radius,box-shadow,background-color] duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            :class="[
              isClassic ? '' : 'backdrop-blur-2xl backdrop-saturate-150',
              isMinimalPlayer
                ? 'max-w-[28rem] rounded-[28px]'
                : 'max-w-[24rem] rounded-[24px]',
              isLightGraphic
                ? 'border-white/85 bg-white/60 shadow-[0_20px_50px_-14px_rgba(15,23,42,0.16),inset_0_1px_1px_rgba(255,255,255,0.9)]'
                : 'border-white/18 bg-white/[0.09] shadow-[0_24px_60px_-12px_rgba(0,0,0,0.6),inset_0_1px_1px_rgba(255,255,255,0.22)]',
            ]"
          >
            <!-- Minimal Single-Row Bar -->
            <div
              class="grid transition-[grid-template-rows,opacity] duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-opacity"
              :class="isMinimalPlayer
                ? 'grid-rows-[1fr] opacity-100'
                : 'pointer-events-none grid-rows-[0fr] opacity-0'"
              :aria-hidden="!isMinimalPlayer"
              :inert="!isMinimalPlayer"
            >
              <div class="min-h-0 overflow-hidden">
                <div class="flex items-center gap-2 px-3.5 py-2">
                  <div class="min-w-0 flex-1 pl-1 text-left">
                    <h2
                      class="truncate text-xs font-bold tracking-tight sm:text-sm"
                      :class="isLightGraphic ? 'text-zinc-950' : 'text-white'"
                    >
                      {{ track?.title ?? $t("player.nothingPlayingTitle") }}
                    </h2>
                    <p
                      class="truncate text-[11px] font-medium"
                      :class="isLightGraphic ? 'text-zinc-700' : 'text-white/70'"
                    >
                      {{ track?.artist ?? $t("player.nothingPlayingSub") }}
                    </p>
                  </div>

                  <div class="flex shrink-0 items-center gap-0.5 sm:gap-1">
                    <Button
                      class="rounded-full"
                      :class="isLightGraphic
                        ? 'text-zinc-800 hover:bg-zinc-900/10 hover:text-zinc-950'
                        : 'text-white/90 hover:bg-white/15 hover:text-white'"
                      size="icon-sm"
                      variant="ghost"
                      :disabled="!queueStore.hasPrevious"
                      :aria-label="$t('player.previousTrack')"
                      @click="queueStore.previous()"
                    >
                      <IconPlayerTrackPrevFilled class="size-4" />
                    </Button>

                    <PlayButton
                      class="size-9 min-w-9 border shadow-md"
                      :class="isLightGraphic
                        ? 'border-zinc-900/15 bg-zinc-950 text-white hover:bg-zinc-800'
                        : 'border-white/30 bg-white/90 text-zinc-950 hover:bg-white'"
                      :icon-size="24"
                    />

                    <Button
                      class="rounded-full"
                      :class="isLightGraphic
                        ? 'text-zinc-800 hover:bg-zinc-900/10 hover:text-zinc-950'
                        : 'text-white/90 hover:bg-white/15 hover:text-white'"
                      size="icon-sm"
                      variant="ghost"
                      :disabled="!queueStore.hasNext"
                      :aria-label="$t('player.nextTrack')"
                      @click="queueStore.next()"
                    >
                      <IconPlayerTrackNextFilled class="size-4" />
                    </Button>

                    <Button
                      v-if="libraryTrack"
                      class="hidden rounded-full sm:inline-flex"
                      :class="isLightGraphic
                        ? 'text-zinc-700 hover:bg-zinc-900/10 hover:text-zinc-950'
                        : 'text-white/80 hover:bg-white/15 hover:text-white'"
                      size="icon-sm"
                      variant="ghost"
                      :aria-label="libraryTrack.isLiked ? $t('player.unlike') : $t('player.like')"
                      @click="toggleLike"
                    >
                      <IconHeartFilled
                        v-if="libraryTrack.isLiked"
                        class="size-3.5 text-primary"
                      />
                      <IconHeart
                        v-else
                        class="size-3.5"
                      />
                    </Button>

                    <button
                      type="button"
                      class="relative ml-0.5 inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors active:scale-95"
                      :class="isLightGraphic
                        ? 'text-zinc-800 hover:bg-zinc-900/10 hover:text-zinc-950'
                        : 'text-white/90 hover:bg-white/15 hover:text-white'"
                      :aria-pressed="isMinimalPlayer"
                      :aria-label="$t('player.expandPlayer')"
                      :title="$t('player.expandPlayer')"
                      @click="toggleMinimalPlayer"
                    >
                      <svg
                        class="pointer-events-none absolute inset-0 size-full transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                        :style="spinnerRingStyle"
                        viewBox="0 0 32 32"
                        fill="none"
                        aria-hidden="true"
                      >
                        <circle
                          cx="16"
                          cy="16"
                          r="14"
                          stroke="currentColor"
                          stroke-opacity="0.22"
                          stroke-width="1.5"
                        />
                        <circle
                          cx="16"
                          cy="16"
                          r="14"
                          :stroke="effectiveAccent"
                          stroke-width="1.75"
                          stroke-linecap="round"
                          stroke-dasharray="26 62"
                          :class="!isClassic && playerStore.isPlaying ? 'origin-center animate-[spin_5s_linear_infinite] motion-reduce:animate-none' : ''"
                        />
                      </svg>
                      <IconChevronDown class="size-4 rotate-180 transition-transform duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <!-- Subtle bottom progress hairline inside minimal capsule -->
            <div
              class="pointer-events-none absolute inset-x-5 bottom-0 h-0.5 overflow-hidden rounded-full transition-opacity duration-250"
              :class="[
                isMinimalPlayer ? 'opacity-100' : 'opacity-0',
                isLightGraphic ? 'bg-zinc-900/12' : 'bg-white/15',
              ]"
              aria-hidden="true"
            >
              <div
                class="h-full rounded-full transition-[width] duration-150 ease-linear"
                :class="isLightGraphic ? 'bg-zinc-900/80' : 'bg-white/85'"
                :style="{ width: `${Math.min(100, Math.max(0, displayProgress))}%` }"
              />
            </div>

            <!-- Full Navigation & Controls Card -->
            <div
              class="grid transition-[grid-template-rows,opacity] duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-opacity"
              :class="isMinimalPlayer
                ? 'pointer-events-none grid-rows-[0fr] opacity-0'
                : 'grid-rows-[1fr] opacity-100'"
              :aria-hidden="isMinimalPlayer"
              :inert="isMinimalPlayer"
            >
              <div class="min-h-0 overflow-hidden">
                <div class="px-4 py-3 sm:px-5 sm:py-4 [@media(max-height:560px)]:py-2.5">
                  <div class="flex w-full items-start justify-between gap-2 px-0.5">
                    <span
                      class="size-7 shrink-0"
                      aria-hidden="true"
                    />
                    <div class="min-w-0 flex-1 text-center">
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
                    <button
                      type="button"
                      class="relative mt-0.5 inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors active:scale-95"
                      :class="isLightGraphic
                        ? 'text-zinc-700 hover:bg-zinc-900/10 hover:text-zinc-950'
                        : 'text-white/80 hover:bg-white/15 hover:text-white'"
                      :aria-pressed="isMinimalPlayer"
                      :aria-label="$t('player.minimalPlayer')"
                      :title="$t('player.minimalPlayer')"
                      @click="toggleMinimalPlayer"
                    >
                      <svg
                        class="pointer-events-none absolute inset-0 size-full transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                        :style="spinnerRingStyle"
                        viewBox="0 0 28 28"
                        fill="none"
                        aria-hidden="true"
                      >
                        <circle
                          cx="14"
                          cy="14"
                          r="12"
                          stroke="currentColor"
                          stroke-opacity="0.2"
                          stroke-width="1.4"
                        />
                        <circle
                          cx="14"
                          cy="14"
                          r="12"
                          stroke="currentColor"
                          stroke-opacity="0.7"
                          stroke-width="1.5"
                          stroke-linecap="round"
                          stroke-dasharray="20 56"
                        />
                      </svg>
                      <IconChevronDown class="size-3.5 transition-transform duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none" />
                    </button>
                  </div>

                  <div
                    class="mt-3.5 w-full px-1 py-0.5"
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
            </div>
          </div>
        </div>

        <div
          class="order-4 basis-0 transition-[flex-grow] duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          :class="isMinimalPlayer ? 'grow-0' : 'grow'"
          aria-hidden="true"
        />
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

      <!-- Bottom Hamburger Toggle, Quick Prev/Next & Collapsible Glassmorphic Mode Switcher -->
      <footer
        v-if="visualizerStore.fullscreenTab === 'graphic'"
        class="relative z-20 flex shrink-0 items-center justify-center px-3 pb-3.5 pt-1.5 sm:px-8 sm:pb-5 sm:pt-2"
      >
        <div
          ref="modeMenuContainerRef"
          class="relative flex items-center justify-center gap-2 sm:gap-2.5"
        >
          <Transition
            enter-active-class="transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            enter-from-class="pointer-events-none translate-y-3 scale-[0.97] opacity-0"
            enter-to-class="translate-y-0 scale-100 opacity-100"
            leave-active-class="transition-all duration-150 ease-in motion-reduce:transition-none"
            leave-from-class="translate-y-0 scale-100 opacity-100"
            leave-to-class="pointer-events-none translate-y-2.5 scale-[0.97] opacity-0"
          >
            <div
              v-if="isModeMenuOpen"
              id="fullscreen-mode-menu"
              role="region"
              :aria-label="$t('player.openGraphicMenu')"
              class="absolute bottom-full left-1/2 z-30 mb-3 flex max-h-[56dvh] w-[min(calc(100vw-1.5rem),54rem)] -translate-x-1/2 flex-col gap-2.5 overflow-y-auto rounded-2xl border p-2.5 sm:gap-2 sm:p-3"
              :class="menuPanelClass"
            >
              <div class="flex items-center justify-between gap-2 border-b border-current/10 pb-2 sm:pb-1.5">
                <button
                  type="button"
                  class="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors sm:size-6"
                  :class="isLightGraphic
                    ? 'text-zinc-600 hover:bg-zinc-900/10 hover:text-zinc-950'
                    : 'text-white/65 hover:bg-white/15 hover:text-white'"
                  :aria-label="$t('player.randomVisualizer')"
                  :title="$t('player.randomVisualizer')"
                  @click="visualizerStore.randomMode()"
                >
                  <IconDice5 class="size-4 sm:size-3.5" />
                </button>
                <div class="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:flex-wrap sm:justify-center">
                  <button
                    v-for="cat in VISUALIZER_CATEGORIES"
                    :key="cat.id"
                    type="button"
                    class="inline-flex h-7 shrink-0 cursor-pointer items-center whitespace-nowrap rounded-lg px-2.5 text-[10px] font-semibold tracking-wide uppercase transition-all sm:h-auto sm:py-0.5"
                    :class="selectedCategory === cat.id
                      ? (isLightGraphic ? 'bg-zinc-900/15 text-zinc-950' : 'bg-white/20 text-white')
                      : (isLightGraphic ? 'text-zinc-600 hover:bg-zinc-900/8 hover:text-zinc-900' : 'text-white/60 hover:bg-white/10 hover:text-white/90')"
                    @click="selectedCategory = cat.id"
                  >
                    {{ $t(cat.labelKey) }}
                  </button>
                </div>
                <button
                  type="button"
                  class="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors sm:size-6"
                  :class="isLightGraphic
                    ? 'text-zinc-600 hover:bg-zinc-900/10 hover:text-zinc-950'
                    : 'text-white/65 hover:bg-white/15 hover:text-white'"
                  :aria-label="$t('player.closeGraphicMenu')"
                  :title="$t('player.closeGraphicMenu')"
                  @click="closeModeMenu"
                >
                  <IconX class="size-4 sm:size-3.5" />
                </button>
              </div>
              <div class="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap sm:items-center sm:justify-center sm:gap-1">
                <button
                  v-for="item in filteredModes"
                  :key="item.id"
                  type="button"
                  class="inline-flex min-h-9 min-w-0 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium transition-all active:scale-[0.98] sm:min-h-0 sm:shrink-0 sm:whitespace-nowrap sm:py-1 sm:text-[11px]"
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
                  <span class="truncate">{{ $t(item.labelKey) }}</span>
                </button>
              </div>
            </div>
          </Transition>

          <button
            type="button"
            class="inline-flex size-9 cursor-pointer items-center justify-center rounded-full border opacity-80 transition-all hover:opacity-100 active:scale-95"
            :class="glassPillClass"
            :aria-label="$t('player.previousVisualizer')"
            :title="$t('player.previousVisualizer')"
            @click="visualizerStore.stepMode(-1)"
          >
            <IconChevronLeft class="size-4.5" />
          </button>

          <button
            type="button"
            class="inline-flex size-10 cursor-pointer items-center justify-center rounded-full border transition-all active:scale-95"
            :class="[
              glassPillClass,
              isModeMenuOpen ? 'ring-1 ring-primary/70' : 'opacity-90 hover:opacity-100',
            ]"
            aria-haspopup="true"
            :aria-expanded="isModeMenuOpen"
            aria-controls="fullscreen-mode-menu"
            :aria-label="isModeMenuOpen ? $t('player.closeGraphicMenu') : $t('player.openGraphicMenu')"
            :title="isModeMenuOpen ? $t('player.closeGraphicMenu') : $t('player.openGraphicMenu')"
            @click="toggleModeMenu"
          >
            <IconX
              v-if="isModeMenuOpen"
              class="size-5"
            />
            <IconMenu2
              v-else
              class="size-5"
            />
          </button>

          <button
            type="button"
            class="inline-flex size-9 cursor-pointer items-center justify-center rounded-full border opacity-80 transition-all hover:opacity-100 active:scale-95"
            :class="glassPillClass"
            :aria-label="$t('player.nextVisualizer')"
            :title="$t('player.nextVisualizer')"
            @click="visualizerStore.stepMode(1)"
          >
            <IconChevronRight class="size-4.5" />
          </button>

          <div
            class="hidden rounded-full border p-1 sm:block"
            :class="glassPillClass"
          >
            <VolumeButton />
          </div>
        </div>
      </footer>
    </section>
  </Teleport>
</template>
