import { defineStore } from "pinia";
import { ref } from "vue";
import {
  isVisualizerModeId,
  type FullscreenTab,
  type VisualizerModeId,
} from "../lib/visualizer-modes";

const STORAGE_KEY = "audiogram:visualizer-mode";

function readInitialMode(): VisualizerModeId {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && isVisualizerModeId(saved)) {
      return saved;
    }
  }
  catch {
    // Ignore storage access errors in restricted contexts
  }
  return "halo-pulse";
}

export const useVisualizerStore = defineStore("visualizer", () => {
  const mode = ref<VisualizerModeId>(readInitialMode());
  const isFullscreenOpen = ref(false);
  const fullscreenTab = ref<FullscreenTab>("graphic");

  const setMode = (nextMode: VisualizerModeId) => {
    mode.value = nextMode;
    try {
      localStorage.setItem(STORAGE_KEY, nextMode);
    }
    catch {
      // Ignore storage write errors
    }
  };

  const setFullscreenTab = (tab: FullscreenTab) => {
    fullscreenTab.value = tab;
  };

  const openFullscreen = (tab: FullscreenTab = "graphic") => {
    fullscreenTab.value = tab;
    isFullscreenOpen.value = true;
    const root = document.documentElement;
    if (document.fullscreenEnabled && !document.fullscreenElement) {
      root.requestFullscreen().catch(() => {
        // Fallback overlay remains active even if browser blocks native fullscreen in iframe
      });
    }
  };

  const closeFullscreen = () => {
    isFullscreenOpen.value = false;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  };

  const toggleFullscreen = (tab: FullscreenTab = "graphic") => {
    if (isFullscreenOpen.value) {
      closeFullscreen();
      return;
    }
    openFullscreen(tab);
  };

  return {
    mode,
    isFullscreenOpen,
    fullscreenTab,
    setMode,
    setFullscreenTab,
    openFullscreen,
    closeFullscreen,
    toggleFullscreen,
  };
});
