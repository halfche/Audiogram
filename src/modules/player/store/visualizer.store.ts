import { defineStore } from "pinia";
import { ref } from "vue";
import {
  isVisualizerModeId,
  isVisualizerTheme,
  type FullscreenTab,
  type VisualizerModeId,
  type VisualizerTheme,
} from "../lib/visualizer-modes";

const STORAGE_KEY = "audiogram:visualizer-mode";
const THEME_STORAGE_KEY = "audiogram:visualizer-theme";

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
  return "perimeter-ambilight";
}

function readInitialTheme(): VisualizerTheme {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved && isVisualizerTheme(saved)) {
      return saved;
    }
  }
  catch {
    // Ignore storage access errors in restricted contexts
  }
  return "dark";
}

export const useVisualizerStore = defineStore("visualizer", () => {
  const mode = ref<VisualizerModeId>(readInitialMode());
  const theme = ref<VisualizerTheme>(readInitialTheme());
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

  const setTheme = (nextTheme: VisualizerTheme) => {
    theme.value = nextTheme;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    }
    catch {
      // Ignore storage write errors
    }
  };

  const toggleTheme = () => {
    setTheme(theme.value === "dark" ? "light" : "dark");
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
    theme,
    isFullscreenOpen,
    fullscreenTab,
    setMode,
    setTheme,
    toggleTheme,
    setFullscreenTab,
    openFullscreen,
    closeFullscreen,
    toggleFullscreen,
  };
});
