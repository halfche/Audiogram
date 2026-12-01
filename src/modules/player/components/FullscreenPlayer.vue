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
const { bass, mid, beat, energy } = useAudioVisualizer();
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
  hubRadius.value = Math.max(155, Math.min(265, Math.min(rect.width, rect.height) * 0.44));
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

const edgeModes = VISUALIZER_MODES.filter(item => item.category === "edge");
const centerModes = VISUALIZER_MODES.filter(item => item.category === "center");

const effectiveAccent = computed(() =>
  playerColor.value.hex === "#535353" ? "#8b5cf6" : playerColor.value.hex,
);

const isLightGraphic = computed(() =>
  visualizerStore.fullscreenTab === "graphic" && visualizerStore.theme === "light",
);

const backdropBlurScaleStyle = computed(() => ({
  transform: `scale(${(1.22 + bass.value * 0.08 + beat.value * 0.04).toFixed(4)})`,
}));

const ambientOrbPrimaryStyle = computed(() => ({
  background: `radial-gradient(circle, ${effectiveAccent.value}${isLightGraphic.value ? "44" : "58"} 0%, transparent 70%)`,
  transform: `translate(-18%, -12%) scale(${(1 + bass.value * 0.28 + beat.value * 0.16).toFixed(3)})`,
}));

const ambientOrbSecondaryStyle = computed(() => ({
  background: `radial-gradient(circle, ${effectiveAccent.value}${isLightGraphic.value ? "33" : "46"} 0%, transparent 72%)`,
  transform: `translate(18%, 14%) scale(${(1 + mid.value * 0.25 + energy.value * 0.15).toFixed(3)})`,
}));

const scrimStyle = computed(() => (isLightGraphic.value
  ? {
      background: `radial-gradient(circle at 50% 48%, rgba(255,255,255,0.52) 0%, rgba(244,244,245,0.72) 60%, rgba(228,228,231,0.88) 100%)`,
    }
  : {
      background: `radial-gradient(circle at 50% 48%, rgba(9,9,11,0.38) 0%, rgba(9,9,11,0.68) 62%, rgba(9,9,11,0.88) 100%)`,
    }));

const coverFrameStyle = computed(() => ({
  transform: `scale(${(1 + beat.value * 0.042).toFixed(4)})`,
  boxShadow: isLightGraphic.value
    ? `0 24px 64px -14px ${effectiveAccent.value}44, 0 0 ${Math.round(28 + beat.value * 36)}px ${effectiveAccent.value}28, inset 0 1px 1px rgba(255,255,255,0.85)`
    : `0 28px 80px -12px rgba(0,0,0,0.72), 0 0 ${Math.round(36 + beat.value * 48)}px ${effectiveAccent.value}40, inset 0 1px 1px rgba(255,255,255,0.28)`,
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
      class="fixed inset-0 z-(--z-fullscreen) flex h-screen w-screen flex-col overflow-hidden select-none transition-colors duration-500"
      :class="isLightGraphic ? 'bg-zinc-100 text-zinc-950' : 'bg-zinc-950 text-white'"
      role="dialog"
      aria-modal="true"
      :aria-label="$t('player.fullscreen')"
    >
      <!-- Dynamic Atmospheric Background: Blurred Matte Album Cover + Reactive Ambient Glow -->
      <div class="pointer-events-none absolute inset-0 overflow-hidden">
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

        <!-- Secondary Reactive Color Aura Orbs -->
        <div
          class="absolute -top-24 -left-24 size-[55vw] max-w-[760px] rounded-full blur-[110px] transition-transform duration-150 will-change-transform"
          :style="ambientOrbPrimaryStyle"
        />
        <div
          class="absolute -right-24 -bottom-24 size-[50vw] max-w-[700px] rounded-full blur-[120px] transition-transform duration-200 will-change-transform"
          :style="ambientOrbSecondaryStyle"
        />

        <!-- Matte Frosted Scrim for Visual Legibility -->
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

      <!-- Top Bar: Glassmorphic Mode Switcher (Graphic / Lyrics) + Exit -->
      <header class="relative z-20 flex shrink-0 items-center justify-between px-5 py-4 sm:px-8">
        <div class="flex min-w-0 items-center gap-3">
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
          <div
            v-else
            class="inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium backdrop-blur-xl backdrop-saturate-150"
            :class="isLightGraphic
              ? 'border-white/75 bg-white/45 text-zinc-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]'
              : 'border-white/18 bg-white/[0.08] text-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]'"
          >
            <IconSparkles class="size-3.5 shrink-0" />
            <span class="whitespace-nowrap">{{ $t("player.graphicMode") }}</span>
          </div>
        </div>

        <div
          class="flex items-center gap-1.5 rounded-full border p-1 backdrop-blur-2xl backdrop-saturate-150"
          :class="isLightGraphic
            ? 'border-white/80 bg-white/50 shadow-[0_8px_32px_rgba(15,23,42,0.08),inset_0_1px_0_rgba(255,255,255,0.9)]'
            : 'border-white/18 bg-white/[0.09] shadow-[0_8px_32px_rgba(0,0,0,0.38),inset_0_1px_0_rgba(255,255,255,0.2)]'"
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
          class="rounded-full border backdrop-blur-xl backdrop-saturate-150"
          :class="isLightGraphic
            ? 'border-white/75 bg-white/45 text-zinc-800 hover:bg-white/70 hover:text-zinc-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]'
            : 'border-white/18 bg-white/[0.08] text-white/85 hover:bg-white/18 hover:text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]'"
          size="icon-lg"
          variant="ghost"
          :aria-label="$t('player.exitFullscreen')"
          @click="emit('close')"
        >
          <IconX class="size-5" />
        </Button>
      </header>

      <!-- Centered Glassmorphic Stage: Frosted Glass Cover Frame & Navigation Dock Surrounded by Visualizer -->
      <div
        v-if="visualizerStore.fullscreenTab === 'graphic'"
        class="relative z-10 flex min-h-0 flex-1 items-center justify-center px-6"
      >
        <div
          ref="hubRef"
          class="flex w-full max-w-md flex-col items-center text-center"
        >
          <!-- Optical Frosted Glass Bezel Holding Album Artwork -->
          <div
            class="rounded-3xl border p-2.5 backdrop-blur-2xl backdrop-saturate-150 transition-transform duration-75 ease-out will-change-transform motion-reduce:transform-none!"
            :class="isLightGraphic
              ? 'border-white/80 bg-white/45'
              : 'border-white/22 bg-white/[0.09]'"
            :style="coverFrameStyle"
          >
            <div class="aspect-square w-48 overflow-hidden rounded-2xl bg-zinc-900/30 sm:w-56 xl:w-64">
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
            class="mt-5 w-full max-w-sm rounded-3xl border px-5 py-4 backdrop-blur-2xl backdrop-saturate-150"
            :class="isLightGraphic
              ? 'border-white/85 bg-white/52 shadow-[0_20px_50px_-14px_rgba(15,23,42,0.16),inset_0_1px_1px_rgba(255,255,255,0.9)]'
              : 'border-white/18 bg-white/[0.08] shadow-[0_24px_60px_-12px_rgba(0,0,0,0.6),inset_0_1px_1px_rgba(255,255,255,0.22)]'"
          >
            <!-- Track Title & Artist -->
            <div class="w-full px-1">
              <h2
                class="truncate text-xl font-bold tracking-tight text-balance sm:text-2xl"
                :class="isLightGraphic ? 'text-zinc-950' : 'text-white'"
              >
                {{ track?.title ?? $t("player.nothingPlayingTitle") }}
              </h2>
              <p
                class="mt-0.5 truncate text-sm font-medium"
                :class="isLightGraphic ? 'text-zinc-700' : 'text-white/75'"
              >
                {{ track?.artist ?? $t("player.nothingPlayingSub") }}
              </p>
            </div>

            <!-- Glass Scrubber & Tabular Time -->
            <div
              class="mt-4 w-full px-0.5"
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

            <!-- Glass Playback Navigation Buttons -->
            <div class="mt-3 flex items-center justify-center gap-2 sm:gap-3">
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
                class="size-12 min-w-12 border shadow-lg backdrop-blur-md"
                :class="isLightGraphic
                  ? 'border-zinc-900/15 bg-zinc-950 text-white hover:bg-zinc-800'
                  : 'border-white/30 bg-white/90 text-zinc-950 hover:bg-white'"
                :icon-size="34"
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

      <!-- Bottom Glassmorphic Mode Switcher (Edge + Center rows) + Volume -->
      <footer
        v-if="visualizerStore.fullscreenTab === 'graphic'"
        class="relative z-20 flex shrink-0 flex-wrap items-center justify-center gap-3 px-4 pb-5 pt-2 sm:px-8"
      >
        <div
          class="flex max-w-4xl flex-col items-center gap-1 rounded-2xl border p-1.5 backdrop-blur-2xl backdrop-saturate-150"
          :class="isLightGraphic
            ? 'border-white/80 bg-white/50 shadow-[0_12px_36px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.9)]'
            : 'border-white/18 bg-white/[0.08] shadow-[0_12px_40px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.2)]'"
        >
          <div class="flex flex-wrap items-center justify-center gap-1">
            <button
              v-for="item in edgeModes"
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
          <div class="flex flex-wrap items-center justify-center gap-1">
            <button
              v-for="item in centerModes"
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
          class="rounded-full border p-1 backdrop-blur-2xl backdrop-saturate-150"
          :class="isLightGraphic
            ? 'border-white/80 bg-white/50 text-zinc-900 shadow-[0_12px_36px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.9)]'
            : 'border-white/18 bg-white/[0.08] text-white shadow-[0_12px_40px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.2)]'"
        >
          <VolumeButton />
        </div>
      </footer>
    </section>
  </Teleport>
</template>
