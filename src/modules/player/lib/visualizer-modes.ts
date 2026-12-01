export type VisualizerModeId
  = "perimeter-ambilight"
    | "corner-shockwave"
    | "curtain-aurora"
    | "horizon-laser"
    | "border-lightning"
    | "edge-vortex-ribbons"
    | "halo-pulse"
    | "spectrum-crown"
    | "prism-wave"
    | "kinetic-orbit"
    | "aurora-silk"
    | "vinyl-gyro"
    | "neural-lattice"
    | "liquid-eclipse";

export type FullscreenTab = "graphic" | "lyrics";

export type VisualizerTheme = "dark" | "light";

export function isVisualizerTheme(value: string): value is VisualizerTheme {
  return value === "dark" || value === "light";
}

export interface VisualizerModeMeta {
  id: VisualizerModeId;
  labelKey: string;
  descKey: string;
  category: "edge" | "center";
  previewColors: readonly [string, string, string];
}

export const VISUALIZER_MODES: readonly VisualizerModeMeta[] = [
  {
    id: "perimeter-ambilight",
    labelKey: "player.graphicModes.perimeterAmbilight",
    descKey: "player.graphicModes.perimeterAmbilightDesc",
    category: "edge",
    previewColors: ["#38bdf8", "#818cf8", "#f472b6"],
  },
  {
    id: "corner-shockwave",
    labelKey: "player.graphicModes.cornerShockwave",
    descKey: "player.graphicModes.cornerShockwaveDesc",
    category: "edge",
    previewColors: ["#f43f5e", "#fb923c", "#facc15"],
  },
  {
    id: "curtain-aurora",
    labelKey: "player.graphicModes.curtainAurora",
    descKey: "player.graphicModes.curtainAuroraDesc",
    category: "edge",
    previewColors: ["#34d399", "#22d3ee", "#a78bfa"],
  },
  {
    id: "horizon-laser",
    labelKey: "player.graphicModes.horizonLaser",
    descKey: "player.graphicModes.horizonLaserDesc",
    category: "edge",
    previewColors: ["#22d3ee", "#3b82f6", "#e879f9"],
  },
  {
    id: "border-lightning",
    labelKey: "player.graphicModes.borderLightning",
    descKey: "player.graphicModes.borderLightningDesc",
    category: "edge",
    previewColors: ["#60a5fa", "#c084fc", "#f8fafc"],
  },
  {
    id: "edge-vortex-ribbons",
    labelKey: "player.graphicModes.edgeVortexRibbons",
    descKey: "player.graphicModes.edgeVortexRibbonsDesc",
    category: "edge",
    previewColors: ["#fb7185", "#a855f7", "#38bdf8"],
  },
  {
    id: "halo-pulse",
    labelKey: "player.graphicModes.haloPulse",
    descKey: "player.graphicModes.haloPulseDesc",
    category: "center",
    previewColors: ["#818cf8", "#38bdf8", "#c084fc"],
  },
  {
    id: "spectrum-crown",
    labelKey: "player.graphicModes.spectrumCrown",
    descKey: "player.graphicModes.spectrumCrownDesc",
    category: "center",
    previewColors: ["#34d399", "#2dd4bf", "#38bdf8"],
  },
  {
    id: "prism-wave",
    labelKey: "player.graphicModes.prismWave",
    descKey: "player.graphicModes.prismWaveDesc",
    category: "center",
    previewColors: ["#f59e0b", "#fb7185", "#a855f7"],
  },
  {
    id: "kinetic-orbit",
    labelKey: "player.graphicModes.kineticOrbit",
    descKey: "player.graphicModes.kineticOrbitDesc",
    category: "center",
    previewColors: ["#f43f5e", "#fb923c", "#e879f9"],
  },
  {
    id: "aurora-silk",
    labelKey: "player.graphicModes.auroraSilk",
    descKey: "player.graphicModes.auroraSilkDesc",
    category: "center",
    previewColors: ["#60a5fa", "#a78bfa", "#2dd4bf"],
  },
  {
    id: "vinyl-gyro",
    labelKey: "player.graphicModes.vinylGyro",
    descKey: "player.graphicModes.vinylGyroDesc",
    category: "center",
    previewColors: ["#38bdf8", "#818cf8", "#f472b6"],
  },
  {
    id: "neural-lattice",
    labelKey: "player.graphicModes.neuralLattice",
    descKey: "player.graphicModes.neuralLatticeDesc",
    category: "center",
    previewColors: ["#22d3ee", "#a855f7", "#f43f5e"],
  },
  {
    id: "liquid-eclipse",
    labelKey: "player.graphicModes.liquidEclipse",
    descKey: "player.graphicModes.liquidEclipseDesc",
    category: "center",
    previewColors: ["#fb7185", "#c084fc", "#60a5fa"],
  },
];

export function isVisualizerModeId(value: string): value is VisualizerModeId {
  return VISUALIZER_MODES.some(mode => mode.id === value);
}
