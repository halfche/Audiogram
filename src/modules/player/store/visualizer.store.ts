import { defineStore } from "pinia";
import { ref } from "vue";
import {
  isVisualizerModeId,
  isVisualizerTheme,
  VISUALIZER_MODES,
  type FullscreenTab,
  type VisualizerModeId,
  type VisualizerTheme,
} from "../lib/visualizer-modes";

const STORAGE_KEY = "audiogram:visualizer-mode";
const THEME_STORAGE_KEY = "audiogram:visualizer-theme";
const LYRICS_OVERLAY_STORAGE_KEY = "audiogram:visualizer-lyrics-overlay";
const CLASSIC_MODE_STORAGE_KEY = "audiogram:classic-mode";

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

function readInitialBool(key: string, fallback: boolean): boolean {
  try {
    const saved = localStorage.getItem(key);
    if (saved === "true") return true;
    if (saved === "false") return false;
  }
  catch {
    // Ignore storage access errors in restricted contexts
  }
  return fallback;
}

function syncClassicModeClass(enabled: boolean): void {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("classic-mode", enabled);
}

export const useVisualizerStore = defineStore("visualizer", () => {
  const mode = ref<VisualizerModeId>(readInitialMode());
  const theme = ref<VisualizerTheme>(readInitialTheme());
  const showLyricsOverlay = ref<boolean>(readInitialBool(LYRICS_OVERLAY_STORAGE_KEY, true));
  const initialClassic = readInitialBool(CLASSIC_MODE_STORAGE_KEY, false);
  const classicMode = ref<boolean>(initialClassic);
  const isFullscreenOpen = ref(false);
  const isPickerOpen = ref(false);
  const fullscreenTab = ref<FullscreenTab>("graphic");

  syncClassicModeClass(initialClassic);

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

  const setShowLyricsOverlay = (enabled: boolean) => {
    showLyricsOverlay.value = enabled;
    try {
      localStorage.setItem(LYRICS_OVERLAY_STORAGE_KEY, String(enabled));
    }
    catch {
      // Ignore storage write errors
    }
  };

  const toggleLyricsOverlay = () => {
    setShowLyricsOverlay(!showLyricsOverlay.value);
  };

  const setClassicMode = (enabled: boolean) => {
    classicMode.value = enabled;
    syncClassicModeClass(enabled);
    try {
      localStorage.setItem(CLASSIC_MODE_STORAGE_KEY, String(enabled));
    }
    catch {
      // Ignore storage write errors
    }
  };

  const toggleClassicMode = () => {
    setClassicMode(!classicMode.value);
  };

  const stepMode = (delta: 1 | -1) => {
    const idx = VISUALIZER_MODES.findIndex(item => item.id === mode.value);
    const currentIdx = idx === -1 ? 0 : idx;
    const nextIdx = (currentIdx + delta + VISUALIZER_MODES.length) % VISUALIZER_MODES.length;
    setMode(VISUALIZER_MODES[nextIdx].id);
  };

  const randomMode = () => {
    const candidates = VISUALIZER_MODES.filter(item => item.id !== mode.value);
    if (candidates.length === 0) return;
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    setMode(candidates[buf[0] % candidates.length].id);
  };

  const openPicker = () => {
    isPickerOpen.value = true;
  };

  const closePicker = () => {
    isPickerOpen.value = false;
  };

  const togglePicker = () => {
    isPickerOpen.value = !isPickerOpen.value;
  };

  const setFullscreenTab = (tab: FullscreenTab) => {
    fullscreenTab.value = tab;
  };

  const openFullscreen = (tab: FullscreenTab = "graphic") => {
    isPickerOpen.value = false;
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
    showLyricsOverlay,
    classicMode,
    isFullscreenOpen,
    isPickerOpen,
    fullscreenTab,
    setMode,
    stepMode,
    randomMode,
    setTheme,
    toggleTheme,
    setShowLyricsOverlay,
    toggleLyricsOverlay,
    setClassicMode,
    toggleClassicMode,
    setFullscreenTab,
    openPicker,
    closePicker,
    togglePicker,
    openFullscreen,
    closeFullscreen,
    toggleFullscreen,
  };
});
