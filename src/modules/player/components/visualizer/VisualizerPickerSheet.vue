<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import NuxtImage from "@/components/ui/image/NuxtImage.vue";
import { Scrollable } from "@/components/ui/scrollable";
import { useDeviceLayout } from "@/composables/useDeviceLayout";
import { tintedSurface } from "@/lib/color/tinted-surface";
import { useCurrentTrackCover } from "@/modules/player/composables/useCurrentTrackCover";
import { useMobilePlayerColor } from "@/modules/player/composables/useMobilePlayerColor";
import {
  getVisualizerCategory,
  VISUALIZER_CATEGORIES,
  VISUALIZER_MODES,
  type VisualizerCategory,
  type VisualizerModeId,
} from "@/modules/player/lib/visualizer-modes";
import { usePlayerStore } from "@/modules/player/store/player.store";
import { useVisualizerStore } from "@/modules/player/store/visualizer.store";
import IconChevronLeft from "~icons/tabler/chevron-left";
import IconChevronRight from "~icons/tabler/chevron-right";
import IconDice5 from "~icons/tabler/dice-5";
import IconFeather from "~icons/tabler/feather";
import IconMaximize from "~icons/tabler/arrows-maximize";
import IconMoon from "~icons/tabler/moon";
import IconSparkles from "~icons/tabler/sparkles";
import IconSubtitles from "~icons/tabler/subtitles";
import IconSun from "~icons/tabler/sun";
import AudioVisualizerCanvas from "./AudioVisualizerCanvas.vue";

type CategoryFilter = "all" | VisualizerCategory;

const { isMobileLayout } = useDeviceLayout();
const playerStore = usePlayerStore();
const visualizerStore = useVisualizerStore();
const { coverUrl } = useCurrentTrackCover();
const { color: playerColor } = useMobilePlayerColor();

const selectedCategory = ref<CategoryFilter>("all");

watch(() => visualizerStore.isPickerOpen, (open) => {
  if (open) {
    selectedCategory.value = getVisualizerCategory(visualizerStore.mode);
  }
});

const activeModeMeta = computed(() =>
  VISUALIZER_MODES.find(item => item.id === visualizerStore.mode) ?? VISUALIZER_MODES[0],
);

const filteredModes = computed(() => {
  if (selectedCategory.value === "all") return VISUALIZER_MODES;
  return VISUALIZER_MODES.filter(item => item.category === selectedCategory.value);
});

const isLightTheme = computed(() => visualizerStore.theme === "light");
const accentHex = computed(() => (playerColor.value.hex === "#535353" ? "#8b5cf6" : playerColor.value.hex));
const surface = computed(() => tintedSurface(playerColor.value.hex));
const stageStyle = computed(() => (isLightTheme.value
  ? { background: `radial-gradient(circle at 50% 45%, ${accentHex.value}22 0%, #f8fafc 72%, #eef2f6 100%)` }
  : { backgroundColor: surface.value.background }));

const handleOpenChange = (open: boolean) => {
  if (!open) visualizerStore.closePicker();
};

const selectMode = (id: VisualizerModeId) => {
  visualizerStore.setMode(id);
};

const launchFullscreen = () => {
  visualizerStore.openFullscreen("graphic");
};

const stepMode = (delta: 1 | -1) => {
  visualizerStore.stepMode(delta);
  if (selectedCategory.value !== "all") {
    selectedCategory.value = getVisualizerCategory(visualizerStore.mode);
  }
};

const pickRandom = () => {
  visualizerStore.randomMode();
  if (selectedCategory.value !== "all") {
    selectedCategory.value = getVisualizerCategory(visualizerStore.mode);
  }
};

const focusSurface = (event: Event) => {
  event.preventDefault();
  if (event.target instanceof HTMLElement) event.target.focus();
};
</script>

<template>
  <Drawer
    v-if="isMobileLayout"
    :open="visualizerStore.isPickerOpen"
    @update:open="handleOpenChange"
  >
    <DrawerContent
      class="z-60 flex max-h-[86dvh] flex-col overflow-hidden"
      @open-auto-focus="focusSurface"
    >
      <div class="flex items-center justify-between gap-2 px-4 pb-3">
        <div class="flex min-w-0 items-center gap-2">
          <span class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <IconSparkles class="size-4.5" />
          </span>
          <div class="min-w-0">
            <DrawerTitle class="truncate text-base font-bold leading-tight">
              {{ $t("player.graphicMode") }}
            </DrawerTitle>
            <p class="truncate text-xs text-muted-foreground">
              {{ $t(activeModeMeta.labelKey) }}
            </p>
          </div>
        </div>
        <Button
          size="sm"
          variant="solid"
          color="primary"
          class="shrink-0 gap-1.5 rounded-full px-3.5"
          @click="launchFullscreen"
        >
          <IconMaximize class="size-3.5" />
          <span>{{ $t("player.fullscreen") }}</span>
        </Button>
      </div>

      <Scrollable class="min-h-0 flex-1">
        <div
          v-if="visualizerStore.isPickerOpen"
          class="space-y-3.5 px-4 pb-4"
        >
          <!-- Live rhythm preview with quick prev/next chevrons -->
          <div class="relative">
            <button
              type="button"
              class="group relative block h-32 w-full cursor-pointer overflow-hidden rounded-xl border text-left transition-transform duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:h-36"
              :class="isLightTheme ? 'border-zinc-900/12' : 'border-white/12'"
              :style="stageStyle"
              :aria-label="$t('player.openGraphicFullscreen')"
              @click="launchFullscreen"
            >
              <div
                v-if="coverUrl && !visualizerStore.classicMode"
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
                :mode="visualizerStore.mode"
                variant="preview"
                :accent-color="accentHex"
                class="relative z-10"
              />

              <div
                class="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-center justify-between px-3 py-1.5 backdrop-blur-md"
                :class="isLightTheme
                  ? 'border-t border-white/60 bg-white/60 text-zinc-900'
                  : 'border-t border-white/10 bg-black/40 text-white/95'"
              >
                <span class="truncate text-xs font-medium">
                  {{ playerStore.isPlaying ? $t("player.liveRhythmSync") : $t("player.readyToSync") }}
                </span>
                <span class="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium opacity-85">
                  <IconMaximize class="size-3" />
                  {{ $t("player.clickForFullscreen") }}
                </span>
              </div>
            </button>

            <button
              type="button"
              class="absolute top-1/2 left-2 z-20 inline-flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border backdrop-blur-md transition-colors active:scale-95"
              :class="isLightTheme
                ? 'border-zinc-900/15 bg-white/75 text-zinc-900 hover:bg-white'
                : 'border-white/20 bg-black/45 text-white hover:bg-black/65'"
              :aria-label="$t('player.previousVisualizer')"
              @click.stop="stepMode(-1)"
            >
              <IconChevronLeft class="size-4.5" />
            </button>

            <button
              type="button"
              class="absolute top-1/2 right-2 z-20 inline-flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border backdrop-blur-md transition-colors active:scale-95"
              :class="isLightTheme
                ? 'border-zinc-900/15 bg-white/75 text-zinc-900 hover:bg-white'
                : 'border-white/20 bg-black/45 text-white hover:bg-black/65'"
              :aria-label="$t('player.nextVisualizer')"
              @click.stop="stepMode(1)"
            >
              <IconChevronRight class="size-4.5" />
            </button>
          </div>

          <!-- Quick option toggles -->
          <div class="flex flex-wrap items-center gap-1.5">
            <Button
              size="sm"
              variant="soft"
              :color="visualizerStore.showLyricsOverlay ? 'primary' : 'neutral'"
              class="h-8 gap-1.5 rounded-lg px-2.5 text-xs"
              @click="visualizerStore.toggleLyricsOverlay()"
            >
              <IconSubtitles class="size-3.5" />
              <span>{{ $t("player.lyricsOverlay") }}</span>
            </Button>

            <Button
              size="sm"
              variant="soft"
              :color="visualizerStore.classicMode ? 'primary' : 'neutral'"
              class="h-8 gap-1.5 rounded-lg px-2.5 text-xs"
              @click="visualizerStore.toggleClassicMode()"
            >
              <IconFeather class="size-3.5" />
              <span>{{ $t("player.classicMode") }}</span>
            </Button>

            <Button
              size="sm"
              variant="soft"
              color="neutral"
              class="h-8 gap-1.5 rounded-lg px-2.5 text-xs"
              :aria-label="$t('player.visualizerThemeToggle')"
              @click="visualizerStore.toggleTheme()"
            >
              <IconSun
                v-if="isLightTheme"
                class="size-3.5"
              />
              <IconMoon
                v-else
                class="size-3.5"
              />
              <span>{{ isLightTheme ? $t("player.visualizerLight") : $t("player.visualizerDark") }}</span>
            </Button>

            <Button
              size="sm"
              variant="soft"
              color="neutral"
              class="ml-auto h-8 gap-1 rounded-lg px-2.5 text-xs"
              :aria-label="$t('player.randomVisualizer')"
              :title="$t('player.randomVisualizer')"
              @click="pickRandom"
            >
              <IconDice5 class="size-3.5" />
            </Button>
          </div>

          <!-- Horizontally scrollable category bar -->
          <div class="-mx-4 flex items-center gap-1.5 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <button
              type="button"
              class="inline-flex h-8 shrink-0 cursor-pointer items-center whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-colors"
              :class="selectedCategory === 'all'
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground'"
              @click="selectedCategory = 'all'"
            >
              {{ $t("player.allVisualizers") }}
            </button>
            <button
              v-for="cat in VISUALIZER_CATEGORIES"
              :key="cat.id"
              type="button"
              class="inline-flex h-8 shrink-0 cursor-pointer items-center whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-colors"
              :class="selectedCategory === cat.id
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground'"
              @click="selectedCategory = cat.id"
            >
              {{ $t(cat.labelKey) }}
            </button>
          </div>

          <!-- Touch-friendly mode grid -->
          <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <button
              v-for="item in filteredModes"
              :key="item.id"
              type="button"
              class="flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              :class="visualizerStore.mode === item.id
                ? 'border-primary/70 bg-primary/15 text-foreground'
                : 'border-border/60 bg-card/70 text-muted-foreground hover:bg-accent hover:text-foreground'"
              @click="selectMode(item.id)"
            >
              <span
                class="size-2.5 shrink-0 rounded-full"
                :style="{
                  background: `linear-gradient(135deg, ${item.previewColors[0]}, ${item.previewColors[1]})`,
                }"
              />
              <span class="truncate">{{ $t(item.labelKey) }}</span>
            </button>
          </div>
        </div>
      </Scrollable>
    </DrawerContent>
  </Drawer>

  <Dialog
    v-else
    :open="visualizerStore.isPickerOpen"
    @update:open="handleOpenChange"
  >
    <DialogContent
      class="flex max-h-[min(84dvh,42rem)] max-w-xl flex-col overflow-hidden p-0"
      :show-close-button="true"
    >
      <div class="flex items-center justify-between gap-3 border-b border-border/60 px-5 py-3.5 pr-11">
        <div class="flex min-w-0 items-center gap-2.5">
          <span class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <IconSparkles class="size-4.5" />
          </span>
          <div class="min-w-0">
            <DialogTitle class="truncate text-base font-bold leading-tight">
              {{ $t("player.graphicMode") }}
            </DialogTitle>
            <p class="truncate text-xs text-muted-foreground">
              {{ $t(activeModeMeta.labelKey) }}
            </p>
          </div>
        </div>
        <Button
          size="sm"
          variant="solid"
          color="primary"
          class="shrink-0 gap-1.5 rounded-full px-3.5"
          @click="launchFullscreen"
        >
          <IconMaximize class="size-3.5" />
          <span>{{ $t("player.fullscreen") }}</span>
        </Button>
      </div>

      <Scrollable class="min-h-0 flex-1">
        <div
          v-if="visualizerStore.isPickerOpen"
          class="space-y-4 p-5"
        >
          <!-- Live rhythm preview with quick prev/next chevrons -->
          <div class="relative">
            <button
              type="button"
              class="group relative block h-40 w-full cursor-pointer overflow-hidden rounded-xl border text-left transition-transform duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              :class="isLightTheme ? 'border-zinc-900/12' : 'border-white/12'"
              :style="stageStyle"
              :aria-label="$t('player.openGraphicFullscreen')"
              @click="launchFullscreen"
            >
              <div
                v-if="coverUrl && !visualizerStore.classicMode"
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
                :mode="visualizerStore.mode"
                variant="preview"
                :accent-color="accentHex"
                class="relative z-10"
              />

              <div
                class="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-center justify-between px-3.5 py-2 backdrop-blur-md"
                :class="isLightTheme
                  ? 'border-t border-white/60 bg-white/60 text-zinc-900'
                  : 'border-t border-white/10 bg-black/40 text-white/95'"
              >
                <span class="truncate text-xs font-medium">
                  {{ $t(activeModeMeta.descKey) }}
                </span>
                <span class="ml-3 inline-flex shrink-0 items-center gap-1 text-[11px] font-medium opacity-85 transition-opacity group-hover:opacity-100">
                  <IconMaximize class="size-3" />
                  {{ $t("player.clickForFullscreen") }}
                </span>
              </div>
            </button>

            <button
              type="button"
              class="absolute top-1/2 left-2.5 z-20 inline-flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border backdrop-blur-md transition-colors active:scale-95"
              :class="isLightTheme
                ? 'border-zinc-900/15 bg-white/75 text-zinc-900 hover:bg-white'
                : 'border-white/20 bg-black/45 text-white hover:bg-black/65'"
              :aria-label="$t('player.previousVisualizer')"
              :title="$t('player.previousVisualizer')"
              @click.stop="stepMode(-1)"
            >
              <IconChevronLeft class="size-4.5" />
            </button>

            <button
              type="button"
              class="absolute top-1/2 right-2.5 z-20 inline-flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border backdrop-blur-md transition-colors active:scale-95"
              :class="isLightTheme
                ? 'border-zinc-900/15 bg-white/75 text-zinc-900 hover:bg-white'
                : 'border-white/20 bg-black/45 text-white hover:bg-black/65'"
              :aria-label="$t('player.nextVisualizer')"
              :title="$t('player.nextVisualizer')"
              @click.stop="stepMode(1)"
            >
              <IconChevronRight class="size-4.5" />
            </button>
          </div>

          <!-- Quick option toggles -->
          <div class="flex flex-wrap items-center gap-1.5">
            <Button
              size="sm"
              variant="soft"
              :color="visualizerStore.showLyricsOverlay ? 'primary' : 'neutral'"
              class="h-8 gap-1.5 rounded-lg px-2.5 text-xs"
              @click="visualizerStore.toggleLyricsOverlay()"
            >
              <IconSubtitles class="size-3.5" />
              <span>{{ $t("player.lyricsOverlay") }}</span>
            </Button>

            <Button
              size="sm"
              variant="soft"
              :color="visualizerStore.classicMode ? 'primary' : 'neutral'"
              class="h-8 gap-1.5 rounded-lg px-2.5 text-xs"
              @click="visualizerStore.toggleClassicMode()"
            >
              <IconFeather class="size-3.5" />
              <span>{{ $t("player.classicMode") }}</span>
            </Button>

            <Button
              size="sm"
              variant="soft"
              color="neutral"
              class="h-8 gap-1.5 rounded-lg px-2.5 text-xs"
              :aria-label="$t('player.visualizerThemeToggle')"
              @click="visualizerStore.toggleTheme()"
            >
              <IconSun
                v-if="isLightTheme"
                class="size-3.5"
              />
              <IconMoon
                v-else
                class="size-3.5"
              />
              <span>{{ isLightTheme ? $t("player.visualizerLight") : $t("player.visualizerDark") }}</span>
            </Button>

            <Button
              size="sm"
              variant="soft"
              color="neutral"
              class="ml-auto h-8 gap-1.5 rounded-lg px-2.5 text-xs"
              :aria-label="$t('player.randomVisualizer')"
              :title="$t('player.randomVisualizer')"
              @click="pickRandom"
            >
              <IconDice5 class="size-3.5" />
              <span>{{ $t("player.randomVisualizer") }}</span>
            </Button>
          </div>

          <!-- Category filter row -->
          <div class="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              class="inline-flex h-7 cursor-pointer items-center whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold transition-colors"
              :class="selectedCategory === 'all'
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground'"
              @click="selectedCategory = 'all'"
            >
              {{ $t("player.allVisualizers") }}
            </button>
            <button
              v-for="cat in VISUALIZER_CATEGORIES"
              :key="cat.id"
              type="button"
              class="inline-flex h-7 cursor-pointer items-center whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold transition-colors"
              :class="selectedCategory === cat.id
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground'"
              @click="selectedCategory = cat.id"
            >
              {{ $t(cat.labelKey) }}
            </button>
          </div>

          <!-- Mode selector grid -->
          <div class="grid grid-cols-3 gap-2">
            <button
              v-for="item in filteredModes"
              :key="item.id"
              type="button"
              class="flex cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              :class="visualizerStore.mode === item.id
                ? 'border-primary/70 bg-primary/15 text-foreground'
                : 'border-border/60 bg-card/70 text-muted-foreground hover:bg-accent hover:text-foreground'"
              :title="$t(item.descKey)"
              @click="selectMode(item.id)"
            >
              <span
                class="size-2.5 shrink-0 rounded-full"
                :style="{
                  background: `linear-gradient(135deg, ${item.previewColors[0]}, ${item.previewColors[1]})`,
                }"
              />
              <span class="truncate">{{ $t(item.labelKey) }}</span>
            </button>
          </div>
        </div>
      </Scrollable>
    </DialogContent>
  </Dialog>
</template>
