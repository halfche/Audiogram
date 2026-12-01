export type VisualizerModeId
  = "halo-pulse"
    | "spectrum-crown"
    | "prism-wave"
    | "kinetic-orbit"
    | "aurora-silk";

export type FullscreenTab = "graphic" | "lyrics";

export interface VisualizerModeMeta {
  id: VisualizerModeId;
  labelKey: string;
  descKey: string;
  previewColors: readonly [string, string, string];
}

export const VISUALIZER_MODES: readonly VisualizerModeMeta[] = [
  {
    id: "halo-pulse",
    labelKey: "player.graphicModes.haloPulse",
    descKey: "player.graphicModes.haloPulseDesc",
    previewColors: ["#818cf8", "#38bdf8", "#c084fc"],
  },
  {
    id: "spectrum-crown",
    labelKey: "player.graphicModes.spectrumCrown",
    descKey: "player.graphicModes.spectrumCrownDesc",
    previewColors: ["#34d399", "#2dd4bf", "#38bdf8"],
  },
  {
    id: "prism-wave",
    labelKey: "player.graphicModes.prismWave",
    descKey: "player.graphicModes.prismWaveDesc",
    previewColors: ["#f59e0b", "#fb7185", "#a855f7"],
  },
  {
    id: "kinetic-orbit",
    labelKey: "player.graphicModes.kineticOrbit",
    descKey: "player.graphicModes.kineticOrbitDesc",
    previewColors: ["#f43f5e", "#fb923c", "#e879f9"],
  },
  {
    id: "aurora-silk",
    labelKey: "player.graphicModes.auroraSilk",
    descKey: "player.graphicModes.auroraSilkDesc",
    previewColors: ["#60a5fa", "#a78bfa", "#2dd4bf"],
  },
];

export function isVisualizerModeId(value: string): value is VisualizerModeId {
  return VISUALIZER_MODES.some(mode => mode.id === value);
}
